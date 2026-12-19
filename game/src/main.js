// main.js — Parcel Pilot: Island Post. Boots the archipelago, runs the
// sortie loop (title board -> flight -> debrief), drives chase and cockpit
// cameras, stages the deterministic screenshot scenes and the self-test.

import { Renderer3D, hexRgb, mixRgb } from "./renderer-3d.js";
import { buildProps, RUNWAY } from "./world-islands.js";
import { drawOcean, drawTerrain, drawRunway, drawProps, drawRings, drawParcel, drawBirds } from "./scene-world.js";
import { drawAircraft } from "./aircraft-model.js";
import { newPlaneState, stepFlight, clamp, damp } from "./flight-physics.js";
import { MISSIONS, startMissionState, updateMission, dropParcel, stepParcel } from "./missions.js";
import {
  drawCompassRibbon, drawFlightTapes, drawStatusCluster, drawMissionCard,
  drawMinimap, drawReticle, drawBanner, drawToast,
} from "./hud-instruments.js";
import { drawTitleScreen, drawCockpit, drawDebrief, drawPauseHelp } from "./screens.js";
import { InputControls } from "./input-controls.js";
import { SoundSynth } from "./sound-synth.js";

const canvas = document.getElementById("sky");
const renderer = new Renderer3D(canvas);
const ctx = canvas.getContext("2d");
const props = buildProps(20261219);
const sound = new SoundSynth();

const params = new URLSearchParams(location.search);
const shotName = params.get("shot");

const game = {
  mode: "title",           // title | flying | debrief | paused
  selected: 0,
  plane: newPlaneState(),
  state: startMissionState(MISSIONS[0]),
  parcels: [],
  smoke: [],
  camera: "chase",         // chase | cockpit
  camPos: [0, 220, 520],
  camYaw: 0, camPitch: 0, camRoll: 0,
  time: 0,
  bannerUntil: 0, bannerFrom: 0, bannerTitle: "", bannerSub: "",
  toast: "", toastUntil: 0,
  debriefAt: 0,
  bestScores: loadBestScores(),
  rain: [],
};

function loadBestScores() {
  try { return JSON.parse(localStorage.getItem("parcel-pilot-best") || "{}"); }
  catch { return {}; }
}
function saveBestScore(id, score) {
  if (score > (game.bestScores[id] || 0)) {
    game.bestScores[id] = score;
    try { localStorage.setItem("parcel-pilot-best", JSON.stringify(game.bestScores)); } catch { /* private mode */ }
  }
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.resize(w, h);
}
window.addEventListener("resize", resize);
resize();

const input = new InputControls(canvas, {
  onFirstGesture: () => sound.unlock(),
  onKey: handleKey,
});

function handleKey(code) {
  sound.unlock();
  if (game.mode === "title") {
    if (code === "ArrowLeft" || code === "KeyA") game.selected = (game.selected + MISSIONS.length - 1) % MISSIONS.length;
    if (code === "ArrowRight" || code === "KeyD") game.selected = (game.selected + 1) % MISSIONS.length;
    if (code.startsWith("Digit")) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= MISSIONS.length) game.selected = n - 1;
    }
    if (code === "Enter" || code === "Space") startSortie(game.selected);
    return;
  }
  if (game.mode === "debrief") {
    if (code === "Enter") startSortie(Math.min(game.selected + 1, MISSIONS.length - 2));
    if (code === "KeyR") startSortie(game.selected);
    if (code === "Escape") game.mode = "title";
    return;
  }
  if (code === "KeyP" || code === "Escape") {
    game.mode = game.mode === "paused" ? "flying" : "paused";
    return;
  }
  if (game.mode !== "flying") return;
  if (code === "KeyC") {
    game.camera = game.camera === "chase" ? "cockpit" : "chase";
    showToast(game.camera === "cockpit" ? "COCKPIT VIEW" : "CHASE VIEW");
  }
  if (code === "Space") {
    const parcel = dropParcel(game.plane);
    if (parcel) {
      game.parcels.push(parcel);
      game.state.parcelsDropped++;
      sound.parcelWhistle();
      showToast(`PARCEL AWAY — ${game.plane.parcels} LEFT`);
    } else if (game.plane.parcels <= 0) {
      showToast("NO PARCELS LEFT");
    }
  }
  if (code === "KeyM") showToast("CHART IS BOTTOM-RIGHT, PILOT");
}

