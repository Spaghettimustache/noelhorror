// Mesh pieces: triangles go into buffers (one per material and map square) and, if they're solid, into the physics too.
import * as THREE from '../vendor/three.module.min.js';
import { V3, UP, rng } from './util.js';
const _a = new V3(), _b = new V3(), _c = new V3();
export class Buf {
  constructor() { this.p = []; this.u = []; this.c = []; this.m = []; }
  get n() { return this.p.length; }
  tri(a, b, c, ua, ub, uc, ca = W1, cb = ca, cc = ca, n) { if (n) for (const v of n) this.m.push(v.x, v.y, v.z); else { _a.subVectors(b, a).cross(_b.subVectors(c, a)).normalize(); for (let i = 0; i < 3; i++) this.m.push(_a.x, _a.y, _a.z); } this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); this.u.push(...ua, ...ub, ...uc); this.c.push(...ca, ...cb, ...cc); }
  quad(a, b, c, d, ua, ub, uc, ud, col = W1, col2 = col, n) { this.tri(a, b, c, ua, ub, uc, col, col, col2, n && [n[0], n[1], n[2]]); this.tri(a, c, d, ua, uc, ud, col, col2, col2, n && [n[0], n[2], n[3]]); }
  geometry(round) {   // round: use the real curve of tubes and balls, not flat faces (for a `smooth` material)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (round) g.setAttribute('normal', new THREE.Float32BufferAttribute(this.m, 3)); else g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
}
export const W1 = [1, 1, 1];
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V3(s, s, s));
export function box(b, m, w, h, d, { uv = 1, col = W1, x = 0, y = 0, z = 0 } = {}) {   // uv: texture repeats a metre
  const P = (sx, sy, sz) => new V3(x + sx * w / 2, y + sy * h / 2, z + sz * d / 2).applyMatrix4(m);
  const face = (a, bb, c, dd, U, V) => b.quad(P(...a), P(...bb), P(...c), P(...dd), [0, 0], [U * uv, 0], [U * uv, V * uv], [0, V * uv], col);
  face([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], w, h); face([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], w, h);
  face([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], d, h); face([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], d, h);
  face([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], w, d); face([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], w, d);
}
export function tube(b, pts, radii, sides = 6, { uv = [1, 0.5], col = W1, col2 = col, caps = true, jag = 0, seed = 1, inside = false } = {}) {
  const r = rng(seed), rings = [], n = pts.length; let ref = null, len = 0;
  for (let i = 0; i < n; i++) {
    const t = new V3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    if (!ref) ref = Math.abs(t.y) < 0.9 ? UP.clone() : new V3(1, 0, 0);
    const x = new V3().crossVectors(ref, t).normalize(), z = new V3().crossVectors(t, x).normalize(); ref = z.clone();   // (carried along, so it doesn't twist)
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    const ring = []; for (let k = 0; k < sides; k++) { const a = k / sides * Math.PI * 2, R = radii[i] * (1 + (r() - 0.5) * jag); ring.push(pts[i].clone().addScaledVector(x, Math.cos(a) * R).addScaledVector(z, Math.sin(a) * R)); }
    rings.push({ ring, v: len * uv[1], out: ring.map(q => q.clone().sub(pts[i]).addScaledVector(t, -q.clone().sub(pts[i]).dot(t)).normalize()) });
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const A = rings[i], B = rings[i + 1], k2 = (k + 1) % sides, u0 = k / sides * uv[0], u1 = (k + 1) / sides * uv[0];
    const q = [A.ring[k], A.ring[k2], B.ring[k2], B.ring[k]], w = [[u0, A.v], [u1, A.v], [u1, B.v], [u0, B.v]], o = [A.out[k], A.out[k2], B.out[k2], B.out[k]];
    if (inside) { q.reverse(); w.reverse(); o.reverse(); for (let i = 0; i < 4; i++) o[i] = o[i].clone().negate(); }
    b.quad(...q, ...w, inside ? col2 : col, inside ? col : col2, o);
  }
  if (caps) for (const [R, flip, P] of [[rings[0], 1, pts[0]], [rings[n - 1], 0, pts[n - 1]]]) for (let k = 0; k < sides; k++) { const k2 = (k + 1) % sides, a = R.ring[k], c = R.ring[k2]; flip ? b.tri(P, c, a, [0.5, 0.5], [1, 0], [0, 0], col) : b.tri(P, a, c, [0.5, 0.5], [0, 0], [1, 0], col2); }
}
export function blob(b, m, rx, ry, rz, detail = 1, { jag = 0, seed = 3, uv = 1, col = W1 } = {}) {   // a lumpy ball
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, U = g.attributes.uv, r = new Map(), R = rng(seed);
  const k = i => { const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!r.has(key)) r.set(key, 1 + (R() - 0.5) * jag); return r.get(key); };
  const at = i => { const s = k(i); return new V3(p.getX(i) * rx * s, p.getY(i) * ry * s, p.getZ(i) * rz * s).applyMatrix4(m); };
  const nm = new THREE.Matrix3().getNormalMatrix(m), out = i => new V3(p.getX(i) / rx, p.getY(i) / ry, p.getZ(i) / rz).applyMatrix3(nm).normalize();
  for (let i = 0; i < p.count; i += 3) b.tri(at(i), at(i + 1), at(i + 2), [U.getX(i) * uv, U.getY(i) * uv], [U.getX(i + 1) * uv, U.getY(i + 1) * uv], [U.getX(i + 2) * uv, U.getY(i + 2) * uv], col, col, col, [out(i), out(i + 1), out(i + 2)]);
}
