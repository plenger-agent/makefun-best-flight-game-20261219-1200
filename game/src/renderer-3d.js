// renderer-3d.js — a small honest software 3D renderer on Canvas2D.
// Painter's algorithm, flat shading, distance fog, chunky outlines.
// No engine, no network: every polygon below is projected by hand.

export function shade(rgb, factor) {
  return `rgb(${Math.min(255, rgb[0] * factor) | 0},${Math.min(255, rgb[1] * factor) | 0},${Math.min(255, rgb[2] * factor) | 0})`;
}

export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const SUN = normalize([-0.45, 0.82, -0.35]);

export function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

// Camera basis from yaw (heading), pitch, roll. Heading 0 looks north (-Z).
export function cameraBasis(yaw, pitch, roll) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const fwd = [Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp];
  let right = normalize(cross(fwd, [0, 1, 0]));
  if (Math.hypot(right[0], right[1], right[2]) < 0.01) right = [1, 0, 0];
  let up = cross(right, fwd);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = [right[0] * cr + up[0] * sr, right[1] * cr + up[1] * sr, right[2] * cr + up[2] * sr];
  const u2 = [up[0] * cr - right[0] * sr, up[1] * cr - right[1] * sr, up[2] * cr - right[2] * sr];
  return { fwd, right: r2, up: u2 };
}

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.polys = [];
    this.cam = [0, 200, 400];
    this.basis = cameraBasis(0, 0, 0);
    this.fogColor = [207, 238, 252];
    this.fogNear = 900;
    this.fogFar = 3100;
    this.focal = 700;
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    this.w = w; this.h = h;
    this.focal = h * 1.02;
  }

  setCamera(pos, yaw, pitch, roll) {
    this.cam = pos;
    this.basis = cameraBasis(yaw, pitch, roll);
  }

  // World point -> camera space [right, up, depth]. Depth > 0 is in front.
  toCam(p) {
    const dx = p[0] - this.cam[0], dy = p[1] - this.cam[1], dz = p[2] - this.cam[2];
    const b = this.basis;
    return [
      dx * b.right[0] + dy * b.right[1] + dz * b.right[2],
      dx * b.up[0] + dy * b.up[1] + dz * b.up[2],
      dx * b.fwd[0] + dy * b.fwd[1] + dz * b.fwd[2],
    ];
  }

  project(c) {
    const s = this.focal / Math.max(0.6, c[2]);
    return [this.w / 2 + c[0] * s, this.h / 2 - c[1] * s, s];
  }

  // Queue a world-space polygon. opts: {flat, alpha, outline, glow}
  poly(points, rgb, opts = {}) {
    const camPts = points.map((p) => this.toCam(p));
    let depth = 0, behind = 0;
    for (const c of camPts) { depth += c[2]; if (c[2] < 1.2) behind++; }
    depth /= camPts.length;
    if (behind === camPts.length || depth > this.fogFar + 900) return;
    // Clip crudely against the near plane by pushing shallow points out.
    const clipped = camPts.map((c) => (c[2] < 1.2 ? [c[0] * (1.2 / Math.max(0.05, c[2])), c[1] * (1.2 / Math.max(0.05, c[2])), 1.2] : c));
    let light = 1;
    if (!opts.flat && points.length >= 3) {
      const e1 = [points[1][0] - points[0][0], points[1][1] - points[0][1], points[1][2] - points[0][2]];
      const e2 = [points[2][0] - points[0][0], points[2][1] - points[0][1], points[2][2] - points[0][2]];
      const n = normalize(cross(e1, e2));
      light = 0.62 + 0.52 * Math.abs(n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
    }
    const fogT = Math.min(1, Math.max(0, (depth - this.fogNear) / (this.fogFar - this.fogNear)));
    const lit = [rgb[0] * light, rgb[1] * light, rgb[2] * light];
    const finalRgb = opts.noFog ? lit : mixRgb(lit, this.fogColor, fogT * fogT * 0.92);
    this.polys.push({
      pts: clipped.map((c) => this.project(c)),
      depth: opts.sortDepth ?? depth,
      fill: shade(finalRgb, 1),
      alpha: opts.alpha ?? 1,
      outline: opts.outline || null,
      glow: !!opts.glow,
    });
  }

  // A camera-facing disc (clouds, sun, prop blur, smoke).
  billboard(center, radius, rgb, alpha = 1) {
    const c = this.toCam(center);
    if (c[2] < 2 || c[2] > this.fogFar + 1200) return;
    const [sx, sy, s] = this.project(c);
    if (radius * s > 340) return; // a disc that fills the screen is a bug, not a cloud
    const fogT = Math.min(1, Math.max(0, (c[2] - this.fogNear) / (this.fogFar - this.fogNear)));
    this.polys.push({
      disc: [sx, sy, Math.max(1, radius * s)],
      depth: c[2],
      fill: shade(mixRgb(rgb, this.fogColor, fogT * 0.85), 1),
      alpha,
    });
  }

  // A thick world-space line drawn as a screen-space stroke after sorting.
  beam(a, b, widthWorld, rgb, alpha = 1) {
    const ca = this.toCam(a), cb = this.toCam(b);
    if (ca[2] < 1.2 && cb[2] < 1.2) return;
    const pa = this.project([ca[0], ca[1], Math.max(1.2, ca[2])]);
    const pb = this.project([cb[0], cb[1], Math.max(1.2, cb[2])]);
    const depth = (Math.max(1.2, ca[2]) + Math.max(1.2, cb[2])) / 2;
    this.polys.push({
      beam: [pa[0], pa[1], pb[0], pb[1], Math.max(1, widthWorld * pa[2])],
      depth, fill: shade(rgb, 1), alpha,
    });
  }

  flush() {
    const ctx = this.ctx;
    this.polys.sort((a, b) => b.depth - a.depth);
    for (const p of this.polys) {
      ctx.globalAlpha = p.alpha;
      if (p.disc) {
        ctx.fillStyle = p.fill;
        ctx.beginPath();
        ctx.arc(p.disc[0], p.disc[1], p.disc[2], 0, Math.PI * 2);
        ctx.fill();
      } else if (p.beam) {
        ctx.strokeStyle = p.fill;
        ctx.lineWidth = p.beam[4];
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.beam[0], p.beam[1]);
        ctx.lineTo(p.beam[2], p.beam[3]);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.fill;
        ctx.beginPath();
        ctx.moveTo(p.pts[0][0], p.pts[0][1]);
        for (let i = 1; i < p.pts.length; i++) ctx.lineTo(p.pts[i][0], p.pts[i][1]);
        ctx.closePath();
        ctx.fill();
        if (p.outline) {
          ctx.strokeStyle = p.outline;
          ctx.lineWidth = p.glow ? 5 : 2;
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
    this.polys.length = 0;
  }

  paintSky(topRgb, horizonRgb, sunScreen) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, this.h);
    grad.addColorStop(0, shade(topRgb, 1));
    grad.addColorStop(0.55, shade(mixRgb(topRgb, horizonRgb, 0.65), 1));
    grad.addColorStop(1, shade(horizonRgb, 1));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);
    if (sunScreen) {
      const [sx, sy] = sunScreen;
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
      glow.addColorStop(0, "rgba(255,244,190,0.95)");
      glow.addColorStop(0.25, "rgba(255,224,130,0.55)");
      glow.addColorStop(1, "rgba(255,224,130,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 200, sy - 200, 400, 400);
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2); ctx.fill();
    }
  }

  sunScreenPos() {
    const far = [this.cam[0] - SUN[0] * 4000, this.cam[1] + SUN[1] * 4000, this.cam[2] - SUN[2] * 4000];
    const c = this.toCam(far);
    if (c[2] < 10) return null;
    const [sx, sy] = this.project(c);
    if (sx < -260 || sx > this.w + 260 || sy < -260 || sy > this.h + 260) return null;
    return [sx, sy];
  }
}

// Rotate a local point by heading/pitch/roll and translate to world.
export function placePoint(local, origin, heading, pitch, roll) {
  let [x, y, z] = local; // local: x right, y up, z back (nose is -z)
  const cr = Math.cos(roll), sr = Math.sin(roll);
  [x, y] = [x * cr - y * sr, x * sr + y * cr];
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  [y, z] = [y * cp - z * sp, y * sp + z * cp];
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const wx = x * ch - z * sh;
  const wz = x * sh + z * ch;
  return [origin[0] + wx, origin[1] + y, origin[2] + wz];
}

export function boxPolys(r, origin, heading, w, h, d, rgb, opts = {}) {
  const hw = w / 2, hd = d / 2;
  const corner = (x, y, z) => placePoint([x, y, z], origin, heading, opts.pitch || 0, opts.roll || 0);
  const c = [
    corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, 0, hd), corner(-hw, 0, hd),
    corner(-hw, h, -hd), corner(hw, h, -hd), corner(hw, h, hd), corner(-hw, h, hd),
  ];
  const faces = [
    [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
  ];
  for (const f of faces) r.poly(f.map((i) => c[i]), rgb, opts);
}
