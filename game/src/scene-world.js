// scene-world.js — draws the archipelago: ocean, terrain mesh, runway with
// PAPI lights, villages, trees, lighthouse, turbines, boats, rings, clouds.

import { terrainHeight, terrainColor, RUNWAY, VILLAGES, RING_COURSE, ISLANDS as ISLANDS_HALO } from "./world-islands.js";
import { hexRgb, boxPolys, placePoint } from "./renderer-3d.js";

const OCEAN_DEEP = hexRgb("#0e7fa8");
const OCEAN_SHALLOW = hexRgb("#27c2c9");
const ASPHALT = hexRgb("#39434e");
const PAINT = hexRgb("#ffffff");
const GOLD = hexRgb("#ffb703");
const GOLD_DIM = hexRgb("#c77d0a");

export function drawOcean(r, camPos, time) {
  const size = 4600;
  const cx = camPos[0], cz = camPos[2];
  r.poly([[cx - size, -0.4, cz - size], [cx + size, -0.4, cz - size],
          [cx + size, -0.4, cz + size], [cx - size, -0.4, cz + size]],
         OCEAN_DEEP, { flat: true, sortDepth: 4200 });
  // Shallow turquoise halos where the sea shelves up to each island.
  for (const isl of ISLANDS_HALO) {
    const seg = 30, rad = isl.r * 1.12;
    const pts = [];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2;
      pts.push([isl.x + Math.cos(a) * rad, 0.12, isl.z + Math.sin(a) * rad]);
    }
    r.poly(pts, OCEAN_SHALLOW, { flat: true, alpha: 0.5 });
  }
  // Sun glitter: small bright flecks drifting on the swell.
  for (let i = 0; i < 90; i++) {
    const gx = cx + ((i * 733 + Math.floor(time * 3) * 37) % 3600) - 1800;
    const gz = cz + ((i * 1049) % 3600) - 1800;
    const tw = 0.5 + 0.5 * Math.sin(time * 2.2 + i * 2.7);
    if (tw > 0.72) r.billboard([gx, 0.6, gz], 3.2, hexRgb("#dff9ff"), 0.5);
  }
}

export function drawTerrain(r, camPos) {
  const step = 60, cells = 38;
  const cx = Math.round(camPos[0] / step) * step;
  const cz = Math.round(camPos[2] / step) * step;
  const heights = new Map();
  const H = (x, z) => {
    const key = x + "," + z;
    let h = heights.get(key);
    if (h === undefined) { h = terrainHeight(x, z); heights.set(key, h); }
    return h;
  };
  for (let i = -cells; i < cells; i++) {
    for (let j = -cells; j < cells; j++) {
      const x = cx + i * step, z = cz + j * step;
      const h00 = H(x, z), h10 = H(x + step, z), h11 = H(x + step, z + step), h01 = H(x, z + step);
      const top = Math.max(h00, h10, h11, h01);
      if (top < -6) continue; // open sea: the ocean plane already covers it
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      const mid = (h00 + h10 + h11 + h01) / 4;
      const rgb = terrainColor(mid, slope, x, z);
      r.poly([[x, h00, z], [x + step, h10, z], [x + step, h11, z + step], [x, h01, z + step]], rgb);
    }
  }
}