function startSortie(index) {
  game.selected = index;
  game.plane = newPlaneState();
  game.state = startMissionState(MISSIONS[index]);
  game.parcels = [];
  game.smoke = [];
  game.mode = "flying";
  game.camera = "chase";
  const m = MISSIONS[index];
  showBanner(m.number ? `MISSION ${m.number} · ${m.name}` : m.name, m.brief, 4.2);
  sound.click();
}

function showBanner(title, sub, seconds) {
  game.bannerTitle = title;
  game.bannerSub = sub;
  game.bannerFrom = game.time;
  game.bannerUntil = game.time + seconds;
}
function showToast(text) {
  game.toast = text;
  game.toastUntil = game.time + 2.6;
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === "liftoff") showToast("AIRBORNE — GEAR UP, POSTMASTER");
    if (e.type === "stall") { sound.stallBuzzer(); showToast("STALL! PUSH THE NOSE DOWN"); }
    if (e.type === "touchdown") {
      sound.touchdownThump(e.firm);
      showToast(e.firm ? `FIRM ARRIVAL — ${Math.round(e.sink * 197)} FPM` : "GREASED IT — POST OFFICE APPROVES");
    }
    if (e.type === "crash") { sound.crashBang(); showBanner("CRASHED", "The mail is soggy. R to fly it again.", 5); }
    if (e.type === "splash") { sound.splash(); showBanner("DITCHED", "She floats. Briefly. R to fly it again.", 5); }
    if (e.type === "fuel-empty") showToast("TANKS DRY — GLIDE HER HOME");
    if (e.type === "edge") showToast("EDGE OF THE CHART — TURN BACK, PILOT");
    if (e.type === "ring") {
      sound.ringChime(e.centred);
      showToast(e.centred ? `+${e.points} DEAD CENTRE!` : `+${e.points} RING CLEAN — ${e.left} TO GO`);
    }
    if (e.type === "drop-hit") { sound.dropHit(); showToast(`DELIVERED TO ${e.village.toUpperCase()} — ${e.distance} M, +${e.points}`); }
    if (e.type === "drop-miss") showToast(`PARCEL IN THE BRACKEN — ${e.distance} M FROM THE GREEN`);
    if (e.type === "landing-box") showToast("STOPPED IN THE STRIPES — TEXTBOOK");
    if (e.type === "landing-out") showToast("DOWN SAFE, OUTSIDE THE BOX");
    if (e.type === "lighthouse") { sound.ringChime(true); showToast("LIGHTHOUSE MAIL DELIVERED — NOW HOME"); }
    if (e.type === "mission-complete") {
      sound.fanfare();
      saveBestScore(game.state.mission.id, e.score);
      game.debriefAt = game.time + 2.2;
    }
    if (e.type === "mission-failed") game.debriefAt = game.time + 2.6;
  }
}

function stepGame(dt) {
  game.time += dt;
  const plane = game.plane;

  if (game.mode === "title") {
    // Attract mode: the Postmaster circles the bay behind the board.
    const t = game.time * 0.055;
    plane.pos = [Math.sin(t) * 780, 235 + Math.sin(game.time * 0.4) * 14, -520 + Math.cos(t) * 780];
    plane.heading = t + Math.PI / 2 + Math.PI;
    plane.pitch = 0.03;
    plane.roll = 0.34;
    plane.speed = 56;
    plane.throttle = 0.72;
    plane.onGround = false;
    updateCamera(dt, true);
    return;
  }
  if (game.mode === "paused") return;

  if (game.mode === "flying" || game.mode === "debrief") {
    const controls = game.mode === "flying"
      ? input.read()
      : { roll: 0, pitch: 0, throttleDelta: -1, brake: true };
    const weather = game.state.mission.weather;
    const events = stepFlight(plane, controls, dt, weather);
    handleEvents(events);
    for (const parcel of game.parcels) stepParcel(parcel, dt, weather.wind);
    handleEvents(updateMission(game.state, plane, dt, game.parcels));
    emitSmoke(dt);
    sound.updateEngine(plane.throttle, plane.speed, !plane.crashed);
    if ((game.state.finished || game.state.failed) && game.mode === "flying"
        && game.debriefAt && game.time >= game.debriefAt) {
      game.mode = "debrief";
    }
    if (plane.crashed && game.mode === "flying" && !game.debriefAt) {
      game.debriefAt = game.time + 2.6;
      game.state.failed = game.state.mission.kind !== "free";
      game.state.stars = 0;
    }
  }
  updateCamera(dt, false);
}

