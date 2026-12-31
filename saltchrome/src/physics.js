// ===== Solid things that move: mass, spin, springs, and what happens when they meet. Written for cars.
import { clamp } from './core.js';
import { groundH, nearby } from './city.js';

export class Body {
  constructor(m, hx, hy, hz, cy) { // half sizes; cy = how far the middle of the box is above the centre of mass
    this.m = m; this.im = 1 / m; this.h = [hx, hy, hz]; this.cy = cy; this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.r = new Float64Array(9); this.F = [0, 0, 0]; this.T = [0, 0, 0];
    const k = m / 3; this.ii = [1 / (k * (hy * hy + hz * hz) * 1.05), 1 / (k * (hx * hx + hz * hz) * 1.0), 1 / (k * (hx * hx + hy * hy) * 1.35)]; this.rad = Math.hypot(hx, hy, hz) + Math.abs(cy); this.pts = null; this.mu = .45; this.e = .12; this.rot();
  }
  rot() { const [x, y, z, w] = this.q, r = this.r; r[0] = 1 - 2 * (y * y + z * z); r[1] = 2 * (x * y - z * w); r[2] = 2 * (x * z + y * w); r[3] = 2 * (x * y + z * w); r[4] = 1 - 2 * (x * x + z * z); r[5] = 2 * (y * z - x * w); r[6] = 2 * (x * z - y * w); r[7] = 2 * (y * z + x * w); r[8] = 1 - 2 * (x * x + y * y); }
  yaw(a) { this.q = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; this.rot(); }
  dir(x, y, z, o) { const r = this.r; o[0] = r[0] * x + r[1] * y + r[2] * z; o[1] = r[3] * x + r[4] * y + r[5] * z; o[2] = r[6] * x + r[7] * y + r[8] * z; return o; }
  world(x, y, z, o) { this.dir(x, y, z, o); o[0] += this.p[0]; o[1] += this.p[1]; o[2] += this.p[2]; return o; }
  local(X, Y, Z, o) { const r = this.r, x = X - this.p[0], y = Y - this.p[1], z = Z - this.p[2]; o[0] = r[0] * x + r[3] * y + r[6] * z; o[1] = r[1] * x + r[4] * y + r[7] * z; o[2] = r[2] * x + r[5] * y + r[8] * z; return o; }
  ldir(x, y, z, o) { const r = this.r; o[0] = r[0] * x + r[3] * y + r[6] * z; o[1] = r[1] * x + r[4] * y + r[7] * z; o[2] = r[2] * x + r[5] * y + r[8] * z; return o; }
  vel(rx, ry, rz, o) { const w = this.w, v = this.v; o[0] = v[0] + w[1] * rz - w[2] * ry; o[1] = v[1] + w[2] * rx - w[0] * rz; o[2] = v[2] + w[0] * ry - w[1] * rx; return o; }
  iinv(x, y, z, o) { const r = this.r, i = this.ii, a = (r[0] * x + r[3] * y + r[6] * z) * i[0], b = (r[1] * x + r[4] * y + r[7] * z) * i[1], c = (r[2] * x + r[5] * y + r[8] * z) * i[2]; o[0] = r[0] * a + r[1] * b + r[2] * c; o[1] = r[3] * a + r[4] * b + r[5] * c; o[2] = r[6] * a + r[7] * b + r[8] * c; return o; }
  force(fx, fy, fz, rx, ry, rz) { this.F[0] += fx; this.F[1] += fy; this.F[2] += fz; this.T[0] += ry * fz - rz * fy; this.T[1] += rz * fx - rx * fz; this.T[2] += rx * fy - ry * fx; }
  kick(jx, jy, jz, rx, ry, rz) { const k = this.im, v = this.v, w = this.w; v[0] += jx * k; v[1] += jy * k; v[2] += jz * k; this.iinv(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx, t1); w[0] += t1[0]; w[1] += t1[1]; w[2] += t1[2]; }
  step(dt) {
    const { v, w, F, T } = this; for (let i = 0; i < 3; i++) { v[i] += F[i] * this.im * dt; F[i] = 0; } this.iinv(T[0], T[1], T[2], t1); for (let i = 0; i < 3; i++) { w[i] += t1[i] * dt; T[i] = 0; }
    const s = Math.hypot(w[0], w[1], w[2]); if (s > 11) { const k = 11 / s; w[0] *= k; w[1] *= k; w[2] *= k; } const sp = Math.hypot(v[0], v[1], v[2]); if (sp > 110) { const k = 110 / sp; v[0] *= k; v[1] *= k; v[2] *= k; }
    for (let i = 0; i < 3; i++) this.p[i] += v[i] * dt; const q = this.q, [x, y, z, W] = q, h = dt / 2; q[0] += h * (w[0] * W + w[1] * z - w[2] * y); q[1] += h * (w[1] * W + w[2] * x - w[0] * z); q[2] += h * (w[2] * W + w[0] * y - w[1] * x); q[3] += h * (-w[0] * x - w[1] * y - w[2] * z); const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) q[i] *= l; this.rot();
    if (!isFinite(this.p[0] + this.p[1] + this.p[2] + q[0] + v[0] + w[0])) { this.v = [0, 0, 0]; this.w = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.p = this.safe ? [...this.safe] : [0, 2, 0]; this.rot(); }
  }
  matrix(e) { const r = this.r, p = this.p; e[0] = r[0]; e[1] = r[3]; e[2] = r[6]; e[3] = 0; e[4] = r[1]; e[5] = r[4]; e[6] = r[7]; e[7] = 0; e[8] = r[2]; e[9] = r[5]; e[10] = r[8]; e[11] = 0; e[12] = p[0]; e[13] = p[1]; e[14] = p[2]; e[15] = 1; }
}
const t1 = [0, 0, 0], t2 = [0, 0, 0], t3 = [0, 0, 0], A = [0, 0, 0], B = [0, 0, 0], VA = [0, 0, 0], VB = [0, 0, 0];

