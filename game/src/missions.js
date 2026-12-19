// missions.js — four sorties with different goals, plus free flight.
// Rings reward turn discipline, parcel drops reward planning the descent,
// the short landing rewards throttle, the storm run rewards nerve.

import { RING_COURSE, VILLAGES, RUNWAY, terrainHeight } from "./world-islands.js";

export const MISSIONS = [
  {
    id: "ring-run", number: 1, name: "RING RUN", kind: "rings",
    brief: "Thread 8 gold rings over the bay. Centre passes score double.",
    goal: "8 rings", parTime: 150, weather: { wind: [1.5, 0, 0.5], gust: 0.4, label: "Light NE breeze" },
  },
  {
    id: "parcel-drop", number: 2, name: "PARCEL DROP", kind: "drops",
    brief: "Parachute parcels onto 3 village greens. Low, slow, no stall.",
    goal: "3 villages", parTime: 300, weather: { wind: [-2.5, 0, 1], gust: 0.8, label: "Westerly drift" },
  },
  {
    id: "short-landing", number: 3, name: "SHORT LANDING", kind: "landing",
    brief: "Circle the island. Stop inside the striped touchdown box.",
    goal: "Stop in the box", parTime: 210, weather: { wind: [0, 0, 2], gust: 0.5, label: "Tailwind tease" },
  },
  {
    id: "storm-post", number: 4, name: "STORM POST", kind: "storm",
    brief: "Gale and rain: lighthouse mail, then home to the lit strip.",
    goal: "Lighthouse + home", parTime: 330, weather: { wind: [-6, 0, -3], gust: 3.4, label: "Gale, gusting" },
  },
  {
    id: "free-flight", number: 0, name: "FREE FLIGHT", kind: "free",
    brief: "No clock, no cargo. Eight islands and a full tank.",
    goal: "Explore", parTime: 0, weather: { wind: [1, 0, 0], gust: 0.3, label: "Calm" },
  },
];

export function startMissionState(mission) {
  return {
    mission,
    startedAt: 0, elapsed: 0, score: 0, finished: false, failed: false,
    ringsHit: 0, ringsCentred: 0, nextRing: 0,
    dropsDone: [], parcelsDropped: 0, bestDrop: null,
    tookOff: false, landedInBox: false, reachedLighthouse: false,
    message: "", messageUntil: 0, stars: 0,
  };
}

export function missionObjective(state) {
  const m = state.mission;
  if (state.finished) return "Sortie complete — back to the strip, pilot.";
  switch (m.kind) {
    case "rings": return `Ring ${Math.min(state.nextRing + 1, 8)} of 8 — follow the gold beacon`;
    case "drops": {
      const left = VILLAGES.slice(0, 3).filter((v) => !state.dropsDone.includes(v.name));
      return left.length ? `Deliver to ${left[0].name} (${state.dropsDone.length}/3)` : "All parcels delivered";
    }
    case "landing":
      return !state.tookOff ? "Full throttle, lift off at 65 kt"
        : "Circle Postmaster Isle, land northbound, stop in the stripes";
    case "storm":
      return state.reachedLighthouse
        ? "Mail delivered — bring her home to the lit strip"
        : "Fly north to the Far Post lighthouse beacon";
    default: return "Free flight — C for cockpit, M for the chart";
  }
}