export function drawRunway(r, time, lit) {
  const { cx, cz, length, width, elevation } = RUNWAY;
  const y = elevation + 0.35;
  const z0 = cz - length / 2, z1 = cz + length / 2;
  // Apron and strip, segmented so painter sorting stays local and the
  // terrain mesh never paints over the asphalt.
  for (let z = z1 - 90; z < z1 + 40; z += 43) {
    r.poly([[cx - 70, y - 0.1, z], [cx + 70, y - 0.1, z],
            [cx + 70, y - 0.1, z + 43], [cx - 70, y - 0.1, z + 43]], hexRgb("#8d99a6"), { flat: true });
  }
  for (let z = z0; z < z1; z += 38) {
    const ze = Math.min(z1, z + 38);
    r.poly([[cx - width / 2, y, z], [cx + width / 2, y, z],
            [cx + width / 2, y, ze], [cx - width / 2, y, ze]], ASPHALT, { flat: true });
    for (const side of [-1, 1]) {
      r.poly([[cx + side * (width / 2 - 1.4), y + 0.06, z], [cx + side * width / 2, y + 0.06, z],
              [cx + side * width / 2, y + 0.06, ze], [cx + side * (width / 2 - 1.4), y + 0.06, ze]],
             PAINT, { flat: true });
    }
  }
  for (let z = z0 + 26; z < z1 - 20; z += 44) {
    r.poly([[cx - 1.1, y + 0.06, z], [cx + 1.1, y + 0.06, z],
            [cx + 1.1, y + 0.06, z + 22], [cx - 1.1, y + 0.06, z + 22]], PAINT, { flat: true });
  }
  for (let i = 0; i < 6; i++) {
    const x = cx - width / 2 + 3 + i * (width - 6) / 6;
    r.poly([[x, y + 0.06, z0 + 6], [x + 2.6, y + 0.06, z0 + 6],
            [x + 2.6, y + 0.06, z0 + 34], [x, y + 0.06, z0 + 34]], PAINT, { flat: true });
  }
  // Striped touchdown box for Mission 3 (northbound landing).
  for (let i = 0; i < 5; i++) {
    const z = cz - 150 + i * 24;
    r.poly([[cx - width / 2 + 2, y + 0.07, z], [cx + width / 2 - 2, y + 0.07, z],
            [cx + width / 2 - 2, y + 0.07, z + 11], [cx - width / 2 + 2, y + 0.07, z + 11]],
           i % 2 ? hexRgb("#ffb703") : hexRgb("#e63946"), { flat: true });
  }
  // Runway number "36" as chunky painted blocks.
  drawPaintedNumber(r, cx, z0 + 78, y + 0.07);
  // Edge lights and PAPI: two red, two white on the glide.
  for (let z = z0; z <= z1; z += 46) {
    for (const side of [-1, 1]) {
      r.billboard([cx + side * (width / 2 + 3), y + 1.2, z], 1.5,
        lit ? hexRgb("#ffe66d") : hexRgb("#fff6c9"), 1);
    }
  }
  const papi = ["#ff2e4d", "#ff2e4d", "#ffffff", "#ffffff"];
  papi.forEach((c, i) => {
    r.billboard([cx - width / 2 - 9 - i * 4.5, y + 1.6, cz - 120], 2.1, hexRgb(c), 1);
  });
  // Windsock, hangar and the post office hut.
  const sockBase = [cx + 52, y, cz + 60];
  r.beam(sockBase, [sockBase[0], y + 17, sockBase[2]], 0.5, hexRgb("#5a6672"));
  const flap = Math.sin(time * 3.1) * 1.6;
  r.beam([sockBase[0], y + 17, sockBase[2]],
         [sockBase[0] + 11, y + 15.6 + flap, sockBase[2] + 3], 1.7, hexRgb("#ff7b00"));
  boxPolys(r, [cx - 88, y, cz + 120], 0, 46, 17, 40, hexRgb("#2e86ab"));
  boxPolys(r, [cx - 88, y + 17, cz + 120], 0, 50, 3, 44, hexRgb("#e63946"));
  boxPolys(r, [cx + 78, y, cz + 150], 0, 26, 11, 20, hexRgb("#fff3d6"));
  boxPolys(r, [cx + 78, y + 11, cz + 150], 0, 30, 3, 24, hexRgb("#e63946"));
  r.billboard([cx + 78, y + 8, cz + 139], 3.4, GOLD, 1); // post office sign disc
}

function drawPaintedNumber(r, cx, z, y) {
  // Blocky "36" built from painted quads, readable on final approach.
  const seg = (x, zz, w, d) => r.poly(
    [[x, y, zz], [x + w, y, zz], [x + w, y, zz + d], [x, y, zz + d]], PAINT, { flat: true });
  const digit = (ox, rows) => {
    rows.forEach((row, ri) => {
      [...row].forEach((ch, ci) => { if (ch === "#") seg(ox + ci * 2.6, z + ri * 4.4, 2.3, 4); });
    });
  };
  digit(cx - 9, ["## ", "  #", " # ", "  #", "## "]);
  digit(cx + 1.5, [" # ", "#  ", "## ", "# #", " # "]);
}

