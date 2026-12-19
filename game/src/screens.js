// screens.js — title and mission board, the lit cockpit dashboard, pause
// help and the sortie debrief. Drawn over the live 3D scene, never a
// separate picture: what the screenshots show is the game itself.

import { panel, bigText, wrapText, drawAttitudeBall, INK, PAPER, GOLD, RED, TEAL } from "./hud-instruments.js";
import { MISSIONS, formatClock } from "./missions.js";
import { knots, feet, headingDegrees, clamp } from "./flight-physics.js";

export function drawTitleScreen(ctx, w, h, selected, bestScores) {
  // Soft shade so the board reads over the bright scene.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(10,38,56,0.34)");
  grad.addColorStop(0.5, "rgba(10,38,56,0.10)");
  grad.addColorStop(1, "rgba(10,38,56,0.42)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bigText(ctx, "PARCEL PILOT", w / 2, 86, 96, GOLD, "center");
  bigText(ctx, "ISLAND POST · NORTHERN ISLES AIR MAIL", w / 2, 146, 27, PAPER, "center", 800);
  // Parcel stamp badge.
  ctx.save();
  ctx.translate(w / 2 + 392, 74);
  ctx.rotate(0.16);
  ctx.beginPath(); ctx.roundRect(-64, -40, 128, 80, 8);
  ctx.fillStyle = "#fff6e5"; ctx.fill();
  ctx.setLineDash([6, 5]); ctx.lineWidth = 3; ctx.strokeStyle = RED; ctx.stroke();
  ctx.setLineDash([]);
  bigText(ctx, "AIR", 0, -16, 24, RED, "center");
  bigText(ctx, "MAIL", 0, 12, 24, RED, "center");
  ctx.restore();

  const cards = MISSIONS;
  const cardW = 232, gap = 16;
  const totalW = cards.length * cardW + (cards.length - 1) * gap;
  const startX = w / 2 - totalW / 2, cardY = h - 318;
  cards.forEach((m, i) => {
    const x = startX + i * (cardW + gap);
    const isSel = i === selected;
    ctx.beginPath(); ctx.roundRect(x, cardY, cardW, 196, 18);
    ctx.fillStyle = isSel ? "rgba(255,183,3,0.96)" : "rgba(13,34,46,0.88)";
    ctx.fill();
    ctx.lineWidth = isSel ? 5 : 3;
    ctx.strokeStyle = isSel ? PAPER : "rgba(255,246,229,0.75)";
    ctx.stroke();
    const ink = isSel ? INK : PAPER;
    bigText(ctx, m.number ? `MISSION ${m.number}` : "SANDBOX", x + cardW / 2, cardY + 26, 16,
      isSel ? RED : GOLD, "center", 800);
    bigText(ctx, m.name, x + cardW / 2, cardY + 58, 25, ink, "center");
    wrapText(ctx, m.brief, x + 16, cardY + 92, cardW - 32, 15.5, ink);
    bigText(ctx, `GOAL · ${m.goal}`, x + cardW / 2, cardY + 164, 15, isSel ? RED : TEAL, "center", 800);
    const best = bestScores[m.id];
    bigText(ctx, best ? `BEST ${best}` : m.weather.label, x + cardW / 2, cardY + 184, 14,
      isSel ? INK : "rgba(255,246,229,0.85)", "center", 700);
    bigText(ctx, String(i + 1), x + 22, cardY + 26, 20, isSel ? RED : GOLD, "center");
  });

  panel(ctx, w / 2 - 470, h - 102, 940, 76, 16);
  bigText(ctx, "ENTER  FLY        ←→  CHOOSE MISSION        WASD / ARROWS  STICK        SHIFT · CTRL  THROTTLE",
    w / 2, h - 78, 21, PAPER, "center", 800);
  bigText(ctx, "SPACE drop parcel · C cockpit · B brake · P pause · mouse drag steers",
    w / 2, h - 46, 18, GOLD, "center", 700);
}

export function drawCockpit(ctx, w, h, plane, time) {
  // Windshield frame and glareshield.
  ctx.fillStyle = "#16242f";
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, h * 0.52);
  ctx.quadraticCurveTo(w * 0.16, h * 0.66, w * 0.3, h * 0.7);
  ctx.lineTo(w * 0.7, h * 0.7);
  ctx.quadraticCurveTo(w * 0.84, h * 0.66, w, h * 0.52);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#22303c";
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, h * 0.62);
  ctx.quadraticCurveTo(w * 0.2, h * 0.74, w * 0.34, h * 0.76);
  ctx.lineTo(w * 0.66, h * 0.76);
  ctx.quadraticCurveTo(w * 0.8, h * 0.74, w, h * 0.62);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  // A-pillars.
  ctx.strokeStyle = "#16242f";
  ctx.lineWidth = 34; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(w * 0.055, h * 0.66); ctx.lineTo(w * 0.16, -20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.945, h * 0.66); ctx.lineTo(w * 0.84, -20); ctx.stroke();
  // Centre post + compass ball on the glareshield.
  ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(w / 2, h * 0.72); ctx.lineTo(w / 2, -10); ctx.stroke();

  const dashY = h * 0.845;
  // Six-pack of lit round gauges.
  const gauges = [
    { label: "AIRSPEED", value: `${knots(plane.speed)}`, unit: "KT", frac: plane.speed / 95 },
    { label: "ALTITUDE", value: `${feet(plane.pos[1])}`, unit: "FT", frac: (plane.pos[1] % 300) / 300 },
    { label: "HEADING", value: `${String(headingDegrees(plane)).padStart(3, "0")}°`, unit: "", frac: headingDegrees(plane) / 360 },
    { label: "CLIMB", value: `${Math.round(plane.verticalSpeed * 197)}`, unit: "FPM", frac: clamp(0.5 + plane.verticalSpeed / 24, 0, 1) },
    { label: "FUEL", value: `${Math.round(plane.fuel)}%`, unit: "", frac: plane.fuel / 100 },
    { label: "THROTTLE", value: `${Math.round(plane.throttle * 100)}%`, unit: "", frac: plane.throttle },
  ];
  gauges.forEach((g, i) => {
    const gx = w * 0.5 + (i - 2.5) * 127;
    drawGauge(ctx, gx, dashY, 52, g);
  });
  drawAttitudeBall(ctx, w * 0.5, dashY - 156, 58, plane);
  bigText(ctx, "ATTITUDE", w * 0.5, dashY - 230, 15, GOLD, "center", 800);

  // Yoke that moves with the stick, throttle quadrant, parcel lever.
  const yokeX = w * 0.5 + plane.aileron * 46;
  const yokeY = h * 0.965 + plane.elevator * 20;
  ctx.strokeStyle = "#0d1a24"; ctx.lineWidth = 17; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(w * 0.5, h + 30); ctx.lineTo(yokeX, yokeY); ctx.stroke();
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(plane.aileron * 0.55);
  ctx.strokeStyle = "#0d1a24"; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.arc(0, 0, 74, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-74, 0); ctx.lineTo(74, 0); ctx.stroke();
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
  bigText(ctx, "PP", 0, 1, 17, PAPER, "center");
  ctx.restore();

  const quadX = w * 0.845, quadY = h * 0.9;
  panel(ctx, quadX - 58, quadY - 88, 116, 150, 14);
  bigText(ctx, "THROTTLE", quadX, quadY - 66, 15, GOLD, "center", 800);
  ctx.strokeStyle = PAPER; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(quadX, quadY + 42); ctx.lineTo(quadX, quadY - 42); ctx.stroke();
  const knobY = quadY + 42 - plane.throttle * 84;
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.arc(quadX, knobY, 17, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = PAPER; ctx.stroke();

  const leverX = w * 0.155;
  panel(ctx, leverX - 58, quadY - 88, 116, 150, 14);
  bigText(ctx, "PARCELS", leverX, quadY - 66, 15, GOLD, "center", 800);
  bigText(ctx, `${plane.parcels}`, leverX, quadY - 8, 52, PAPER, "center");
  bigText(ctx, "SPACE TO DROP", leverX, quadY + 38, 14, TEAL, "center", 800);

  // Warning lamps, lit for real.
  const lamps = [
    { label: "STALL", on: plane.stalled },
    { label: "FUEL", on: plane.fuel < 22 },
    { label: "HULL", on: plane.damage > 55 },
    { label: "GEAR", on: plane.onGround },
  ];
  lamps.forEach((lamp, i) => {
    const lx = w * 0.5 + (i - 1.5) * 118, ly = h * 0.715;
    ctx.beginPath(); ctx.roundRect(lx - 48, ly - 17, 96, 34, 9);
    ctx.fillStyle = lamp.on ? (lamp.label === "GEAR" ? "#2f9e5f" : RED) : "rgba(255,246,229,0.14)";
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = PAPER; ctx.stroke();
    bigText(ctx, lamp.label, lx, ly + 1, 17, lamp.on ? "#ffffff" : "rgba(255,246,229,0.55)", "center", 800);
  });
  void time;
}

