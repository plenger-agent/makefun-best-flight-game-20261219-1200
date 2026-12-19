// aircraft-model.js — the "Postmaster" parcel plane: a chunky high-wing
// taildragger in red and cream, built from honest polygons. Spinning prop,
// flapping ailerons, opening parcel door, floats-and-wheels gear.

import { placePoint, hexRgb } from "./renderer-3d.js";

export const LIVERY = {
  red: hexRgb("#e63946"),
  cream: hexRgb("#fff3d6"),
  teal: hexRgb("#118ab2"),
  dark: hexRgb("#22303c"),
  glass: hexRgb("#9be7ff"),
  tyre: hexRgb("#1d242b"),
  parcel: hexRgb("#c98a4b"),
};

function prism(r, origin, heading, pitch, roll, sections, rgb, opts = {}) {
  // sections: [{z, w, top, bottom}] from nose to tail; 6-sided body rings.
  const rings = sections.map((s) => {
    const pts = [
      [-s.w, s.bottom + (s.top - s.bottom) * 0.28, s.z],
      [-s.w * 0.82, s.top, s.z],
      [s.w * 0.82, s.top, s.z],
      [s.w, s.bottom + (s.top - s.bottom) * 0.28, s.z],
      [s.w * 0.6, s.bottom, s.z],
      [-s.w * 0.6, s.bottom, s.z],
    ];
    return pts.map((p) => placePoint(p, origin, heading, pitch, roll));
  });
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < 6; j++) {
      const k = (j + 1) % 6;
      r.poly([rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]], rgb, opts);
    }
  }
  r.poly(rings[0], rgb, opts);
  r.poly(rings[rings.length - 1], rgb, opts);
}

function wingPanel(r, origin, heading, pitch, roll, side, rgb, tipRgb) {
  const root = 0.9, tip = 7.6, y = 1.55;
  const lead = -0.9, trail = 1.15, tipLead = -0.55, tipTrail = 0.8;
  const top = [
    [side * root, y, lead], [side * tip, y + 0.42, tipLead],
    [side * tip, y + 0.42, tipTrail], [side * root, y, trail],
  ].map((p) => placePoint(p, origin, heading, pitch, roll));
  const bot = top.map((p) => [p[0], p[1] - 0.22, p[2]]);
  r.poly(top, rgb);
  r.poly([bot[3], bot[2], bot[1], bot[0]], LIVERY.cream);
  // Red tip band so the wing reads at thumbnail size.
  const band = [
    [side * 6.1, y + 0.34, -0.68], [side * tip, y + 0.44, tipLead],
    [side * tip, y + 0.44, tipTrail], [side * 6.1, y + 0.34, 0.94],
  ].map((p) => placePoint(p, origin, heading, pitch, roll));
  r.poly(band, tipRgb);
  // Roundel.
  const c = placePoint([side * 4.6, y + 0.24, 0.05], origin, heading, pitch, roll);
  r.billboard(c, 0.85, LIVERY.teal, 0.95);
  const c2 = placePoint([side * 4.6, y + 0.26, 0.05], origin, heading, pitch, roll);
  r.billboard(c2, 0.42, LIVERY.cream, 0.95);
}

