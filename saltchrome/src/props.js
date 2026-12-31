// ===== Street furniture: modelled once, drawn hundreds of times. Only what's near you is sent to the graphics card.
import * as THREE from 'three';
import { U, Q, rng, TAU, hash, emit } from './core.js';
import { Buf, hex } from './buf.js';
import { KC, sign } from './kit.js';
import { props, addPost, signals, DIR, LANE, R } from './city.js';
import { patch } from './materials.js';

const c = { iron: hex(0x2c3b36), blk: hex(0x1b1d20), red: hex(0xc23a24), yel: hex(0xe5a92e), blu: hex(0x25508c), wood: hex(0x8a5a34), bark: hex(0x6b5442), pbark: hex(0x9a8468), alu: hex(0xbfc3c6), grn: hex(0x3f6b3c), conc: hex(0xb9b3a7), wht: hex(0xf2eee4), teal: hex(0x2f8f8a), org: hex(0xd9672b) };
const MAKE = {
  lamp(B) { B.cyl(0, 0, 0, .5, .2, .14, 10, c.iron, .5, .5); B.cyl(0, .5, 0, 7.4, .085, .06, 8, c.iron, .5, .5, false); let p = [0, 7.3, 0]; for (let i = 1; i <= 5; i++) { const t = i / 5, q = [0, 7.3 + .75 * Math.sin(t * 1.5), 2.1 * t]; B.rod(p, q, .05, 6, c.iron, .5, .5); p = q; } B.box(-.16, 7.92, 1.8, .16, 8.06, 2.65, c.iron, .5, .5); B.box(-.12, 7.88, 1.9, .12, 7.93, 2.58, hex(0xfff0cc), .3); B.box(-.03, 4.6, .06, .03, 5.9, .75, c.red, .8); },
  tree(B) { const R = rng(4); let p = [0, 0, 0], r = .17; for (let i = 0; i < 4; i++) { const q = [p[0] + R.r(-.12, .12), p[1] + .95, p[2] + R.r(-.12, .12)]; B.rod(p, q, r, 7, c.bark, .95); p = q; r *= .84; } for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, q = [p[0] + Math.cos(a) * 1.25, p[1] + 1 + R() * .9, p[2] + Math.sin(a) * 1.25]; B.rod(p, q, .05, 4, c.bark, .95); } B.box(-.62, 0, -.62, .62, .03, .62, hex(0x3b3029), .98, 0, 'd'); },
  palm(B) { let p = [0, 0, 0]; for (let i = 1; i <= 9; i++) { const t = i / 9, q = [Math.sin(t * 1.3) * .75, t * 8.2, 0]; B.rod(p, q, .19 - t * .07, 8, c.pbark, .95); if (i < 9) B.cyl(q[0], q[1] - .08, q[2], q[1] + .04, .21 - t * .07, .19 - t * .07, 8, hex(0x86705a), .95, 0, false); p = q; } B.cyl(p[0], p[1] - .35, p[2], p[1] + .25, .16, .24, 8, hex(0x7a6a42), .9); },
  hydrant(B) { B.cyl(0, 0, 0, .1, .19, .19, 10, c.red, .45); B.cyl(0, .1, 0, .58, .13, .12, 10, c.red, .45); B.cyl(0, .58, 0, .74, .15, .05, 10, c.wht, .45); B.rod([-.24, .42, 0], [.24, .42, 0], .065, 8, c.red, .45); B.rod([0, .4, .1], [0, .4, .24], .08, 8, c.wht, .45); },
  bin(B) { B.cyl(0, .05, 0, .95, .27, .31, 12, c.iron, .6, .3); B.cyl(0, .95, 0, 1.05, .33, .3, 12, c.blk, .5, .3); B.cyl(0, 1.02, 0, 1.06, .16, .16, 10, hex(0x0a0a0a), .9); },
  bench(B) { for (const x of [-.75, .75]) { B.box(x - .04, 0, -.25, x + .04, .44, .22, c.iron, .5, .5); B.box(x - .03, .44, -.28, x + .03, .92, -.2, c.iron, .5, .5); } for (let i = 0; i < 4; i++) B.box(-.95, .44, -.22 + i * .12, .95, .48, -.13 + i * .12, c.wood, .7); for (let i = 0; i < 3; i++) B.box(-.95, .56 + i * .13, -.27, .95, .66 + i * .13, -.23, c.wood, .7); },
  mail(B) { for (const [x, z] of [[-.2, -.18], [.2, -.18], [.2, .18], [-.2, .18]]) B.box(x - .03, 0, z - .03, x + .03, .2, z + .03, c.blk); B.box(-.27, .18, -.25, .27, 1.0, .25, c.teal, .4, .1); B.cyl(0, 1.0, 0, 1.18, .3, .16, 12, c.teal, .4, .1); B.box(-.18, .84, .25, .18, .9, .27, c.blk); },
  news(B) { for (const [x, k] of [[-.32, c.org], [.32, c.blu]]) { B.box(x - .25, .22, -.22, x + .25, 1.05, .22, k, .45); B.box(x - .19, .55, .21, x + .19, .95, .235, hex(0x9fb0b4), .1, .6); B.box(x - .06, 0, -.06, x + .06, .22, .06, c.blk); } },
  shelter(B) { for (const x of [-1.9, 1.9]) for (const z of [-.6, .6]) B.box(x - .05, 0, z - .05, x + .05, 2.4, z + .05, c.alu, .3, .8); B.box(-2.1, 2.4, -.85, 2.1, 2.52, 1.0, c.iron, .4, .4); B.box(-1.85, .3, -.62, 1.85, 2.1, -.59, hex(0x9fb8bb), .06, .8); B.box(-1.4, .42, -.45, 1.4, .48, -.05, c.wood); sign(B, { ox: 1.96, oz: .55, tx: 0, tz: -1, nx: 1, nz: 0, l: 1.1 }, 0, 1.1, .5, 2.0, .02, rng(2), 0); },
  planter(B) { B.cyl(0, 0, 0, .55, .42, .55, 12, c.conc, .9); const R = rng(8); for (let i = 0; i < 9; i++) { const a = R() * TAU, r = R() * .35; B.cyl(Math.cos(a) * r, .5, Math.sin(a) * r, .85 + R() * .3, .18, .04, 5, R.b(.4) ? hex(0xd8577a) : c.grn, .95); } },
  cafe(B) { B.cyl(0, 0, 0, .03, .25, .25, 10, c.blk); B.cyl(0, 0, 0, .74, .035, .035, 6, c.blk, .4, .6, false); B.cyl(0, .72, 0, .76, .38, .38, 14, c.wht, .3); for (const s of [-1, 1]) { B.box(-.2, .42, s * .62 - .2, .2, .46, s * .62 + .2, c.wood); B.box(-.2, .46, s * .82 - .02, .2, .9, s * .82 + .02, c.wood); for (const [x, z] of [[-.17, -.17], [.17, -.17], [.17, .17], [-.17, .17]]) B.box(x - .015, 0, s * .62 + z - .015, x + .015, .42, s * .62 + z + .015, c.blk); } },
  parasol(B) { B.cyl(0, 0, 0, 2.3, .03, .03, 6, c.wht, .5, 0, false); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU, k = i % 2 ? c.wht : c.org, n = [Math.cos((a + b) / 2) * .4, .9, Math.sin((a + b) / 2) * .4], A = B.v(0, 2.45, 0, ...n, k, .9, 0, 0, 255, 0, 0), D = B.v(Math.cos(a) * 1.35, 2, Math.sin(a) * 1.35, ...n, k, .9, 0, 0, 255, 0, 0), E = B.v(Math.cos(b) * 1.35, 2, Math.sin(b) * 1.35, ...n, k, .9, 0, 0, 255, 0, 0); B.tri(A, E, D); B.tri(A, D, E); } B.box(.5, 0, -.9, 1.15, .25, .9, c.teal, .8); },
  tower(B) { for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]) B.rod([x * 1.25, -1, z * 1.25], [x, 2, z], .09, 6, c.wht); B.box(-1.8, 2, -1.6, 1.8, 2.14, 1.6, c.wood); B.box(-1.2, 2.14, -1.2, 1, 4.1, 1.2, c.org, .8); B.box(-1.1, 2.9, 1.18, .9, 3.7, 1.23, hex(0x9fb8bb), .06, .8); B.box(-1.6, 4.1, -1.6, 1.5, 4.28, 1.6, c.wht); for (let i = 0; i < 8; i++) B.box(-1.9 - i * .3, 1.8 - i * .32, -.5, -1.6 - i * .3, 1.86 - i * .32, .5, c.wood); },
  fountain(B) { B.cyl(0, 0, 0, .55, 5.2, 5.2, 28, c.conc, .85, 0, false); B.cyl(0, .55, 0, .56, 5.2, 4.7, 28, c.conc, .8, 0, false); B.cyl(0, 0, 0, .4, 4.7, 4.7, 28, hex(0x274a4d), .04, .5); B.cyl(0, .3, 0, 1.6, .5, .3, 12, c.conc, .85); B.cyl(0, 1.6, 0, 1.85, .4, 1.8, 18, c.conc, .85); B.cyl(0, 1.85, 0, 2.6, .24, .16, 10, c.conc, .85); B.cyl(0, 2.6, 0, 2.75, .2, .9, 14, c.conc, .85); },
  dumpster(B) { B.box(-1, .2, -.6, 1, 1.3, .6, c.grn, .6, .2); B.box(-1.03, 1.3, -.63, 1.03, 1.38, .63, c.blk, .7); for (const x of [-.8, .8]) for (const z of [-.45, .45]) B.cyl(x, 0, z, .2, .08, .08, 6, c.blk); },
  crates(B) { const R = rng(6); for (const [x, y, z, s] of [[-.5, 0, 0, .8], [.45, 0, .1, .7], [-.1, .8, .05, .6]]) B.box(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, R.b(.5) ? hex(0xb08a5a) : c.wood, .95); },
  pump(B) { B.box(-.42, .15, -.28, .42, 1.75, .28, c.wht, .35); B.box(-.44, 1.35, -.3, .44, 1.75, .3, c.org, .35); B.box(-.3, .95, -.29, .3, 1.25, .29, c.blk, .15); B.rod([.46, .9, 0], [.5, .3, .1], .025, 5, c.blk); },
  signal(B) { B.cyl(0, 0, 0, .4, .19, .14, 10, c.blk, .5, .5); B.cyl(0, .4, 0, 6.2, .1, .08, 8, c.blk, .5, .5, false); const L = 7.6; B.rod([0, 5.9, 0], [L, 6.15, 0], .065, 6, c.blk, .5, .5); for (const x of HEADS) { B.box(x - .2, 5.35, -.02, x + .2, 6.55, .22, c.blk, .6); for (let i = 0; i < 3; i++) { B.cyl(x, 5.4, .22, 5.41, .01, .01, 3, c.blk); B.box(x - .16, 5.35 + i * .38 + .33, .2, x + .16, 5.35 + i * .38 + .36, .42, c.blk, .6); } } B.box(-.17, 2.4, .1, .17, 3.0, .3, c.blk, .6); B.box(.7, 5.62, -.02, 2.5, 5.98, .03, c.teal, .5); },
};
const HEADS = [R + 1 - LANE[1], R + 1 - LANE[0]].map(v => v);
// radius, height, how hard you have to hit it to break it (0 = never breaks), mass
export const SPEC = { lamp: [.13, 7, 2.2, 160], tree: [.2, 4, 0], palm: [.21, 8, 0], hydrant: [.2, .7, 1.8, 90], bin: [.3, 1, .4, 25], bench: [.6, .9, .8, 60], mail: [.32, 1.1, 1.2, 80], news: [.5, 1, .6, 45], shelter: [1.6, 2.5, 3, 260], planter: [.5, 1, 2, 180], cafe: [.55, .9, .2, 18], parasol: [.2, 2.4, .2, 12], tower: [1.6, 4, 0], fountain: [5.2, .6, 0], dumpster: [1, 1.3, 2.5, 320], crates: [.8, 1.3, .3, 25], pump: [.45, 1.75, 1.5, 120], signal: [.17, 6, 3, 260] };
const FAR = { lamp: 1, tree: 1, palm: 1, signal: 1.1, fountain: 1.5, tower: 1.6, shelter: .9, parasol: 1, pump: .8 };