function drawGauge(ctx, x, y, r, g) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#0d1f2b"; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = "#3d5a6b"; ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,246,229,0.85)"; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = i > 8 ? RED : PAPER;
    ctx.lineWidth = i % 5 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 13), y + Math.sin(a) * (r - 13));
    ctx.lineTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clamp(g.frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(needle) * (r - 16), y + Math.sin(needle) * (r - 16));
  ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
  bigText(ctx, g.value, x, y + r * 0.52, 21, PAPER, "center");
  bigText(ctx, g.label + (g.unit ? " " + g.unit : ""), x, y + r + 17, 13.5, GOLD, "center", 800);
}

export function drawDebrief(ctx, w, h, state, plane) {
  ctx.fillStyle = "rgba(10,38,56,0.45)";
  ctx.fillRect(0, 0, w, h);
  const bw = 640, bh = 520, x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  panel(ctx, x, y, bw, bh, 24);
  // Postmark.
  ctx.save();
  ctx.translate(x + bw - 78, y + 96);
  ctx.rotate(-0.18);
  ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.lineWidth = 4; ctx.strokeStyle = RED; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 45, 0, Math.PI * 2);
  ctx.lineWidth = 2; ctx.stroke();
  bigText(ctx, "DELIVERED", 0, -8, 16, RED, "center", 800);
  bigText(ctx, "★ ★ ★", 0, 16, 15, RED, "center", 800);
  ctx.restore();

  bigText(ctx, state.failed ? "SORTIE LOST" : "SORTIE COMPLETE", w / 2, y + 62, 46,
    state.failed ? RED : GOLD, "center");
  bigText(ctx, `MISSION ${state.mission.number} · ${state.mission.name}`, w / 2, y + 106, 22, PAPER, "center", 800);

  // Stars.
  for (let i = 0; i < 3; i++) {
    const sx = w / 2 + (i - 1) * 92, sy = y + 168;
    drawStar(ctx, sx, sy, 40, i < state.stars ? GOLD : "rgba(255,246,229,0.25)");
  }

  const rows = [
    ["SCORE", `${state.score}`],
    ["TIME", formatClock(state.elapsed) + (state.mission.parTime ? `  (par ${formatClock(state.mission.parTime)})` : "")],
    ["TIME BONUS", `+${state.timeBonus || 0}`],
    ["FUEL LEFT", `${Math.round(plane.fuel)}%   +${state.fuelBonus || 0}`],
    ["HULL DAMAGE", `${Math.round(plane.damage)}%   −${state.damagePenalty || 0}`],
  ];
  if (state.mission.kind === "rings") rows.push(["RINGS · CENTRED", `${state.ringsHit}/8 · ${state.ringsCentred} dead-centre`]);
  if (state.mission.kind === "drops") rows.push(["BEST DROP", state.bestDrop === null ? "—" : `${Math.round(state.bestDrop)} m from the green`]);
  if (state.mission.kind === "landing") rows.push(["TOUCHDOWN", state.landedInBox ? "Inside the stripes" : "Outside the box"]);
  rows.forEach((row, i) => {
    const ry = y + 236 + i * 38;
    bigText(ctx, row[0], x + 70, ry, 20, "rgba(255,246,229,0.85)", "left", 800);
    bigText(ctx, row[1], x + bw - 70, ry, 22, PAPER, "right");
  });

  bigText(ctx, "ENTER  NEXT SORTIE        R  FLY IT AGAIN        ESC  MISSION BOARD",
    w / 2, y + bh - 42, 19, GOLD, "center", 800);
}

