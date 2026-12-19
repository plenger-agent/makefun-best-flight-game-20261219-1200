// flight-physics.js — arcade-honest flight: throttle discipline, coordinated
// turns, a real stall, ground effect, fuel burn, damage and landings that
// read as what happened. Speeds in m/s, distances in metres.

import { terrainHeight } from "./world-islands.js";

export const PLANE_LIMITS = {
  stallSpeed: 24,        // m/s — below this the wing lets go
  cruiseSpeed: 58,
  maxSpeed: 92,
  gearHeight: 2.9,       // fuselage origin above the ground when parked
  maxFuel: 100,
  maxDamage: 100,
};

export function newPlaneState() {
  return {
    pos: [0, 14 + PLANE_LIMITS.gearHeight, 190],
    heading: 0, pitch: 0, roll: 0,       // roll > 0 banks right
    speed: 0, throttle: 0, verticalSpeed: 0,
    fuel: PLANE_LIMITS.maxFuel, damage: 0,
    onGround: true, stalled: false, crashed: false, splashed: false,
    aileron: 0, elevator: 0, rudder: 0,
    parcels: 3, flightTime: 0, distanceFlown: 0,
  };
}

export function forwardVector(plane) {
  const cp = Math.cos(plane.pitch);
  return [Math.sin(plane.heading) * cp, Math.sin(plane.pitch), -Math.cos(plane.heading) * cp];
}