// ===== Leaves: see-through cards that glow when the sun is behind them
function leafGeo(kind, low) {
  const p = [], n = [], u = [], ix = [], rr = rng(12), V = new THREE.Vector3(), quad = (pts, uv, nm) => { const k = p.length / 3; pts.forEach((q, i) => { p.push(...q); u.push(...uv[i]); n.push(...nm[i]); }); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  if (kind === 'tree') { const N = low ? 22 : 74, S = low ? 1.5 : .95; for (let i = 0; i < N; i++) { const a = rr() * TAU, h = rr() * 2 - 1, q = Math.pow(rr(), .4), r = Math.sqrt(1 - h * h), cx = Math.cos(a) * r * q * 2.05, cy = 5.35 + h * q * 1.6, cz = Math.sin(a) * r * q * 2.05, yaw = rr() * TAU, t = (rr() - .5) * 1.7, e = [Math.cos(yaw) * S, 0, Math.sin(yaw) * S], f = [-Math.sin(yaw) * Math.sin(t) * S, Math.cos(t) * S, Math.cos(yaw) * Math.sin(t) * S], pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, v]) => [cx + e[0] * s + f[0] * v, cy + e[1] * s + f[1] * v, cz + e[2] * s + f[2] * v]); quad(pts, [[0, 0], [.5, 0], [.5, .5], [0, .5]], pts.map(q => V.set(q[0], (q[1] - 4.7) * 1.2, q[2]).normalize().toArray())); } }
  else { const N = low ? 9 : 15, SG = low ? 2 : 4, top = [Math.sin(1.3) * .75, 8.3, 0]; for (let i = 0; i < N; i++) { const a = i / N * TAU + rr() * .3, up = rr.r(.25, .95), len = rr.r(2.5, 3.2), dx = Math.cos(a), dz = Math.sin(a), at = t => [top[0] + dx * len * t * (1 - .1 * t), top[1] + up * len * t * .8 - 2.35 * t * t * (1.25 - up * .5), top[2] + dz * len * t * (1 - .1 * t)]; for (let s = 0; s < SG; s++) { const A = at(s / SG), B = at((s + 1) / SG), w = .72, x = [-dz * w, 0, dx * w], u0 = .5 + .5 * s / SG, u1 = .5 + .5 * (s + 1) / SG, nn = [dx * .35, .9, dz * .35]; for (const sg of [-1, 1]) { const dr = .28; quad([[A[0], A[1], A[2]], [B[0], B[1], B[2]], [B[0] + x[0] * sg, B[1] - dr, B[2] + x[2] * sg], [A[0] + x[0] * sg, A[1] - dr, A[2] + x[2] * sg]], [[u0, .25], [u1, .25], [u1, .25 + sg * .24], [u0, .25 + sg * .24]], [nn, nn, nn, nn]); } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
export function leafMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide, roughness: .75, metalness: 0 });
  return patch(m, {
    vMain: `#ifdef USE_INSTANCING
      { float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].z * .23; float k = max(0., position.y - 3.) * .014; transformed.x += (sin(uTime * 1.3 + ph) + .5 * sin(uTime * 3.1 + ph + position.x)) * k; transformed.z += (cos(uTime * 1.1 + ph) + .5 * sin(uTime * 2.7 + ph + position.z)) * k; transformed.y += sin(uTime * 4.3 + position.x * 3. + position.z * 2. + ph) * k * .4; }
    #endif`,
    fMap: `float hv = fract(sin(dot(floor(vWP.xz * .09), vec2(12.98, 78.2))) * 437.5); diffuseColor.rgb *= diffuseColor.rgb * mix(vec3(.52,.62,.50), vec3(1.05,.62,.30), hv * hv) * .95;`,
    fNormal: 'normal = normalize((viewMatrix * vec4(normalize(vWN), 0.)).xyz);',
    fEnd: 'float back = pow(max(dot(normalize(vWP - cameraPosition), uSun), 0.), 3.); outgoingLight += diffuseColor.rgb * vec3(1.,.66,.25) * sunVis * (.16 + .95 * back);',
  });
}

