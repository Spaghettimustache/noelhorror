import * as THREE from '../vendor/three.module.min.js';
export const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const UP = new V3(0, 1, 0), DOWN = new V3(0, -1, 0);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const deltaAngle = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function vnoise(x, y, seed = 0, wrap = 0) {   // value noise 0..1 (it tiles every `wrap` cells)
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, w = v => wrap ? ((v % wrap) + wrap) % wrap : v;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(w(xi), w(yi), seed), hash(w(xi + 1), w(yi), seed), u), lerp(hash(w(xi), w(yi + 1), seed), hash(w(xi + 1), w(yi + 1), seed), u), v);
}
export function fbm(x, y, seed = 0, oct = 4, wrap = 0) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, seed + i * 17, wrap); n += a; a *= 0.5; x *= 2; y *= 2; wrap *= 2; } return s / n; }
export function lookBasis(f, up) {   // a rotation that takes -Z to f, with +Y as close to `up` as it can be
  const z = f.clone().negate().normalize(), x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x.set(1, 0, 0).cross(z); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
}
