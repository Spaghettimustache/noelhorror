// ===== A growing mesh that pieces of the kit are stamped into. Whole blocks end up as one draw call.
import * as THREE from 'three';
export const NONE = 255;
export class Buf {
  constructor(cap = 2048) { this.n = 0; this.m = 0; this.cap = cap; this.icap = cap * 2; this.p = new Float32Array(cap * 3); this.no = new Int8Array(cap * 4); this.c = new Uint8Array(cap * 4); this.u = new Float32Array(cap * 2); this.l = new Uint8Array(cap * 4); this.i = new Uint32Array(this.icap); }
  grow() { this.cap *= 2; const g = (a, k) => { const b = new a.constructor(this.cap * k); b.set(a); return b; }; this.p = g(this.p, 3); this.no = g(this.no, 4); this.c = g(this.c, 4); this.u = g(this.u, 2); this.l = g(this.l, 4); }
  v(x, y, z, nx, ny, nz, c, q, u, v, lay, seed, metal) {
    if (this.n >= this.cap) this.grow(); const k = this.n, a = k * 3, b = k * 4;
    this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.no[b] = nx * 127; this.no[b + 1] = ny * 127; this.no[b + 2] = nz * 127;
    this.c[b] = c[0]; this.c[b + 1] = c[1]; this.c[b + 2] = c[2]; this.c[b + 3] = q * 255; this.u[k * 2] = u; this.u[k * 2 + 1] = v; this.l[b] = lay; this.l[b + 1] = seed; this.l[b + 3] = metal * 255; return this.n++;
  }
  tri(a, b, c) { if (this.m + 3 > this.icap) { this.icap *= 2; const q = new Uint32Array(this.icap); q.set(this.i); this.i = q; } this.i[this.m++] = a; this.i[this.m++] = b; this.i[this.m++] = c; }
  // Four corners, anticlockwise from the front
  quad(A, B, C, D, n, c, q = .8, lay = NONE, uv = [0, 0, 1, 1], seed = 0, metal = 0) {
    const a = this.v(A[0], A[1], A[2], n[0], n[1], n[2], c, q, uv[0], uv[1], lay, seed, metal), b = this.v(B[0], B[1], B[2], n[0], n[1], n[2], c, q, uv[2], uv[1], lay, seed, metal), d = this.v(C[0], C[1], C[2], n[0], n[1], n[2], c, q, uv[2], uv[3], lay, seed, metal), e = this.v(D[0], D[1], D[2], n[0], n[1], n[2], c, q, uv[0], uv[3], lay, seed, metal);
    this.tri(a, b, d); this.tri(a, d, e);
  }
  // A box in any frame: o = corner, t = along, n = out (both unit, flat), sizes in metres. Skips the faces listed in `skip` (b back, f front, l r, t top, d bottom)
  fbox(ox, oz, tx, tz, u0, u1, y0, y1, d0, d1, c, q = .8, metal = 0, skip = 'b') {
    const nx = -tz, nz = tx, P = (u, y, d) => [ox + tx * u + nx * d, y, oz + tz * u + nz * d];
    if (!skip.includes('f')) this.quad(P(u0, y0, d1), P(u1, y0, d1), P(u1, y1, d1), P(u0, y1, d1), [nx, 0, nz], c, q, NONE, undefined, 0, metal);
    if (!skip.includes('b')) this.quad(P(u1, y0, d0), P(u0, y0, d0), P(u0, y1, d0), P(u1, y1, d0), [-nx, 0, -nz], c, q, NONE, undefined, 0, metal);
    if (!skip.includes('l')) this.quad(P(u0, y0, d0), P(u0, y0, d1), P(u0, y1, d1), P(u0, y1, d0), [-tx, 0, -tz], c, q, NONE, undefined, 0, metal);
    if (!skip.includes('r')) this.quad(P(u1, y0, d1), P(u1, y0, d0), P(u1, y1, d0), P(u1, y1, d1), [tx, 0, tz], c, q, NONE, undefined, 0, metal);
    if (!skip.includes('t')) this.quad(P(u0, y1, d1), P(u1, y1, d1), P(u1, y1, d0), P(u0, y1, d0), [0, 1, 0], c, q, NONE, undefined, 0, metal);
    if (!skip.includes('d')) this.quad(P(u0, y0, d0), P(u1, y0, d0), P(u1, y0, d1), P(u0, y0, d1), [0, -1, 0], c, q, NONE, undefined, 0, metal);
  }
  box(x0, y0, z0, x1, y1, z1, c, q = .8, metal = 0, skip = '') { this.fbox(x0, z0, 1, 0, 0, x1 - x0, y0, y1, 0, z1 - z0, c, q, metal, skip); }
  cyl(x, y0, z, y1, r0, r1, seg, c, q = .7, metal = 0, cap = true, lay = NONE, uv) {
    let a0, b0, a, b; const sl = (r0 - r1) / Math.max(.01, y1 - y0);
    for (let i = 0; i <= seg; i++) { const t = -i / seg * Math.PI * 2, cx = Math.cos(t), cz = Math.sin(t), n = 1 / Math.hypot(1, sl); const A = this.v(x + cx * r0, y0, z + cz * r0, cx * n, sl * n, cz * n, c, q, uv ? uv[0] * i / seg : 0, 0, lay, 0, metal), B = this.v(x + cx * r1, y1, z + cz * r1, cx * n, sl * n, cz * n, c, q, uv ? uv[0] * i / seg : 0, uv ? uv[1] : 1, lay, 0, metal); if (i) { this.tri(a, A, B); this.tri(a, B, b); } else { a0 = A; b0 = B; } a = A; b = B; }
    if (cap && r1 > .001) { const k = this.v(x, y1, z, 0, 1, 0, c, q, 0, 0, NONE, 0, metal); let p; for (let i = 0; i <= seg; i++) { const t = -i / seg * Math.PI * 2, w = this.v(x + Math.cos(t) * r1, y1, z + Math.sin(t) * r1, 0, 1, 0, c, q, 0, 0, NONE, 0, metal); if (i) this.tri(k, p, w); p = w; } }
  }
  // A pipe between two points
  rod(a, b, r, seg, c, q = .6, metal = 0) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), e = new THREE.Vector3().crossVectors(d, s).normalize(), f = new THREE.Vector3().crossVectors(d, e); let p, w;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, x = e.x * Math.cos(t) + f.x * Math.sin(t), y = e.y * Math.cos(t) + f.y * Math.sin(t), z = e.z * Math.cos(t) + f.z * Math.sin(t); const A = this.v(a[0] + x * r, a[1] + y * r, a[2] + z * r, x, y, z, c, q, 0, 0, NONE, 0, metal), B = this.v(b[0] + x * r, b[1] + y * r, b[2] + z * r, x, y, z, c, q, 0, 0, NONE, 0, metal); if (i) { this.tri(p, A, B); this.tri(p, B, w); } p = A; w = B; }
  }
  geo() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.no.slice(0, n * 4), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2)); g.setAttribute('aLay', new THREE.BufferAttribute(this.l.slice(0, n * 4), 4));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.i.subarray(0, this.m)) : this.i.slice(0, this.m), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
export const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255];
// A stand-in that ignores everything: the same builder makes the far shell or the near detail, depending on which side is real
export const NUL = new Proxy({}, { get: () => () => 0 });