const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S3 = new THREE.Vector3();
export const sets = {}; let lens, lensGeo; const lensCol = [new THREE.Color(14, .9, .25), new THREE.Color(13, 6.5, .4), new THREE.Color(.5, 11, 3.2)];
export function makeProps(scene, mat, leafTex) {
  const lm = leafMaterial(leafTex);
  for (const k in props) {
    const L = props[k], B = new Buf(512); (MAKE[k] || MAKE.bin)(B); const geo = B.geo(), all = new Float32Array(L.length * 16); L.forEach(([x, y, z, a, s], i) => { M4.compose(P.set(x, y, z), QT.setFromAxisAngle(UPV, a), S3.setScalar(s)); M4.toArray(all, i * 16); });
    const far = FAR[k] || .55, cap = Math.min(L.length, { tree: 420, palm: 420, lamp: 200, signal: 130 }[k] || 160), mesh = new THREE.InstancedMesh(geo, mat, cap); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = k !== 'fountain'; mesh.receiveShadow = true; scene.add(mesh); if (k === 'tree' || k === 'palm') mesh.layers.enable(1);
    const set = sets[k] = { k, L, all, mesh, geo, cap, far, gone: new Uint8Array(L.length) };
    if (k === 'tree' || k === 'palm') { set.hi = new THREE.InstancedMesh(leafGeo(k, false), lm, 160); set.lo = new THREE.InstancedMesh(leafGeo(k, true), lm, cap); for (const m of [set.hi, set.lo]) { m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.layers.enable(1); scene.add(m); } set.hi.castShadow = true; }
    const sp = SPEC[k]; if (sp) L.forEach(([x, , z, a, s], i) => addPost(x, z, sp[0] * s, sp[1] * s, { k, i, brk: sp[2], m: sp[3], a }));
  }
  lensGeo = new THREE.CircleGeometry(.125, 12); lens = new THREE.InstancedMesh(lensGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 320); lens.frustumCulled = false; lens.count = 0; lens.setColorAt(0, lensCol[0]); lens.layers.enable(1); scene.add(lens);
}
let last = [1e9, 1e9], dirty = true; export const touch = () => { dirty = true; };
export function updateProps(x, z, phase) {
  if (dirty || Math.hypot(x - last[0], z - last[1]) > 7) {
    last = [x, z]; dirty = false;
    for (const k in sets) {
      const s = sets[k], base = (k === 'tree' || k === 'palm') ? Q.tree : Q.detail * .95, rad = base * s.far * 1.0, r2 = rad * rad, h2 = (Q.tree * .36) ** 2, a = s.mesh.instanceMatrix.array; let n = 0, h = 0, l = 0;
      for (let i = 0; i < s.L.length && n < s.cap; i++) { if (s.gone[i]) continue; const q = s.L[i], dx = q[0] - x, dz = q[2] - z, d = dx * dx + dz * dz; if (d > r2) continue; const m = s.all.subarray(i * 16, i * 16 + 16); a.set(m, n++ * 16); if (s.hi) { if (d < h2 && h < 160) s.hi.instanceMatrix.array.set(m, h++ * 16); else s.lo.instanceMatrix.array.set(m, l++ * 16); } }
      s.mesh.count = n; s.mesh.instanceMatrix.needsUpdate = true; s.mesh.visible = n > 0; if (s.hi) { s.hi.count = h; s.lo.count = l; s.hi.instanceMatrix.needsUpdate = s.lo.instanceMatrix.needsUpdate = true; }
    }
    phase.dirty = true;
  }
  if (phase.dirty) { // the coloured lights
    phase.dirty = false; let n = 0; const g = sets.signal; for (const s of signals) { const dx = s.x - x, dz = s.z - z; if (dx * dx + dz * dz > 32000 || g.gone[s.id] || n > 316) continue; const col = phase.of(s.i, s.j, s.d), [fx, fz] = DIR[s.d], lx = fz, lz = -fx; for (const h of HEADS) { M4.compose(P.set(s.x + lx * h - fx * .235, .15 + 5.52 + (2 - col) * .38, s.z + lz * h - fz * .235), QT.setFromAxisAngle(UPV, Math.atan2(-fx, -fz)), S3.setScalar(1)); lens.setMatrixAt(n, M4); lens.setColorAt(n++, lensCol[col]); } }
    lens.count = n; lens.instanceMatrix.needsUpdate = true; lens.instanceColor.needsUpdate = true;
  }
}
// Something has been hit hard enough to come off its bolts
export function breakProp(post, vx, vz, j) { const s = sets[post.k]; if (post.gone) return; post.gone = true; s.gone[post.i] = 1; dirty = true; const q = s.L[post.i]; emit('broke', { k: post.k, geo: s.geo, x: q[0], y: q[1], z: q[2], a: q[3], s: q[4], m: post.m, h: post.h, r: post.r, vx, vz }); }
export function mendFar(x, z, posts) { for (const p of posts) if (p.gone && p.k && Math.hypot(p.x - x, p.z - z) > 260) { p.gone = false; sets[p.k].gone[p.i] = 0; dirty = true; } }
// For the one big shadow map: every tree in the city, drawn once
export function treeShadows(tex) {
  const g = new THREE.Group(), m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: tex } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; uniform sampler2D t; void main(){ if (texture2D(t, vU).a < .3) discard; gl_FragColor = vec4(1.); }' });
  for (const k of ['tree', 'palm']) if (sets[k]) { const s = sets[k], im = new THREE.InstancedMesh(leafGeo(k, true), m, s.L.length); im.instanceMatrix.array.set(s.all); im.frustumCulled = false; g.add(im); } return g;
}