// One touch between two bodies (b may be the world), pushing a along n. Returns how hard it was.
export function touch(a, b, px, py, pz, nx, ny, nz, e, mu, bias = 0) {
  const rx = px - a.p[0], ry = py - a.p[1], rz = pz - a.p[2]; a.vel(rx, ry, rz, VA); let sx = 0, sy = 0, sz = 0; if (b) { sx = px - b.p[0]; sy = py - b.p[1]; sz = pz - b.p[2]; b.vel(sx, sy, sz, VB); VA[0] -= VB[0]; VA[1] -= VB[1]; VA[2] -= VB[2]; }
  const vn = VA[0] * nx + VA[1] * ny + VA[2] * nz; if (vn > bias) return 0;
  const inv = (x, y, z) => { a.iinv(ry * z - rz * y, rz * x - rx * z, rx * y - ry * x, t2); let k = a.im + (t2[1] * rz - t2[2] * ry) * x + (t2[2] * rx - t2[0] * rz) * y + (t2[0] * ry - t2[1] * rx) * z; if (b) { b.iinv(sy * z - sz * y, sz * x - sx * z, sx * y - sy * x, t3); k += b.im + (t3[1] * sz - t3[2] * sy) * x + (t3[2] * sx - t3[0] * sz) * y + (t3[0] * sy - t3[1] * sx) * z; } return k; };
  const j = (bias - (1 + (vn < -1.2 ? e : 0)) * vn) / inv(nx, ny, nz); let fx = VA[0] - vn * nx, fy = VA[1] - vn * ny, fz = VA[2] - vn * nz; const ft = Math.hypot(fx, fy, fz); let jt = 0; if (ft > 1e-4) { fx /= ft; fy /= ft; fz /= ft; jt = Math.min(mu * j, ft / inv(fx, fy, fz)); }
  const X = nx * j - fx * jt, Y = ny * j - fy * jt, Z = nz * j - fz * jt; a.kick(X, Y, Z, rx, ry, rz); if (b) b.kick(-X, -Y, -Z, sx, sy, sz); return j;
}
// Corners against the ground
export function hitGround(b, cb) {
  if (b.p[1] - b.rad > 3.5 && b.p[1] - b.rad > groundH(b.p[0], b.p[2])) return 0; let n = 0, deep = 0; const lift = b.pts; for (const q of lift) { b.world(q[0], q[1], q[2], A); const g = groundH(A[0], A[2]), d = g - A[1]; if (d <= 0) continue; n++; deep = Math.max(deep, d); const j = touch(b, null, A[0], A[1], A[2], 0, 1, 0, b.e, b.mu); if (j > 0 && cb) cb(j, A[0], g, A[2], 0, 1, 0); } if (deep > .02) b.p[1] += Math.min(deep, .5) * .35; return n;
}
// Is a point inside the box of b? Gives depth and the way out
const inside = (b, X, Y, Z, o) => { b.local(X, Y, Z, t1); const h = b.h, x = t1[0], y = t1[1] - b.cy, z = t1[2], dx = h[0] - Math.abs(x), dy = h[1] - Math.abs(y), dz = h[2] - Math.abs(z); if (dx <= 0 || dy <= 0 || dz <= 0) return 0; o.dx = dx; o.dy = dy; o.dz = dz; o.sx = Math.sign(x); o.sy = Math.sign(y); o.sz = Math.sign(z); return Math.min(dx, dy, dz); };
// Walls: buildings are upright boxes
const seen = [];
export function hitWalls(b, cb, post) {
  let c = 0; const R = b.rad; nearby(b.p[0], b.p[2], R, o => { if (b.p[1] - R > o.y + o.h) return; let best = 0;
    for (const q of b.pts) { b.world(q[0], q[1], q[2], A); if (A[1] > o.y + o.h || A[0] < o.x0 || A[0] > o.x1 || A[2] < o.z0 || A[2] > o.z1) continue; const a0 = A[0] - o.x0, a1 = o.x1 - A[0], a2 = A[2] - o.z0, a3 = o.z1 - A[2], a4 = o.h < 4 ? o.y + o.h - A[1] : 99, m = Math.min(a0, a1, a2, a3, a4); let nx = 0, ny = 0, nz = 0; if (m === a4) ny = 1; else if (m === a0) nx = -1; else if (m === a1) nx = 1; else if (m === a2) nz = -1; else nz = 1; const j = touch(b, null, A[0], A[1], A[2], nx, ny, nz, b.e, b.mu); if (j && cb) cb(j, A[0], A[1], A[2], nx, ny, nz); if (m > best) { best = m; seen[0] = nx; seen[1] = ny; seen[2] = nz; } c++; }
    if (best > 0) { const k = Math.min(best, .8) * .6; b.p[0] += seen[0] * k; b.p[1] += seen[1] * k; b.p[2] += seen[2] * k; }
    // the corner of the building poking into the side of the car
    for (const [x, z] of [[o.x0, o.z0], [o.x1, o.z0], [o.x0, o.z1], [o.x1, o.z1]]) { if (Math.hypot(x - b.p[0], z - b.p[2]) > R) continue; const y = clamp(b.p[1] + .1, o.y, o.y + o.h), d = inside(b, x, y, z, I); if (!d) continue; const sx = I.dx < I.dz; b.dir(sx ? I.sx : 0, 0, sx ? 0 : I.sz, B); const l = Math.hypot(B[0], B[2]) || 1, nx = -B[0] / l, nz = -B[2] / l, j = touch(b, null, x, y, z, nx, 0, nz, b.e, b.mu); if (j && cb) cb(j, x, y, z, nx, 0, nz); const k = Math.min(sx ? I.dx : I.dz, .8) * .5; b.p[0] += nx * k; b.p[2] += nz * k; c++; }
  }, post && (o => { // posts
    if (b.p[1] - R > o.y + o.h || b.p[1] + R < o.y) return; b.local(o.x, clamp(b.p[1], o.y, o.y + o.h), o.z, t1); const h = b.h, x = t1[0], z = t1[2], cx = clamp(x, -h[0], h[0]), cz = clamp(z, -h[2], h[2]); let dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d >= o.r) return; let nx, nz, deep; if (d > 1e-5) { nx = dx / d; nz = dz / d; deep = o.r - d; } else { const ex = h[0] - Math.abs(x), ez = h[2] - Math.abs(z); ex < ez ? (nx = Math.sign(x) || 1, nz = 0, deep = ex + o.r) : (nx = 0, nz = Math.sign(z) || 1, deep = ez + o.r); }
    b.dir(-nx, 0, -nz, B); const l = Math.hypot(B[0], B[2]) || 1; post(o, B[0] / l, B[2] / l, deep, o.x + B[0] / l * o.r, clamp(b.p[1], o.y + .1, o.y + o.h), o.z + B[2] / l * o.r); c++; }));
  return c;
}
const I = {}, AX = Array.from({ length: 15 }, () => [0, 0, 0]);
// Two boxes. Finds the thinnest overlap, then touches at the middle of it.
export function hitPair(a, b, cb) {
  const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], rr = a.rad + b.rad; if (dx * dx + dy * dy + dz * dz > rr * rr) return 0; const ra = a.r, rb = b.r; let n = 0;
  const cx = dx + rb[1] * b.cy - ra[1] * a.cy, cy = dy + rb[4] * b.cy - ra[4] * a.cy, cz = dz + rb[7] * b.cy - ra[7] * a.cy; for (let i = 0; i < 3; i++) { AX[n][0] = ra[i]; AX[n][1] = ra[3 + i]; AX[n++][2] = ra[6 + i]; } for (let i = 0; i < 3; i++) { AX[n][0] = rb[i]; AX[n][1] = rb[3 + i]; AX[n++][2] = rb[6 + i]; }
  for (let i = 0; i < 3; i++) for (let j = 3; j < 6; j++) { const p = AX[i], q = AX[j], x = p[1] * q[2] - p[2] * q[1], y = p[2] * q[0] - p[0] * q[2], z = p[0] * q[1] - p[1] * q[0], l = Math.hypot(x, y, z); if (l < .05) continue; AX[n][0] = x / l; AX[n][1] = y / l; AX[n++][2] = z / l; }
  let best = 1e9, nx = 0, ny = 0, nz = 0; for (let i = 0; i < n; i++) { const [x, y, z] = AX[i], pa = a.h[0] * Math.abs(ra[0] * x + ra[3] * y + ra[6] * z) + a.h[1] * Math.abs(ra[1] * x + ra[4] * y + ra[7] * z) + a.h[2] * Math.abs(ra[2] * x + ra[5] * y + ra[8] * z), pb = b.h[0] * Math.abs(rb[0] * x + rb[3] * y + rb[6] * z) + b.h[1] * Math.abs(rb[1] * x + rb[4] * y + rb[7] * z) + b.h[2] * Math.abs(rb[2] * x + rb[5] * y + rb[8] * z), d = cx * x + cy * y + cz * z, o = pa + pb - Math.abs(d); if (o <= 0) return 0; const w = o * (i > 5 ? 1.08 : 1) * (Math.abs(y) > .7 ? 1.3 : 1); if (w < best) { best = w; I.o = o; const s = d > 0 ? -1 : 1; nx = x * s; ny = y * s; nz = z * s; } }
  // where: average of the corners of each that are inside the other
  let X = 0, Y = 0, Z = 0, k = 0; for (const [p, q] of [[a, b], [b, a]]) for (let i = 0; i < 12; i++) { const f = i < 8 ? 1 : 0; p.world(p.h[0] * (i & 1 ? 1 : -1), p.cy + p.h[1] * (f ? (i & 2 ? 1 : -1) : -.2), p.h[2] * (f ? (i & 4 ? 1 : -1) : (i & 2 ? .5 : -.5)), A); if (inside(q, A[0], A[1], A[2], J)) { X += A[0]; Y += A[1]; Z += A[2]; k++; } }
  if (k) { X /= k; Y /= k; Z /= k; } else { const s = a.rad / (a.rad + b.rad); X = a.p[0] + dx * s; Y = a.p[1] + dy * s; Z = a.p[2] + dz * s; }
  const j = touch(a, b, X, Y, Z, nx, ny, nz, .14, .38); const s = Math.max(0, I.o - .01) * .5, m = a.im + b.im; a.p[0] += nx * s * a.im / m; a.p[1] += ny * s * a.im / m; a.p[2] += nz * s * a.im / m; b.p[0] -= nx * s * b.im / m; b.p[1] -= ny * s * b.im / m; b.p[2] -= nz * s * b.im / m; if (cb) cb(j, X, Y, Z, nx, ny, nz); return j || 1e-6;
}
const J = {};
