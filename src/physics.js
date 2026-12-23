// The solid world: one bounding-volume tree over every solid triangle, and the three questions the movement asks it.
// (closest / raycast / sphereCast as in Gilla WebXR, on one tree instead of streamed cells)
import * as THREE from '../vendor/three.module.min.js';
import { MeshBVH } from '../vendor/three-mesh-bvh.js';
import { V3 } from './util.js';
export const SURF = { SNOW: 0, WOOD: 1, STONE: 2, ICE: 3, CLOUD: 4 };
const pos = [], slips = [], surfs = [];
let bvh = null, slip = null, surf = null, index = null, P = null;
export function solid(buf, from, to, slipperiness = 0, surface = SURF.WOOD) {   // the triangles buf.p[from..to) block you
  for (let i = from; i < to; i++) pos.push(buf.p[i]);
  for (let i = from; i < to; i += 9) { slips.push(slipperiness); surfs.push(surface); }
}
export const useWorld = w => { ({ bvh, slip, surf, index, P } = w); };   // (each map has its own; only one is solid at a time)
export function buildWorld() {
  const g = new THREE.BufferGeometry(); P = new THREE.Float32BufferAttribute(pos, 3); g.setAttribute('position', P);
  const ix = new Uint32Array(pos.length / 3); for (let i = 0; i < ix.length; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1));
  bvh = new MeshBVH(g, { maxLeafTris: 8 }); index = g.index.array; slip = Float32Array.from(slips); surf = Uint8Array.from(surfs);
  pos.length = slips.length = surfs.length = 0; return { bvh, slip, surf, index, P, tris: ix.length / 3 };
}
const _cp = { point: new V3(), distance: 0, faceIndex: 0 }, _best = { point: new V3(), distance: 0, slip: 0, surf: 0, face: 0 };
export function closest(p, maxDist) {
  const r = bvh.closestPointToPoint(p, _cp, 0, maxDist); if (!r || r.distance > maxDist) return null;
  const t = Math.floor(index[r.faceIndex * 3] / 3); _best.point.copy(r.point); _best.distance = r.distance; _best.face = r.faceIndex; _best.slip = slip[t]; _best.surf = surf[t]; return _best;
}
const A = new V3(), B = new V3(), C = new V3();
function faceNormal(f) { A.fromBufferAttribute(P, index[f * 3]); B.fromBufferAttribute(P, index[f * 3 + 1]); C.fromBufferAttribute(P, index[f * 3 + 2]); return C.sub(B).cross(A.sub(B)).normalize().clone(); }
const outward = (c, i) => i.distance > 1e-6 ? c.clone().sub(i.point).divideScalar(i.distance) : faceNormal(i.face);
export function sphereCast(origin, radius, dir, maxDist) {   // a swept sphere: {distance, point, normal, slip, surf} or null
  const len = dir.length(); if (len < 1e-9 || maxDist <= 0) return null;
  const d = dir.clone().divideScalar(len), c = origin.clone();
  let i = closest(c, radius + maxDist + 0.01), t = 0; if (!i) return null;
  if (i.distance < radius) { const n = outward(c, i); if (d.dot(n) >= 0) return null; return { distance: 0, point: i.point.clone(), normal: n, slip: i.slip, surf: i.surf }; }   // (inside already: only if going further in)
  for (let k = 0; k < 64; k++) {
    const step = i.distance - radius;
    if (step <= 1e-5) return { distance: t, point: i.point.clone(), normal: outward(c, i), slip: i.slip, surf: i.surf };
    if ((t += step) > maxDist) return null;
    c.copy(origin).addScaledVector(d, t); i = closest(c, radius + (maxDist - t) + 0.01); if (!i) return null;
  }
  return null;
}
const _ray = new THREE.Ray();
export function raycast(origin, dir, maxDist) {
  const len = dir.length(); if (len < 1e-9) return null;
  _ray.origin.copy(origin); _ray.direction.copy(dir).divideScalar(len);
  const h = bvh.raycastFirst(_ray, THREE.DoubleSide, 0, maxDist); if (!h || h.distance > maxDist) return null;
  const n = h.face.normal.clone(); if (n.dot(_ray.direction) > 0) n.negate();
  const t = Math.floor(index[h.faceIndex * 3] / 3); return { distance: h.distance, point: h.point.clone(), normal: n, slip: slip[t], surf: surf[t] };
}
