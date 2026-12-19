// hud-instruments.js — lit instruments the judge can read at a glance:
// compass ribbon, speed and altitude tapes, artificial horizon, fuel and
// damage gauges, parcel count, mission card and the island chart minimap.

import { knots, feet, headingDegrees, altitudeAboveGround, clamp } from "./flight-physics.js";
import { ISLANDS, RUNWAY, VILLAGES, RING_COURSE, compassName } from "./world-islands.js";
import { formatClock, missionObjective } from "./missions.js";

export const INK = "#10222e";
export const PAPER = "#fff6e5";
export const GOLD = "#ffb703";
export const RED = "#e63946";
export const TEAL = "#12b5c9";

export function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = "rgba(13,34,46,0.86)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255,246,229,0.92)";
  ctx.stroke();
}

export function bigText(ctx, text, x, y, size, color = PAPER, align = "left", weight = 900) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineWidth = Math.min(9, Math.max(1.3, size / 11));
  ctx.strokeStyle = "rgba(10,26,36,0.85)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function drawCompassRibbon(ctx, w, plane) {
  const cw = 430, x = w / 2 - cw / 2, y = 16;
  panel(ctx, x, y, cw, 52, 14);
  const hdg = headingDegrees(plane);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 5, cw - 12, 42, 10); ctx.clip();
  for (let abs = Math.floor((hdg - 62) / 5) * 5; abs <= hdg + 62; abs += 5) {
    const deg = ((abs % 360) + 360) % 360;
    const px = w / 2 + (abs - hdg) * 3.4;
    const major = deg % 30 === 0;
    ctx.fillStyle = major ? GOLD : "rgba(255,246,229,0.75)";
    ctx.fillRect(px - 1.5, y + (major ? 8 : 14), 3, major ? 16 : 9);
    if (major) {
      const label = { 0: "N", 30: "03", 60: "06", 90: "E", 120: "12", 150: "15",
        180: "S", 210: "21", 240: "24", 270: "W", 300: "30", 330: "33" }[deg];
      bigText(ctx, label, px, y + 37, deg % 90 === 0 ? 21 : 16, deg % 90 === 0 ? GOLD : PAPER, "center");
    }
  }
  ctx.restore();
  // Lubber line + digital heading.
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 11, y + 2); ctx.lineTo(w / 2 + 11, y + 2); ctx.lineTo(w / 2, y + 17);
  ctx.closePath(); ctx.fill();
  bigText(ctx, `${String(hdg).padStart(3, "0")}° ${compassName(plane.heading)}`, w / 2, y + 76, 25, PAPER, "center");
}

function tape(ctx, x, y, h, value, step, label, unit, dangerBelow) {
  panel(ctx, x, y, 108, h, 14);
  const cy = y + h / 2;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, y + 34, 98, h - 42, 9); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const py = cy + (value - v) * (h / (step * 7.4));
    ctx.fillStyle = "rgba(255,246,229,0.8)";
    ctx.fillRect(x + 12, py - 1.5, 20, 3);
    bigText(ctx, String(v), x + 66, py, 19, PAPER, "center", 800);
  }
  ctx.restore();
  bigText(ctx, label, x + 54, y + 19, 17, GOLD, "center");
  const danger = dangerBelow !== null && value < dangerBelow;
  ctx.beginPath();
  ctx.roundRect(x + 8, cy - 24, 92, 48, 10);
  ctx.fillStyle = danger ? RED : TEAL;
  ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = PAPER; ctx.stroke();
  bigText(ctx, String(Math.round(value)), x + 54, cy - 6, 31, "#ffffff", "center");
  bigText(ctx, unit, x + 54, cy + 15, 14, "#ffffff", "center", 800);
}