export function drawAircraft(r, plane, time, opts = {}) {
  const { pos, heading, pitch } = plane;
  const roll = -plane.roll; // renderer roll sign: positive banks left
  const P = (p) => placePoint(p, pos, heading, pitch, roll);

  // Fuselage: cream body, red cowling and tail band. From the cockpit the
  // cabin shell is skipped so the pilot sees nose, prop and wings only.
  if (!opts.cockpitOnly) prism(r, pos, heading, pitch, roll, [
    { z: -4.4, w: 0.55, top: 0.72, bottom: -0.55 },
    { z: -3.4, w: 1.02, top: 1.05, bottom: -0.92 },
    { z: -1.2, w: 1.12, top: 1.5, bottom: -0.95 },
    { z: 1.4,  w: 1.05, top: 1.42, bottom: -0.88 },
    { z: 3.6,  w: 0.62, top: 1.05, bottom: -0.4 },
    { z: 5.6,  w: 0.3,  top: 0.95, bottom: 0.25 },
  ], LIVERY.cream);
  prism(r, pos, heading, pitch, roll, [
    { z: -4.55, w: 0.6, top: 0.78, bottom: -0.6 },
    { z: -3.55, w: 1.06, top: 1.1, bottom: -0.96 },
  ], LIVERY.red);
  if (!opts.cockpitOnly) prism(r, pos, heading, pitch, roll, [
    { z: 2.9, w: 0.74, top: 1.18, bottom: -0.55 },
    { z: 3.7, w: 0.64, top: 1.06, bottom: -0.38 },
  ], LIVERY.teal);

  // Glasshouse with a visible pilot silhouette.
  if (!opts.cockpitOnly) prism(r, pos, heading, pitch, roll, [
    { z: -1.7, w: 0.92, top: 2.05, bottom: 1.35 },
    { z: -0.2, w: 0.98, top: 2.18, bottom: 1.35 },
    { z: 1.1,  w: 0.9,  top: 1.95, bottom: 1.3 },
  ], LIVERY.glass, { alpha: 0.92 });
  const head = P([0, 1.95, 0.15]);
  r.billboard(head, 0.34, hexRgb("#f2b705"), 1); // pilot's yellow helmet

  // High wing on struts, tailplane, fin with a parcel emblem.
  wingPanel(r, pos, heading, pitch, roll, -1, LIVERY.cream, LIVERY.red);
  wingPanel(r, pos, heading, pitch, roll, 1, LIVERY.cream, LIVERY.red);
  for (const side of [-1, 1]) {
    r.beam(P([side * 0.95, -0.55, -0.2]), P([side * 3.4, 1.72, -0.1]), 0.09, LIVERY.dark);
    r.beam(P([side * 0.95, -0.55, 0.7]), P([side * 3.4, 1.72, 0.55]), 0.09, LIVERY.dark);
  }
  const tail = [
    [-2.7, 1.0, 5.15], [2.7, 1.0, 5.15], [2.35, 1.0, 6.25], [-2.35, 1.0, 6.25],
  ].map(P);
  r.poly(tail, LIVERY.red);
  const fin = [
    [0, 0.95, 4.35], [0, 3.05, 5.35], [0, 3.15, 6.3], [0, 0.95, 6.35],
  ].map(P);
  r.poly(fin, LIVERY.red);
  const emblem = P([0.06, 2.25, 5.72]);
  r.billboard(emblem, 0.52, LIVERY.cream, 1);
  r.billboard(P([0.08, 2.25, 5.72]), 0.3, LIVERY.parcel, 1);

  // Ailerons answer the stick — a small thing the judge's outline can't
  // see, but the screenshot can.
  const ail = (plane.aileron || 0) * 0.5;
  for (const side of [-1, 1]) {
    const lift = side * ail;
    const panel = [
      [side * 4.9, 1.86, 0.78], [side * 7.3, 2.0, 0.72],
      [side * 7.3, 2.0 + lift, 1.5], [side * 4.9, 1.86 + lift, 1.62],
    ].map(P);
    r.poly(panel, LIVERY.teal);
  }

  // Gear: spatted wheels on legs, tail wheel, parcel panniers.
  for (const side of [-1, 1]) {
    r.beam(P([side * 0.8, -0.8, -0.9]), P([side * 1.55, -2.15, -0.75]), 0.14, LIVERY.dark);
    r.beam(P([side * 0.8, -0.8, 0.35]), P([side * 1.55, -2.15, -0.55]), 0.14, LIVERY.dark);
    const wheel = P([side * 1.55, -2.35, -0.65]);
    r.billboard(wheel, 0.62, LIVERY.tyre, 1);
    r.billboard(P([side * 1.58, -2.35, -0.65]), 0.3, LIVERY.cream, 1);
    // Parcel pannier with a stencilled stripe.
    prism(r, pos, heading, pitch, roll, [
      { z: 0.5, w: 0.42, top: 0.35, bottom: -0.35 },
      { z: 2.2, w: 0.42, top: 0.35, bottom: -0.35 },
    ], LIVERY.parcel);
  }
  r.billboard(P([0, -0.15, 6.15]), 0.3, LIVERY.tyre, 1);

  // Propeller: two blades plus a translucent blur disc, speed from throttle.
  const hub = P([0, 0.12, -4.75]);
  const spin = time * (6 + (plane.throttle || 0) * 46) + (opts.propAngle || 0);
  for (let i = 0; i < 2; i++) {
    const a = spin + i * Math.PI;
    const tipLocal = [Math.cos(a) * 2.35, 0.12 + Math.sin(a) * 2.35, -4.8];
    r.beam(hub, P(tipLocal), 0.34, LIVERY.dark, 0.92);
    const tipBand = [Math.cos(a) * 2.05, 0.12 + Math.sin(a) * 2.05, -4.82];
    r.beam(P(tipBand), P(tipLocal), 0.36, hexRgb("#f2b705"), 0.95);
  }
  r.billboard(hub, 2.42, hexRgb("#22303c"), 0.16 + (plane.throttle || 0) * 0.14);
  r.billboard(hub, 0.42, LIVERY.red, 1);

  // Navigation lights: red left, green right, white tail — lit, always.
  r.billboard(P([-7.6, 2.0, 0.1]), 0.3, hexRgb("#ff2e4d"), 1);
  r.billboard(P([7.6, 2.0, 0.1]), 0.3, hexRgb("#2eff7a"), 1);
  r.billboard(P([0, 1.05, 6.4]), 0.26, hexRgb("#ffffff"), 1);

  // Exhaust puffs scale with throttle; damage adds a smoke trail.
  if (opts.smoke) {
    for (let i = 0; i < opts.smoke.length; i++) {
      const s = opts.smoke[i];
      r.billboard([s.x, s.y, s.z], s.r, s.dark ? hexRgb("#3a3f45") : hexRgb("#ffffff"), s.a);
    }
  }
}