function emitSmoke(dt) {
  const plane = game.plane;
  const damaged = plane.damage > 38;
  if ((plane.throttle > 0.55 && plane.speed > 8) || damaged) {
    const back = [plane.pos[0] - Math.sin(plane.heading) * 5,
      plane.pos[1] - 0.6, plane.pos[2] + Math.cos(plane.heading) * 5];
    game.smoke.push({
      x: back[0], y: back[1], z: back[2],
      r: damaged ? 1.7 : 0.85, a: damaged ? 0.5 : 0.3, dark: damaged, life: 0,
    });
  }
  for (const s of game.smoke) {
    s.life += dt;
    s.y += dt * 2.2;
    s.r += dt * 3.4;
    s.a = Math.max(0, s.a - dt * 0.34);
  }
  game.smoke = game.smoke.filter((s) => s.a > 0.01).slice(-90);
}

function updateCamera(dt, attract) {
  const plane = game.plane;
  if (game.camera === "cockpit" && !attract) {
    const head = [plane.pos[0], plane.pos[1] + 2.4, plane.pos[2]];
    const fwd = [Math.sin(plane.heading), 0, -Math.cos(plane.heading)];
    game.camPos = [head[0] + fwd[0] * 2.7, head[1], head[2] + fwd[2] * 2.7];
    game.camYaw = plane.heading;
    game.camPitch = plane.pitch - 0.045;
    game.camRoll = -plane.roll;
    return;
  }
  const back = attract ? 44 : 27;
  const up = attract ? 2.5 : 7.5;
  const side = attract ? 7 : 5.5;
  const fwd = [Math.sin(plane.heading), 0, -Math.cos(plane.heading)];
  const right = [Math.cos(plane.heading), 0, Math.sin(plane.heading)];
  const target = [
    plane.pos[0] - fwd[0] * back + right[0] * side,
    plane.pos[1] + up - plane.pitch * 9,
    plane.pos[2] - fwd[2] * back + right[2] * side,
  ];
  const k = attract || shotName ? 1 : 1 - Math.exp(-4.2 * dt);
  game.camPos = [
    game.camPos[0] + (target[0] - game.camPos[0]) * k,
    game.camPos[1] + (target[1] - game.camPos[1]) * k,
    game.camPos[2] + (target[2] - game.camPos[2]) * k,
  ];
  if (attract || shotName) {
    game.camYaw = plane.heading + (attract ? 0.1 : 0.045);
    game.camPitch = plane.pitch * 0.55 - 0.075;
    game.camRoll = -plane.roll * 0.52;
  } else {
    game.camYaw = dampAngle(game.camYaw, plane.heading + 0.045, 4.5, dt);
    game.camPitch = damp(game.camPitch, plane.pitch * 0.55 - 0.075, 4.5, dt);
    game.camRoll = damp(game.camRoll, -plane.roll * 0.52, 4.5, dt);
  }
}

function dampAngle(current, target, rate, dt) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-rate * dt));
}

function skyPalette() {
  const storm = game.state.mission.kind === "storm" && game.mode !== "title";
  if (storm) {
    return {
      top: hexRgb("#4a6b85"), horizon: hexRgb("#b8c9d4"),
      fog: hexRgb("#b8c9d4"), sun: false,
    };
  }
  return {
    top: hexRgb("#2fa8e8"), horizon: hexRgb("#dff6ff"),
    fog: hexRgb("#cfeefc"), sun: true,
  };
}