function drawStar(ctx, x, y, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
}

export function drawPauseHelp(ctx, w, h) {
  ctx.fillStyle = "rgba(10,38,56,0.55)";
  ctx.fillRect(0, 0, w, h);
  const bw = 620, bh = 470, x = w / 2 - bw / 2, y = h / 2 - bh / 2;
  panel(ctx, x, y, bw, bh, 24);
  bigText(ctx, "PILOT'S NOTES", w / 2, y + 54, 40, GOLD, "center");
  const lines = [
    ["W / ↑", "nose down — S / ↓ pulls the nose up"],
    ["A D / ← →", "bank left and right (the turn follows the bank)"],
    ["SHIFT / CTRL", "throttle up / down — or R and F"],
    ["SPACE", "drop a parcel (watch the drift)"],
    ["C", "chase camera ⇄ cockpit"],
    ["B", "wheel brakes on the ground"],
    ["Mouse drag", "steer with the stick"],
    ["P / ESC", "pause · mission board"],
    ["", "Stall speed 48 kt. Land slow, wings level,"],
    ["", "sink under 700 fpm and she forgives you."],
  ];
  lines.forEach((line, i) => {
    const ly = y + 112 + i * 34;
    bigText(ctx, line[0], x + 56, ly, 20, GOLD, "left", 800);
    bigText(ctx, line[1], x + 216, ly, 19, PAPER, "left", 700);
  });
  bigText(ctx, "P  BACK TO THE SKY", w / 2, y + bh - 36, 20, TEAL, "center", 800);
}
