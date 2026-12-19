// world-islands.js — the Northern Isles: analytic terrain, villages, runway,
// ring course, lighthouse, turbines, boats. Everything is seeded and
// deterministic so screenshots and replays match byte for byte.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// Island peaks: x, z, radius, height, name.
export const ISLANDS = [
  { x: 0,     z: -420,  r: 620, h: 92,  name: "Postmaster Isle" },
  { x: -1250, z: -1150, r: 520, h: 128, name: "Gullspire" },
  { x: 1180,  z: -1350, r: 560, h: 104, name: "Tern Rock" },
  { x: -1500, z: 320,   r: 480, h: 74,  name: "Bramble Cay" },
  { x: 1420,  z: 260,   r: 540, h: 86,  name: "Kettle Island" },
  { x: -420,  z: 1350,  r: 500, h: 66,  name: "Lowwater" },
  { x: 760,   z: 1280,  r: 430, h: 58,  name: "Parcel Point" },
  { x: 60,    z: -2250, r: 700, h: 150, name: "The Far Post" },
];

// The home strip sits on a flattened shelf on Postmaster Isle's south shore.
export const RUNWAY = {
  cx: 0, cz: 60, heading: 0, length: 460, width: 34, elevation: 14,
  name: "Postmaster Strip 36",
};

export const VILLAGES = [
  { x: -1180, z: -980,  name: "Gullspire Village", roof: "#e4572e" },
  { x: 1260,  z: -1180, name: "Tern Rock Town",    roof: "#2e86ab" },
  { x: 1330,  z: 420,   name: "Kettle Harbour",    roof: "#f2b705" },
  { x: -360,  z: 1260,  name: "Lowwater Village",  roof: "#7b5ea7" },
  { x: -1380, z: 430,   name: "Bramble Cay Camp",  roof: "#3da855" },
];

function islandHeight(x, z) {
  let h = -14;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 > 4.5) continue;
    const dome = Math.exp(-d2 * 1.55);
    const ridge = 0.72 + 0.55 * valueNoise(x * 0.004 + isl.x, z * 0.004 + isl.z);
    h = Math.max(h, -12 + isl.h * dome * ridge);
  }
  h += (valueNoise(x * 0.012, z * 0.012) - 0.5) * 7 * Math.min(1, Math.max(0, h / 40));
  return h;
}

function flattenPad(x, z, cx, cz, radius, elevation, h) {
  const dx = x - cx, dz = z - cz;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d > radius * 1.9) return h;
  const t = Math.min(1, Math.max(0, (d - radius) / (radius * 0.9)));
  const s = t * t * (3 - 2 * t);
  return elevation + (h - elevation) * s;
}

export function terrainHeight(x, z) {
  let h = islandHeight(x, z);
  h = flattenPad(x, z, RUNWAY.cx, RUNWAY.cz, 330, RUNWAY.elevation, h);
  for (const v of VILLAGES) {
    h = flattenPad(x, z, v.x, v.z, 150, Math.max(9, islandHeight(v.x, v.z)), h);
  }
  return h;
}

export function terrainColor(h, slope, x, z) {
  const jitter = hash2(Math.floor(x / 60), Math.floor(z / 60)) * 0.08 - 0.04;
  const stops = [
    [-14, [16, 128, 150]], [0.4, [255, 227, 163]], [3, [255, 227, 163]],
    [9, [110, 205, 110]], [34, [88, 201, 107]], [62, [61, 168, 85]],
    [92, [84, 152, 96]], [112, [196, 196, 190]], [150, [240, 246, 250]],
  ];
  let rgb = stops[stops.length - 1][1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (h <= stops[i + 1][0]) {
      const t = Math.min(1, Math.max(0, (h - stops[i][0]) / (stops[i + 1][0] - stops[i][0])));
      rgb = stops[i][1].map((c, k) => c + (stops[i + 1][1][k] - c) * t);
      break;
    }
  }
  if (slope > 0.5 && h > 4) {
    const rock = [150, 138, 122];
    const t = Math.min(0.85, (slope - 0.5) * 1.7);
    rgb = rgb.map((c, k) => c + (rock[k] - c) * t);
  }
  const f = 1 + jitter;
  return [Math.min(255, rgb[0] * f), Math.min(255, rgb[1] * f), Math.min(255, rgb[2] * f)];
}