function render() {
  const w = renderer.w, h = renderer.h;
  const palette = skyPalette();
  renderer.fogColor = palette.fog;
  renderer.setCamera(game.camPos, game.camYaw, game.camPitch, game.camRoll);
  renderer.paintSky(palette.top, palette.horizon, palette.sun ? renderer.sunScreenPos() : null);

  const storm = game.state.mission.kind === "storm" && game.mode !== "title";
  drawOcean(renderer, game.camPos, game.time);
  drawTerrain(renderer, game.camPos);
  drawRunway(renderer, game.time, storm);
  drawProps(renderer, props, game.camPos, game.time, storm);
  drawRings(renderer, game.state.nextRing, game.time,
    game.mode === "title" ? "free" : game.state.mission.kind);
  for (const parcel of game.parcels) drawParcel(renderer, parcel);
  drawBirds(renderer, game.time, game.camPos);
  if (game.camera !== "cockpit" || game.mode === "title") {
    drawAircraft(renderer, game.plane, game.time, { smoke: game.smoke });
  } else {
    // From the cockpit you still see the nose, prop arc and wing roots.
    drawAircraft(renderer, game.plane, game.time, { smoke: [], cockpitOnly: true });
  }
  renderer.flush();

  if (storm) drawRain(w, h);

  if (game.mode === "title") {
    drawTitleScreen(ctx, w, h, game.selected, game.bestScores);
    return;
  }
  const cockpit = game.camera === "cockpit";
  if (cockpit) drawCockpit(ctx, w, h, game.plane, game.time);
  drawCompassRibbon(ctx, w, game.plane);
  drawFlightTapes(ctx, w, h, game.plane);
  drawMissionCard(ctx, game.state);
  if (!cockpit) {
    drawStatusCluster(ctx, w, h, game.plane, game.state);
    drawMinimap(ctx, w, h, game.plane, game.state);
    drawReticle(ctx, w, h, game.plane);
  }

  const bannerAlpha = clamp((game.bannerUntil - game.time) / 0.7, 0, 1)
    * clamp((game.time - game.bannerFrom) / 0.35, 0, 1);
  if (game.time < game.bannerUntil) {
    drawBanner(ctx, w, game.bannerTitle, game.bannerSub, bannerAlpha);
  }
  if (game.time < game.toastUntil) {
    drawToast(ctx, w, h, game.toast, clamp((game.toastUntil - game.time) / 0.5, 0, 1),
      game.camera === "cockpit" ? 196 : h - 252);
  }
  if (game.mode === "paused") drawPauseHelp(ctx, w, h);
  if (game.mode === "debrief") drawDebrief(ctx, w, h, game.state, game.plane);
}

function drawRain(w, h) {
  ctx.strokeStyle = "rgba(220,240,255,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = (i * 173 + game.time * 640) % w;
    const y = (i * 311 + game.time * 1150) % h;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y + 30);
  }
  ctx.stroke();
}

// --- Deterministic screenshot staging (?shot=cover|title|cockpit|debrief) ---
function stageShot(name) {
  game.time = 14.25;
  if (name === "cover") {
    game.mode = "flying";
    game.selected = 0;
    game.state = startMissionState(MISSIONS[0]);
    game.state.ringsHit = 3;
    game.state.nextRing = 3;
    game.state.score = 500;
    game.state.elapsed = 74;
    Object.assign(game.plane, {
      pos: [-1008, 247, -992], heading: -2.36, pitch: 0.04, roll: -0.22,
      speed: 57, throttle: 0.8, onGround: false, fuel: 86, parcels: 3,
      verticalSpeed: 2.4, aileron: 0.5,
    });
    showBanner("PARCEL PILOT", "Thread the gold rings · deliver the island mail", 99);
    game.bannerFrom = game.time - 2;
    game.toast = "+200 DEAD CENTRE!";
    game.toastUntil = game.time + 99;
  } else if (name === "title") {
    game.mode = "title";
    game.selected = 1;
    game.bestScores = { "ring-run": 1250 };
    game.time = 30;
    stepGame(0.016);
  } else if (name === "cockpit") {
    game.mode = "flying";
    game.camera = "cockpit";
    game.selected = 2;
    game.state = startMissionState(MISSIONS[2]);
    game.state.tookOff = true;
    game.state.elapsed = 128;
    game.state.score = 0;
    Object.assign(game.plane, {
      pos: [64, 84, 560], heading: -0.085, pitch: -0.055, roll: 0.05,
      speed: 39, throttle: 0.34, onGround: false, fuel: 71, parcels: 2,
      verticalSpeed: -3.1, aileron: 0.12, elevator: 0.2,
    });
    game.toast = "PAPI: TWO RED, TWO WHITE — ON THE GLIDE";
    game.toastUntil = game.time + 99;
  } else if (name === "debrief") {
    game.mode = "debrief";
    game.selected = 1;
    game.state = startMissionState(MISSIONS[1]);
    Object.assign(game.state, {
      finished: true, score: 1184, stars: 3, elapsed: 241,
      timeBonus: 118, fuelBonus: 132, damagePenalty: 0,
      dropsDone: ["Gullspire Village", "Tern Rock Town", "Kettle Harbour"],
      bestDrop: 23,
    });
    Object.assign(game.plane, {
      pos: [RUNWAY.cx + 26, RUNWAY.elevation + 2.9, RUNWAY.cz + 150],
      heading: 0.5, pitch: 0.02, roll: 0, speed: 0, throttle: 0,
      onGround: true, fuel: 66, damage: 0, parcels: 0,
    });
  }
  updateCamera(0.016, name === "title");
  render();
  document.title = `staged:${name}`;
}