// Returns events the main loop turns into sound, banners and score popups.
export function updateMission(state, plane, dt, parcelsInFlight) {
  const events = [];
  if (state.finished || state.failed) return events;
  state.elapsed += dt;
  const m = state.mission;

  if (!plane.onGround && plane.speed > 30) state.tookOff = true;

  if (m.kind === "rings" && state.nextRing < RING_COURSE.length) {
    const ring = RING_COURSE[state.nextRing];
    const dx = plane.pos[0] - ring.x, dy = plane.pos[1] - ring.y, dz = plane.pos[2] - ring.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 30) {
      const centred = dist < 11;
      state.ringsHit++; state.nextRing++;
      if (centred) state.ringsCentred++;
      const points = centred ? 200 : 100;
      state.score += points;
      events.push({ type: "ring", centred, points, left: RING_COURSE.length - state.nextRing });
      if (state.nextRing >= RING_COURSE.length) finishMission(state, plane, events);
    }
  }

  if (m.kind === "drops") {
    for (const parcel of parcelsInFlight) {
      if (!parcel.landed || parcel.scored) continue;
      parcel.scored = true;
      let nearest = null, best = 1e9;
      for (const v of VILLAGES.slice(0, 3)) {
        const d = Math.hypot(parcel.pos[0] - v.x, parcel.pos[2] - v.z);
        if (d < best) { best = d; nearest = v; }
      }
      if (best < 120 && !state.dropsDone.includes(nearest.name)) {
        state.dropsDone.push(nearest.name);
        const points = Math.max(80, Math.round(320 - best * 2));
        state.score += points;
        state.bestDrop = state.bestDrop === null ? best : Math.min(state.bestDrop, best);
        events.push({ type: "drop-hit", village: nearest.name, distance: Math.round(best), points });
        if (state.dropsDone.length >= 3) finishMission(state, plane, events);
      } else {
        events.push({ type: "drop-miss", distance: Math.round(best) });
      }
    }
  }

  if (m.kind === "landing" && state.tookOff && plane.onGround && plane.speed < 2.5) {
    const inBox = Math.abs(plane.pos[0] - RUNWAY.cx) < RUNWAY.width / 2
      && plane.pos[2] > RUNWAY.cz - 150 && plane.pos[2] < RUNWAY.cz - 30;
    state.landedInBox = inBox;
    state.score += inBox ? 600 : 180;
    events.push({ type: inBox ? "landing-box" : "landing-out" });
    finishMission(state, plane, events);
  }

  if (m.kind === "storm") {
    const lh = { x: 430, z: -1080 };
    if (!state.reachedLighthouse
        && Math.hypot(plane.pos[0] - lh.x, plane.pos[2] - lh.z) < 260
        && plane.pos[1] < 320) {
      state.reachedLighthouse = true;
      state.score += 500;
      events.push({ type: "lighthouse" });
    }
    if (state.reachedLighthouse && plane.onGround && plane.speed < 3
        && Math.abs(plane.pos[0] - RUNWAY.cx) < 90
        && Math.abs(plane.pos[2] - RUNWAY.cz) < 320) {
      state.score += 500;
      finishMission(state, plane, events);
    }
  }

  if (plane.crashed && m.kind !== "free") {
    state.failed = true;
    events.push({ type: "mission-failed" });
  }
  return events;
}

function finishMission(state, plane, events) {
  state.finished = true;
  const m = state.mission;
  const timeBonus = m.parTime ? Math.max(0, Math.round((m.parTime - state.elapsed) * 2)) : 0;
  const fuelBonus = Math.round(plane.fuel * 2);
  const damagePenalty = Math.round(plane.damage * 3);
  state.score = Math.max(0, state.score + timeBonus + fuelBonus - damagePenalty);
  state.timeBonus = timeBonus;
  state.fuelBonus = fuelBonus;
  state.damagePenalty = damagePenalty;
  const ratio = state.score / 1400;
  state.stars = ratio > 0.72 ? 3 : ratio > 0.45 ? 2 : 1;
  events.push({ type: "mission-complete", score: state.score, stars: state.stars });
}

export function dropParcel(plane) {
  if (plane.parcels <= 0 || plane.onGround) return null;
  plane.parcels--;
  const fwd = [Math.sin(plane.heading), 0, -Math.cos(plane.heading)];
  return {
    pos: [plane.pos[0], plane.pos[1] - 2.4, plane.pos[2]],
    vel: [fwd[0] * plane.speed * 0.92, -1, fwd[2] * plane.speed * 0.92],
    landed: false, scored: false, sway: Math.random() * 6.28,
  };
}

export function stepParcel(parcel, dt, wind) {
  if (parcel.landed) return;
  parcel.sway += dt * 2.1;
  // Parachute opens after a breath: drag caps the fall at a gentle 6 m/s.
  parcel.vel[1] = Math.max(parcel.vel[1] - 9.81 * dt, -6.2);
  const drag = Math.exp(-1.5 * dt);
  parcel.vel[0] = parcel.vel[0] * drag + wind[0] * (1 - drag);
  parcel.vel[2] = parcel.vel[2] * drag + wind[2] * (1 - drag);
  parcel.pos[0] += (parcel.vel[0] + Math.sin(parcel.sway) * 1.6) * dt;
  parcel.pos[1] += parcel.vel[1] * dt;
  parcel.pos[2] += (parcel.vel[2] + Math.cos(parcel.sway) * 1.6) * dt;
  const ground = Math.max(0.5, terrainHeight(parcel.pos[0], parcel.pos[2]));
  if (parcel.pos[1] <= ground + 0.8) {
    parcel.pos[1] = ground + 0.8;
    parcel.landed = true;
  }
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