export function drawProps(r, props, camPos, time, storm) {
  const near = (x, z, d) => Math.hypot(x - camPos[0], z - camPos[2]) < d;

  for (const t of props.trees) {
    if (!near(t.x, t.z, 1900)) continue;
    const s = t.s;
    const green = t.hue > 0.82 ? hexRgb("#f2b705") : t.hue > 0.6 ? hexRgb("#2f9e5f") : hexRgb("#1f7a44");
    r.beam([t.x, t.y, t.z], [t.x, t.y + 5 * s, t.z], 0.55 * s, hexRgb("#7a4a21"));
    r.billboard([t.x, t.y + 8.5 * s, t.z], 5.2 * s, green, 1);
    r.billboard([t.x + 2.4 * s, t.y + 6.4 * s, t.z + 1], 3.6 * s, green, 1);
  }

  for (const h of props.houses) {
    if (!near(h.x, h.z, 2100)) continue;
    boxPolys(r, [h.x, h.y, h.z], h.rot, h.w, h.h, h.d, hexRgb(h.wall));
    // Pitched roof as a prism cap.
    const c = (lx, ly, lz) => placePoint([lx, ly, lz], [h.x, h.y, h.z], h.rot, 0, 0);
    const hw = h.w / 2 + 1.2, hd = h.d / 2 + 1.2, top = h.h + h.w * 0.34;
    r.poly([c(-hw, h.h, -hd), c(0, top, -hd), c(0, top, hd), c(-hw, h.h, hd)], hexRgb(h.roof));
    r.poly([c(hw, h.h, -hd), c(hw, h.h, hd), c(0, top, hd), c(0, top, -hd)], hexRgb(h.roof));
    r.billboard(c(0, h.h * 0.55, -h.d / 2 - 0.4), 1.5, hexRgb("#ffe66d"), 1); // lit window
  }

  for (const v of VILLAGES) {
    // Village green target ring for parcel drops.
    const y = Math.max(2, (v.y ?? terrainHeight(v.x, v.z))) + 0.5;
    ringOnGround(r, v.x, y, v.z, 46, GOLD);
    ringOnGround(r, v.x, y + 0.1, v.z, 20, hexRgb("#e63946"));
  }

  const lh = props.lighthouse;
  if (near(lh.x, lh.z, 3400)) {
    for (let i = 0; i < 5; i++) {
      boxPolys(r, [lh.x, lh.y + i * 11, lh.z], 0.4, 13 - i * 1.1, 11, 13 - i * 1.1,
        i % 2 ? hexRgb("#e63946") : PAINT);
    }
    boxPolys(r, [lh.x, lh.y + 55, lh.z], 0.4, 9, 7, 9, hexRgb("#22303c"));
    const pulse = 0.65 + 0.35 * Math.sin(time * 2.4);
    r.billboard([lh.x, lh.y + 59, lh.z], 7 * pulse + 3, hexRgb("#ffe66d"), 0.95);
    const sweep = time * 0.7;
    r.beam([lh.x, lh.y + 59, lh.z],
           [lh.x + Math.cos(sweep) * 420, lh.y + 30, lh.z + Math.sin(sweep) * 420],
           7, hexRgb("#ffe66d"), storm ? 0.5 : 0.22);
  }

  for (const tb of props.turbines) {
    if (!near(tb.x, tb.z, 2600)) continue;
    r.beam([tb.x, tb.y, tb.z], [tb.x, tb.y + 52, tb.z], 1.6, PAINT);
    const hub = [tb.x, tb.y + 54, tb.z - 3];
    for (let i = 0; i < 3; i++) {
      const a = tb.phase + time * (storm ? 3.4 : 1.5) + i * Math.PI * 2 / 3;
      r.beam(hub, [hub[0] + Math.cos(a) * 24, hub[1] + Math.sin(a) * 24, hub[2]], 1.5, PAINT);
    }
    r.billboard(hub, 2.6, hexRgb("#e63946"), 1);
  }

  for (const b of props.boats) {
    if (!near(b.x, b.z, 2400)) continue;
    const bob = Math.sin(time * 1.3 + b.x) * 0.7;
    boxPolys(r, [b.x, bob, b.z], b.rot, 7 * b.s, 3.4 * b.s, 20 * b.s, hexRgb(b.hull));
    boxPolys(r, [b.x, bob + 3.4 * b.s, b.z], b.rot, 5 * b.s, 4 * b.s, 7 * b.s, PAINT);
    const mastTop = placePoint([0, 17 * b.s, 2], [b.x, bob, b.z], b.rot, 0, 0);
    r.beam([b.x, bob + 3, b.z], mastTop, 0.4, hexRgb("#5a6672"));
    const sailTip = placePoint([0, 4, -6 * b.s], [b.x, bob, b.z], b.rot, 0, 0);
    r.poly([mastTop, sailTip, [b.x, bob + 4, b.z]], PAINT, { alpha: 0.96 });
  }

  for (const buoy of props.buoys) {
    if (!near(buoy.x, buoy.z, 2000)) continue;
    const bob = Math.sin(time * 1.8 + buoy.phase) * 0.9;
    r.billboard([buoy.x, 2 + bob, buoy.z], 2.6, hexRgb("#ff7b00"), 1);
    r.billboard([buoy.x, 5.4 + bob, buoy.z], 1.3, hexRgb("#ffe66d"), 1);
  }

  for (const cloud of props.clouds) {
    const drift = ((time * 6 + cloud.seed * 40) % 5600) - 2800;
    const x = cloud.x + drift * 0.14;
    if (!near(x, cloud.z, 3800)) continue;
    const tint = storm ? hexRgb("#8fa3b5") : PAINT;
    for (let i = 0; i < cloud.puffs; i++) {
      const ox = (i - cloud.puffs / 2) * cloud.s * 0.42;
      const oy = Math.sin(cloud.seed + i * 1.9) * cloud.s * 0.13;
      r.billboard([x + ox, cloud.y + oy, cloud.z + Math.cos(cloud.seed + i) * 26],
        cloud.s * (0.4 + 0.1 * Math.sin(cloud.seed * 3 + i)), tint, storm ? 0.94 : 0.96);
    }
  }
}