// --- Headless self-test (?selftest=1): physics assertions into the DOM ---
function runSelfTest() {
  const results = [];
  const check = (label, ok) => results.push(`${ok ? "PASS" : "FAIL"} ${label}`);
  const plane = newPlaneState();
  const calm = { wind: [0, 0, 0], gust: 0 };
  let lifted = false;
  for (let i = 0; i < 60 * 30 && !lifted; i++) {
    const ev = stepFlight(plane, { roll: 0, pitch: plane.speed > 33 ? 0.8 : 0, throttleDelta: 2 }, 1 / 60, calm);
    if (ev.some((e) => e.type === "liftoff")) lifted = true;
  }
  for (let i = 0; i < 60 * 6; i++) {
    stepFlight(plane, { roll: 0, pitch: 0.55, throttleDelta: 0 }, 1 / 60, calm);
  }
  check("takeoff roll lifts off and climbs away", lifted && !plane.onGround && plane.pos[1] > 45);
  for (let i = 0; i < 60 * 12; i++) {
    stepFlight(plane, { roll: 0.4, pitch: 0.35, throttleDelta: 0 }, 1 / 60, calm);
  }
  check("climb and turn gain altitude", plane.pos[1] > 90 && Math.abs(plane.heading) > 0.15);
  plane.throttle = 0; plane.speed = 18; plane.pitch = 0.3;
  let stalled = false;
  for (let i = 0; i < 60 * 4; i++) {
    const ev = stepFlight(plane, { roll: 0, pitch: 0.6, throttleDelta: -2 }, 1 / 60, calm);
    if (ev.some((e) => e.type === "stall")) stalled = true;
  }
  check("slow flight stalls and drops the nose", stalled && plane.pitch < 0.1);
  const lander = newPlaneState();
  Object.assign(lander, { pos: [0, 60, 700], heading: 0, pitch: -0.05, speed: 38, throttle: 0.3, onGround: false });
  let touched = null;
  for (let i = 0; i < 60 * 40 && !touched; i++) {
    const ev = stepFlight(lander, { roll: 0, pitch: lander.pos[1] < 26 ? 0.45 : 0, throttleDelta: 0 }, 1 / 60, calm);
    touched = ev.find((e) => e.type === "touchdown" || e.type === "crash") || null;
  }
  check("gentle arrival touches down, no crash", !!touched && touched.type === "touchdown");
  const parcel = dropParcel(Object.assign(newPlaneState(), { onGround: false, pos: [0, 160, 0], speed: 40 }));
  for (let i = 0; i < 60 * 40 && parcel && !parcel.landed; i++) stepParcel(parcel, 1 / 60, [0, 0, 0]);
  check("parcel parachutes to the ground", !!parcel && parcel.landed);
  const el = document.getElementById("selftest-result");
  el.textContent = results.join("\n");
  document.title = results.every((r) => r.startsWith("PASS")) ? "SELFTEST PASS" : "SELFTEST FAIL";
}

if (params.get("selftest")) {
  runSelfTest();
  render();
} else if (shotName) {
  stageShot(shotName);
  // Keep repainting the staged frame: a late window resize clears the
  // canvas, and screenshot tools capture whenever they are ready.
  const repaint = () => { render(); requestAnimationFrame(repaint); };
  requestAnimationFrame(repaint);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepGame(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export { game, startSortie };
void mixRgb;