// controls: {pitch:-1..1 (pull +), roll:-1..1 (right +), throttleDelta, brake}
export function stepFlight(plane, controls, dt, weather) {
  if (plane.crashed) return [];
  const events = [];
  const wind = weather ? weather.wind : [0, 0, 0];
  const gust = weather ? weather.gust * Math.sin(plane.flightTime * 2.3) : 0;

  plane.throttle = clamp(plane.throttle + (controls.throttleDelta || 0) * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
  plane.aileron = damp(plane.aileron, controls.roll || 0, 8, dt);
  plane.elevator = damp(plane.elevator, controls.pitch || 0, 8, dt);

  const airspeed = Math.max(0, plane.speed);
  const authority = clamp(airspeed / 42, 0.12, 1.15);

  // Roll and coordinated turn: bank makes the turn, rudder tidies it.
  const targetRoll = (controls.roll || 0) * 1.05;
  plane.roll = damp(plane.roll, targetRoll, plane.onGround ? 6 : 2.6, dt);
  if (!plane.onGround) {
    const turnRate = Math.tan(clamp(plane.roll, -1.15, 1.15)) * 9.81 / Math.max(26, airspeed);
    plane.heading += turnRate * dt * authority + (controls.rudder || 0) * 0.25 * dt;
  } else if (airspeed > 4) {
    plane.heading += (controls.rudder || 0) * 0.5 * dt * clamp(airspeed / 18, 0, 1);
  }

  // Pitch: elevator authority grows with airspeed; the stall drops the nose.
  plane.stalled = !plane.onGround && airspeed < PLANE_LIMITS.stallSpeed;
  if (plane.onGround) {
    plane.pitch = damp(plane.pitch, airspeed > 30 ? 0.1 : 0.02, 3, dt);
    if (airspeed > 31 && (controls.pitch || 0) > 0.25) {
      plane.onGround = false;
      plane.pitch = 0.16;
      events.push({ type: "liftoff" });
    }
  } else {
    const pitchRate = (controls.pitch || 0) * 0.85 * authority;
    plane.pitch = clamp(plane.pitch + pitchRate * dt, -0.95, 0.85);
    if (plane.stalled) {
      plane.pitch = damp(plane.pitch, -0.42, 1.8, dt);
      plane.roll += Math.sin(plane.flightTime * 7) * 0.35 * dt; // wing rock
      if (!plane._stallWarned) { events.push({ type: "stall" }); plane._stallWarned = true; }
    } else {
      plane._stallWarned = false;
    }
    // Gentle pitch stability toward the trimmed climb.
    plane.pitch = damp(plane.pitch, plane.pitch, 0, dt);
  }

  // Energy: thrust, drag, gravity along the flight path, induced drag in turns.
  const thrust = plane.throttle * 15.5 * (plane.fuel > 0 ? 1 : 0);
  const drag = 0.0038 * airspeed * airspeed + Math.abs(Math.sin(plane.roll)) * airspeed * 0.045;
  const gravityAlongPath = -9.81 * Math.sin(plane.pitch) * (plane.onGround ? 0 : 1);
  let accel = thrust - drag + gravityAlongPath;
  if (plane.onGround) {
    accel -= 1.1;                                   // rolling resistance
    if (controls.brake) accel -= 9;
    if (plane.throttle < 0.05 && airspeed < 0.4) accel = 0;
  }
  plane.speed = clamp(plane.speed + accel * dt, 0, PLANE_LIMITS.maxSpeed + 26);

  // Velocity: flight path sags below the nose at low speed (angle of attack).
  const fwd = forwardVector(plane);
  const sag = plane.onGround ? 0 : clamp((34 - airspeed) / 34, 0, 0.55) * 7.5;
  const groundEffect = groundEffectLift(plane);
  const vx = fwd[0] * plane.speed + wind[0];
  const vz = fwd[2] * plane.speed + wind[2];
  let vy = fwd[1] * plane.speed - sag + gust + groundEffect;
  if (plane.onGround) vy = 0;
  plane.verticalSpeed = damp(plane.verticalSpeed, vy, 6, dt);

  plane.pos[0] += vx * dt;
  plane.pos[1] += vy * dt;
  plane.pos[2] += vz * dt;
  plane.distanceFlown += plane.speed * dt;
  plane.flightTime += dt;

  // Fuel: cruise sips, full throttle gulps — the sortie-planning decision.
  if (plane.throttle > 0.02 && plane.fuel > 0) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * plane.throttle * 1.05));
    if (plane.fuel === 0) events.push({ type: "fuel-empty" });
  }

  // World edge: a kind headwind wall, never an invisible crash.
  const edge = 3300;
  if (Math.abs(plane.pos[0]) > edge || Math.abs(plane.pos[2] + 500) > edge) {
    plane.pos[0] = clamp(plane.pos[0], -edge, edge);
    plane.pos[2] = clamp(plane.pos[2], -edge - 500, edge - 500);
    if (!plane._edgeWarned) { events.push({ type: "edge" }); plane._edgeWarned = true; }
  } else {
    plane._edgeWarned = false;
  }

  // Ground contact: landing, bounce, crash or splash, judged on sink + bank.
  const groundY = Math.max(0, terrainHeight(plane.pos[0], plane.pos[2]));
  const floorY = groundY + PLANE_LIMITS.gearHeight;
  if (plane.pos[1] <= floorY) {
    const sink = -plane.verticalSpeed;
    const overWater = terrainHeight(plane.pos[0], plane.pos[2]) < 0.4;
    plane.pos[1] = floorY;
    if (!plane.onGround) {
      if (overWater && plane.speed > 16) {
        plane.crashed = true; plane.splashed = true;
        events.push({ type: "splash", sink });
      } else if (sink > 7.5 || Math.abs(plane.roll) > 0.62 || plane.pitch < -0.32) {
        plane.crashed = true;
        plane.damage = PLANE_LIMITS.maxDamage;
        events.push({ type: "crash", sink });
      } else {
        const firm = sink > 3.4;
        if (firm) plane.damage = Math.min(100, plane.damage + (sink - 3) * 7);
        plane.onGround = true;
        plane.pitch = Math.min(plane.pitch, 0.06);
        events.push({ type: "touchdown", sink, firm, overWater });
      }
    } else if (overWater && plane.speed > 22) {
      plane.crashed = true; plane.splashed = true;
      events.push({ type: "splash", sink: 0 });
    }
  } else if (plane.pos[1] > floorY + 0.6) {
    plane.onGround = false;
  }

  if (plane.damage >= 100 && !plane.crashed) {
    plane.crashed = true;
    events.push({ type: "crash", sink: 0 });
  }
  return events;
}

function groundEffectLift(plane) {
  const agl = plane.pos[1] - Math.max(0, terrainHeight(plane.pos[0], plane.pos[2]));
  if (agl > 26 || plane.speed < 26) return 0;
  return (1 - agl / 26) * 1.6; // the float that makes landings feel flown
}

export function altitudeAboveGround(plane) {
  return Math.max(0, plane.pos[1] - Math.max(0, terrainHeight(plane.pos[0], plane.pos[2])));
}

export function knots(speedMs) { return Math.round(speedMs * 1.944); }
export function feet(metres) { return Math.round(metres * 3.281); }
export function headingDegrees(plane) {
  return Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360);
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
export function damp(current, target, rate, dt) {
  if (rate <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}