function ringOnGround(r, cx, y, cz, radius, rgb) {
  const seg = 26;
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    r.poly([
      [cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius],
      [cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius],
      [cx + Math.cos(a1) * (radius - 5), y, cz + Math.sin(a1) * (radius - 5)],
      [cx + Math.cos(a0) * (radius - 5), y, cz + Math.sin(a0) * (radius - 5)],
    ], rgb, { flat: true });
  }
}

// The gold post rings: next one blazes, the rest wait their turn.
export function drawRings(r, nextRing, time, missionKind) {
  RING_COURSE.forEach((ring, i) => {
    if (missionKind !== "rings" && missionKind !== "free") return;
    const isNext = i === nextRing;
    const done = i < nextRing;
    const radius = 26;
    const seg = 30;
    const rgb = done ? hexRgb("#7bd88f") : isNext ? GOLD : GOLD_DIM;
    const pulse = isNext ? 1 + Math.sin(time * 4) * 0.045 : 1;
    const right = [Math.cos(ring.heading), 0, Math.sin(ring.heading)];
    for (let s = 0; s < seg; s++) {
      const a0 = s / seg * Math.PI * 2, a1 = (s + 1) / seg * Math.PI * 2;
      const pt = (a, rad) => [
        ring.x + right[0] * Math.cos(a) * rad * pulse,
        ring.y + Math.sin(a) * rad * pulse,
        ring.z + right[2] * Math.cos(a) * rad * pulse,
      ];
      r.poly([pt(a0, radius), pt(a1, radius), pt(a1, radius - 4.6), pt(a0, radius - 4.6)],
        rgb, { alpha: done ? 0.55 : 1, glow: isNext, flat: isNext, outline: isNext ? "#fff3b0" : null });
    }
    if (isNext) {
      // Beacon pillar so the objective reads from across the bay.
      r.beam([ring.x, ring.y - 130, ring.z], [ring.x, ring.y + 130, ring.z], 2.2, GOLD, 0.4);
      r.billboard([ring.x, ring.y + radius + 13, ring.z], 6.5, GOLD, 1);
    }
  });
}

export function drawParcel(r, parcel) {
  const [x, y, z] = parcel.pos;
  boxPolys(r, [x, y - 0.8, z], parcel.sway, 2.2, 1.8, 2.2, hexRgb("#c98a4b"));
  if (!parcel.landed) {
    // Parachute canopy: a striped dome of billboards and shroud lines.
    r.billboard([x, y + 4.6, z], 4.4, hexRgb("#e63946"), 0.97);
    r.billboard([x, y + 5.1, z], 3.1, PAINT, 0.97);
    for (const [ox, oz] of [[-3.6, 0], [3.6, 0], [0, -3.6], [0, 3.6]]) {
      r.beam([x + ox, y + 4.2, z + oz], [x, y + 0.6, z], 0.12, hexRgb("#22303c"), 0.8);
    }
  }
}

export function drawBirds(r, time, camPos) {
  for (let flock = 0; flock < 3; flock++) {
    const cx = camPos[0] + Math.sin(time * 0.05 + flock * 2.2) * 700;
    const cz = camPos[2] - 500 + Math.cos(time * 0.04 + flock * 1.7) * 600;
    const cy = 210 + flock * 55 + Math.sin(time * 0.6 + flock) * 9;
    for (let i = 0; i < 7; i++) {
      const ox = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 17;
      const oz = Math.ceil(i / 2) * 15;
      const flap = Math.sin(time * 9 + i * 1.3) * 2.6;
      const bx = cx + ox, bz = cz + oz;
      r.beam([bx - 4.6, cy + flap, bz], [bx, cy, bz], 0.55, hexRgb("#22303c"), 0.9);
      r.beam([bx, cy, bz], [bx + 4.6, cy + flap, bz], 0.55, hexRgb("#22303c"), 0.9);
    }
  }
}