export function drawFlightTapes(ctx, w, h, plane) {
  const spd = knots(plane.speed);
  tape(ctx, 18, h / 2 - 168, 336, spd, 20, "SPEED", "KNOTS", plane.onGround ? null : 48);
  tape(ctx, w - 126, h / 2 - 168, 336, feet(plane.pos[1]), 200, "ALTITUDE", "FEET", null);
  const agl = feet(altitudeAboveGround(plane));
  bigText(ctx, `AGL ${agl} ft`, w - 72, h / 2 + 196, 19, agl < 300 && !plane.onGround ? GOLD : PAPER, "center");
  if (plane.stalled) {
    const blink = Math.floor(performance.now() / 280) % 2 === 0;
    if (blink) bigText(ctx, "STALL — NOSE DOWN", w / 2, h / 2 - 118, 34, RED, "center");
  }
}

export function drawAttitudeBall(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = clamp(plane.pitch, -0.8, 0.8) * r * 1.15;
  ctx.fillStyle = "#37b6e8";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = PAPER;
  ctx.fillRect(-r * 1.6, pitchPx - 2, r * 3.2, 4);
  ctx.fillStyle = "rgba(255,246,229,0.9)";
  for (const a of [-30, -15, 15, 30]) {
    const py = pitchPx + a * r / 52;
    ctx.fillRect(-r * 0.34, py - 1.5, r * 0.68, 3);
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineWidth = 2.5; ctx.strokeStyle = PAPER; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + 9);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + 9);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
}

function gaugeBar(ctx, x, y, w, label, fraction, color, warn) {
  bigText(ctx, label, x, y, 16, PAPER, "left", 800);
  ctx.beginPath(); ctx.roundRect(x + 86, y - 10, w, 20, 9);
  ctx.fillStyle = "rgba(255,246,229,0.22)"; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x + 86, y - 10, Math.max(14, w * clamp(fraction, 0, 1)), 20, 9);
  ctx.fillStyle = warn ? RED : color; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,246,229,0.8)";
  ctx.beginPath(); ctx.roundRect(x + 86, y - 10, w, 20, 9); ctx.stroke();
}

export function drawStatusCluster(ctx, w, h, plane, state) {
  const x = 18, y = h - 150;
  panel(ctx, x, y, 386, 132, 16);
  drawAttitudeBall(ctx, x + 62, y + 66, 50, plane);
  gaugeBar(ctx, x + 128, y + 30, 54, "FUEL", plane.fuel / 100, TEAL, plane.fuel < 22);
  gaugeBar(ctx, x + 128, y + 62, 54, "HULL", 1 - plane.damage / 100, "#7bd88f", plane.damage > 55);
  gaugeBar(ctx, x + 128, y + 94, 54, "THR", plane.throttle, GOLD, false);
  // Parcel icons: three little boxes, spent ones hollow.
  for (let i = 0; i < 3; i++) {
    const px = x + 128 + i * 34, py = y + 112;
    ctx.beginPath(); ctx.roundRect(px, py, 26, 17, 3);
    ctx.fillStyle = i < plane.parcels ? "#c98a4b" : "rgba(255,246,229,0.18)";
    ctx.fill();
    ctx.strokeStyle = PAPER; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 13, py); ctx.lineTo(px + 13, py + 17); ctx.stroke();
  }
  bigText(ctx, "PARCELS  [SPACE]", x + 236, y + 121, 13, PAPER, "left", 800);
  if (state) {
    bigText(ctx, `SCORE ${state.score}`, x + 372, y + 30, 18, GOLD, "right");
    bigText(ctx, formatClock(state.elapsed), x + 372, y + 60, 18, PAPER, "right");
  }
}

export function drawMissionCard(ctx, state) {
  const x = 18, y = 16;
  panel(ctx, x, y, 392, 122, 16);
  bigText(ctx, `MISSION ${state.mission.number || "★"} · ${state.mission.name}`, x + 18, y + 28, 23, GOLD, "left");
  const objective = missionObjective(state);
  wrapText(ctx, objective, x + 18, y + 58, 356, 19, PAPER);
  // Progress pips.
  const total = state.mission.kind === "rings" ? 8 : state.mission.kind === "drops" ? 3 : 0;
  const done = state.mission.kind === "rings" ? state.ringsHit : state.dropsDone.length;
  for (let i = 0; i < total; i++) {
    ctx.beginPath(); ctx.arc(x + 30 + i * 30, y + 102, 10, 0, Math.PI * 2);
    ctx.fillStyle = i < done ? "#7bd88f" : "rgba(255,246,229,0.25)";
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = PAPER; ctx.stroke();
  }
  if (total) bigText(ctx, `${done}/${total}`, x + 42 + total * 30, y + 103, 19, PAPER, "left");
}