// Ring course for Mission 1 — a slalom out over the bay and home again.
export const RING_COURSE = [
  { x: 0,     y: 150, z: -620,  heading: 0 },
  { x: -420,  y: 185, z: -980,  heading: -0.7 },
  { x: -880,  y: 230, z: -1120, heading: -1.25 },
  { x: -1240, y: 265, z: -760,  heading: -2.5 },
  { x: -980,  y: 205, z: -240,  heading: 2.6 },
  { x: -430,  y: 165, z: 60,    heading: 2.0 },
  { x: 240,   y: 145, z: 330,   heading: 1.95 },
  { x: 90,    y: 135, z: -260,  heading: -0.25 },
];

export function buildProps(seed) {
  const rng = makeRng(seed);
  const trees = [], houses = [], boats = [], buoys = [], turbines = [], clouds = [];

  for (let i = 0; i < 2600 && trees.length < 720; i++) {
    const isl = ISLANDS[Math.floor(rng() * ISLANDS.length)];
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * isl.r * 0.92;
    const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
    const h = terrainHeight(x, z);
    if (h < 3.5 || h > 66) continue;
    if (Math.abs(x - RUNWAY.cx) < 90 && Math.abs(z - RUNWAY.cz) < 330) continue;
    trees.push({ x, z, y: h, s: 0.75 + rng() * 0.9, hue: rng() });
  }

  for (const v of VILLAGES) {
    const baseY = terrainHeight(v.x, v.z);
    for (let i = 0; i < 15; i++) {
      const a = rng() * Math.PI * 2, d = 18 + rng() * 105;
      const x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      houses.push({
        x, z, y: Math.max(baseY, terrainHeight(x, z)),
        w: 13 + rng() * 9, d: 11 + rng() * 8, h: 8 + rng() * 7,
        rot: Math.floor(rng() * 4) * Math.PI / 2 + (rng() - 0.5) * 0.3,
        roof: v.roof, wall: ["#fff6e5", "#ffe8c9", "#e8f4ff", "#ffd9d2"][Math.floor(rng() * 4)],
      });
    }
    v.y = baseY;
  }

  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2, d = 700 + rng() * 2100;
    const x = Math.cos(a) * d, z = -500 + Math.sin(a) * d;
    if (terrainHeight(x, z) > -2) continue;
    boats.push({ x, z, rot: rng() * Math.PI * 2, s: 0.8 + rng() * 0.9,
      hull: ["#e63946", "#2e86ab", "#f2b705", "#ffffff"][Math.floor(rng() * 4)] });
  }
  for (let i = 0; i < 14; i++) {
    buoys.push({ x: -560 + i * 86, z: 520 + Math.sin(i * 1.7) * 60, phase: rng() * 6.28 });
  }
  for (const spot of [[-1150, -1330], [-1330, -1240], [1120, -1520], [1300, -1440], [1500, 90]]) {
    turbines.push({ x: spot[0], z: spot[1], y: terrainHeight(spot[0], spot[1]), phase: rng() * 6.28 });
  }
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() - 0.5) * 5200, y: 430 + rng() * 300, z: -500 + (rng() - 0.5) * 5200,
      s: 60 + rng() * 130, puffs: 4 + Math.floor(rng() * 4), seed: rng() * 100,
    });
  }

  const lighthouse = { x: 430, z: -1080, y: Math.max(6, terrainHeight(430, -1080)) };
  return { trees, houses, boats, buoys, turbines, clouds, lighthouse };
}

export function compassName(headingRad) {
  const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const deg = ((headingRad * 180 / Math.PI) % 360 + 360) % 360;
  return names[Math.round(deg / 45) % 8];
}