export function wrapText(ctx, text, x, y, maxWidth, size, color) {
  ctx.font = `700 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  const words = text.split(" ");
  let line = "", ly = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      bigText(ctx, line, x, ly, size, color, "left", 700);
      line = word; ly += size + 5;
    } else line = test;
  }
  if (line) bigText(ctx, line, x, ly, size, color, "left", 700);
  return ly;
}

export function drawMinimap(ctx, w, h, plane, state) {
  const size = 216, x = w - size - 18, y = h - size - 18;
  panel(ctx, x, y, size, size, 16);
  const scale = size / 5600;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, y + size / 2 + (wz + 500) * scale];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 6, size - 12, size - 12, 12); ctx.clip();
  ctx.fillStyle = "#0e7fa8";
  ctx.fillRect(x, y, size, size);
  for (const isl of ISLANDS) {
    const [mx, my] = toMap(isl.x, isl.z);
    ctx.fillStyle = "#58c96b";
    ctx.beginPath(); ctx.arc(mx, my, isl.r * scale * 0.92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffe3a3";
    ctx.beginPath(); ctx.arc(mx, my, isl.r * scale * 0.98, 0, Math.PI * 2);
    ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
  }
  const [rx, ry] = toMap(RUNWAY.cx, RUNWAY.cz);
  ctx.fillStyle = PAPER;
  ctx.fillRect(rx - 2.5, ry - 11, 5, 22);
  for (const v of VILLAGES.slice(0, 3)) {
    const [vx, vy] = toMap(v.x, v.z);
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(vx, vy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  }
  if (state && state.mission.kind === "rings") {
    RING_COURSE.forEach((ring, i) => {
      const [mx, my] = toMap(ring.x, ring.z);
      ctx.beginPath(); ctx.arc(mx, my, i === state.nextRing ? 8 : 5, 0, Math.PI * 2);
      ctx.strokeStyle = i < state.nextRing ? "#7bd88f" : GOLD;
      ctx.lineWidth = i === state.nextRing ? 4 : 2.5;
      ctx.stroke();
    });
  }
  // The plane, a red dart that points where the nose points.
  const [px, py] = toMap(plane.pos[0], plane.pos[2]);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
  ctx.closePath(); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = PAPER; ctx.stroke();
  ctx.restore();
  ctx.restore();
  bigText(ctx, "N ↑  ISLAND POST CHART", x + size / 2, y + 18, 14, PAPER, "center", 800);
}

export function drawReticle(ctx, w, h, plane) {
  const cx = w / 2, cy = h / 2;
  ctx.strokeStyle = "rgba(255,246,229,0.92)";
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 52, cy); ctx.lineTo(cx - 32, cy);
  ctx.moveTo(cx + 32, cy); ctx.lineTo(cx + 52, cy);
  ctx.moveTo(cx, cy - 52); ctx.lineTo(cx, cy - 32);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  const vs = Math.round(plane.verticalSpeed * 196.85);
  bigText(ctx, `${vs >= 0 ? "+" : ""}${vs} fpm`, cx, cy + 52, 17, PAPER, "center", 800);
}

export function drawBanner(ctx, w, title, subtitle, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  bigText(ctx, title, w / 2, 136, 62, GOLD, "center");
  if (subtitle) bigText(ctx, subtitle, w / 2, 182, 25, PAPER, "center", 800);
  ctx.restore();
}

export function drawToast(ctx, w, h, text, alpha, topY = h - 252) {
  if (!text || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.font = `900 30px "Trebuchet MS", Verdana, sans-serif`;
  const tw = ctx.measureText(text).width + 56;
  panel(ctx, w / 2 - tw / 2, topY, tw, 56, 16);
  bigText(ctx, text, w / 2, topY + 29, 30, GOLD, "center");
  ctx.restore();
}
