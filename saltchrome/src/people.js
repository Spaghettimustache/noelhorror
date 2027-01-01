// ===== The people. Bodies, clothes and movement come from Microsoft's Rocketbox library (MIT), cut down by tools/people.mjs.
// Every pose of every person is worked out once while loading and kept in a texture, so the graphics card does all the walking.
import * as THREE from 'three';
import { U, Q, TAU, clamp, lerp, sstep } from './core.js';
import { patch } from './materials.js';

export async function pack(name) { // one file: a small index, then the numbers
  const s = globalThis.SALT_ASSETS?.[name]; let b; if (s) { delete globalThis.SALT_ASSETS[name]; const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); b = a.buffer; } else { const r = await fetch(`assets/${name}.bin`); if (!r.ok) throw new Error(`assets/${name}.bin: ${r.status}`); b = await r.arrayBuffer(); }
  const n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), T = { Float32Array, Int16Array, Uint16Array, Int8Array, Uint8Array, Uint32Array };
  return { H, get: ([o, l, t]) => new T[t](b, 4 + n + o, l) };
}
const ROWS = 3, PER = 4, F0 = [], CL = {}, top = []; let J, lods = [], mark = null, tex, NB; export let cast = [];
const qm = (a, b, o) => { const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };
const rot = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray();

const SKIN = /* glsl */`attribute vec4 aBi; attribute vec4 aBw; attribute vec4 iP; attribute vec4 iT; uniform highp sampler2D uBones; varying vec2 vUv2; flat varying vec4 vT; flat varying float vLay;
  void bn(int f, int b, float w, inout vec4 r0, inout vec4 r1, inout vec4 r2){ ivec2 p = ivec2((f % ${PER}) * NB * 3 + b * 3, f / ${PER}); r0 += texelFetch(uBones, p, 0) * w; r1 += texelFetch(uBones, p + ivec2(1, 0), 0) * w; r2 += texelFetch(uBones, p + ivec2(2, 0), 0) * w; }
  void fr(float f, float w, inout vec4 r0, inout vec4 r1, inout vec4 r2){
    #ifdef FINE
      int a = int(floor(f)); float t = fract(f); for (int i = 0; i < 4; i++) { float q = aBw[i]; if (q < .01) break; int b = int(aBi[i] + .5); bn(a, b, w * q * (1. - t), r0, r1, r2); if (t > .01) bn(a + 1, b, w * q * t, r0, r1, r2); }
    #else
      int a = int(f + .5); float s = aBw.x / (aBw.x + aBw.y); bn(a, int(aBi.x + .5), w * s, r0, r1, r2); if (s < .97) bn(a, int(aBi.y + .5), w * (1. - s), r0, r1, r2);
    #endif
  }
  void pose(inout vec3 p, inout vec3 n){ vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.); if (iP.z < .99) fr(iP.x, 1. - iP.z, a, b, c); if (iP.z > .01) fr(iP.y, iP.z, a, b, c);
    vec4 q = vec4(p, 1.); p = vec3(dot(a, q), dot(b, q), dot(c, q)); n = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n))); vUv2 = uv; vT = iT; vLay = iP.w; }`;

export async function loadPeople(scene, tick = async () => {}) {
  const { H, get } = await pack('people'); NB = H.bones.length; const PR = H.parents, ID = Object.fromEntries(H.bones.map((b, i) => [b, i])), N = H.av.length;
  cast = H.av.map((a, i) => ({ i, role: a.role, g: a.role === 'f' ? 'f' : 'm' }));
  // Which frames hold what. Each clip keeps one extra frame so the last can blend into the first
  const K = ['idle', 'walk', 'run', 'text', 'talk', 'sit', 'dance', 'look'], extra = ['fall', 'panic', 'drive']; J = {}; let fn = 0; for (const k of K) { const n = H.clips['m_' + k].n; J[k] = [fn, n]; fn += n + 1; } for (const k of extra) { J[k] = [fn, 32]; fn += 33; } fn = Math.ceil(fn / PER) * PER;
  for (const g of ['m', 'f']) CL[g] = Object.fromEntries(K.map(k => [k, H.clips[g + '_' + k]]));
  const w = NB * ROWS * PER, h = fn / PER * N, D = new Uint16Array(w * h * 4), hf = THREE.DataUtils.toHalfFloat, W = Array.from({ length: NB }, () => [0, 0, 0, 1]), P = new Float32Array(NB * 3), kids = H.bones.map((_, b) => H.bones.map((_, c) => { let o = c; while (o >= 0 && o !== b) o = PR[o]; return o === b; }));
  const bend = (b, q) => { for (let j = 0; j < NB; j++) if (kids[b][j]) W[j] = qm(q, W[j], []); };
  const frame = (c, i, only) => { const a = c.Q; for (let j = 0; j < NB; j++) if (!only || only[j]) for (let k = 0; k < 4; k++) W[j][k] = a[(i * NB + j) * 4 + k] / 32767; };
  for (const g of ['m', 'f']) for (const k of K) { CL[g][k].Q = get(CL[g][k].q); CL[g][k].R = get(CL[g][k].r); }
  const arms = H.bones.map((_, j) => kids[ID.L_Clavicle][j] || kids[ID.R_Clavicle][j]);
  for (let a = 0; a < N; a++) {
    const A = H.av[a], C = CL[cast[a].g], loc = get(A.loc), inv = get(A.inv), hs = A.hip / C.idle.R[1]; F0[a] = a * fn;
    const joints = (rx, ry, rz) => { P[0] = rx * hs; P[1] = ry * hs; P[2] = rz * hs; for (let j = 1; j < NB; j++) { const p = PR[j], [x, y, z, qw] = W[p], vx = loc[j * 3], vy = loc[j * 3 + 1], vz = loc[j * 3 + 2], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx); P[j * 3] = P[p * 3] + vx + qw * tx + y * tz - z * ty; P[j * 3 + 1] = P[p * 3 + 1] + vy + qw * ty + z * tx - x * tz; P[j * 3 + 2] = P[p * 3 + 2] + vz + qw * tz + x * ty - y * tx; } };
    const put = (f, rx, ry, rz) => { joints(rx, ry, rz); // joints down from the hips, then one 3x4 matrix per bone
      const F = a * fn + f; let o = (((F / PER) | 0) * w + (F % PER) * NB * 3) * 4;
      for (let j = 0; j < NB; j++) { const q = W[j], l = Math.hypot(...q), x = q[0] / l, y = q[1] / l, z = q[2] / l, v = q[3] / l, m = [1 - 2 * (y * y + z * z), 2 * (x * y - z * v), 2 * (x * z + y * v), 2 * (x * y + z * v), 1 - 2 * (x * x + z * z), 2 * (y * z - x * v), 2 * (x * z - y * v), 2 * (y * z + x * v), 1 - 2 * (x * x + y * y)], e = j * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) D[o++] = hf(m[r * 3] * inv[e + c] + m[r * 3 + 1] * inv[e + 4 + c] + m[r * 3 + 2] * inv[e + 8 + c] + (c === 3 ? P[j * 3 + r] : 0)); }
    };
    for (const k of K) { const [f0, n] = J[k], c = C[k]; for (let i = 0; i <= n; i++) { const q = i % n; frame(c, q); put(f0 + i, c.R[q * 3], c.R[q * 3 + 1], c.R[q * 3 + 2]); } }
    for (let i = 0; i <= 32; i++) { const t = i / 32 * TAU, s = Math.sin(t), c = Math.cos(t); // thrown about, and running with your hands in the air
      frame(C.idle, 0); bend(ID.Spine1, rot(-.25 + .25 * s, .2 * c, .12 * s)); for (const [d, g] of [['L', 1], ['R', -1]]) { const u = g > 0 ? t : t + 2.1; bend(ID[d + '_UpperArm'], rot(-.6 * Math.sin(u), 0, g * (1.15 + .55 * Math.cos(u)))); bend(ID[d + '_Forearm'], rot(-.5 - .4 * Math.sin(u + 1), 0, g * .2)); bend(ID[d + '_Thigh'], rot(-.35 + .65 * Math.sin(u + 2), 0, g * .16)); bend(ID[d + '_Calf'], rot(.75 + .5 * Math.cos(u), 0, 0)); } put(J.fall[0] + i, 0, C.idle.R[1], 0);
      const q = i % 32; frame(C.run, q); frame(C.idle, 0, arms); for (const [d, g] of [['L', 1], ['R', -1]]) { bend(ID[d + '_UpperArm'], rot(-2.65 + .22 * Math.sin(t * 2 + g), 0, g * .28)); bend(ID[d + '_Forearm'], rot(-.35 + .2 * Math.cos(t * 2), 0, 0)); } put(J.panic[0] + i, C.run.R[q * 3], C.run.R[q * 3 + 1], C.run.R[q * 3 + 2]); }
    // At the wheel, full left to full right: each arm bends so the hand lands on the rim
    for (let i = 0; i <= 32; i++) { frame(C.sit, 0); bend(ID.Spine1, rot(-.30, 0, 0)); bend(ID.Neck, rot(.22, 0, 0)); for (const d of ['L', 'R']) bend(ID[d + '_Calf'], rot(-.62, 0, 0)); joints(0, 0, 0);
      for (const [d, g] of [['L', 1], ['R', -1]]) { const f = (g > 0 ? .25 : Math.PI - .25) + (i / 16 - 1) * .9, sh = new THREE.Vector3().fromArray(P, ID[d + '_UpperArm'] * 3), T = new THREE.Vector3(Math.cos(f) * .17, .385 + Math.sin(f) * .155, .47 + Math.sin(f) * .07), l1 = Math.hypot(...loc.subarray(ID[d + '_Forearm'] * 3, ID[d + '_Forearm'] * 3 + 3)), l2 = Math.hypot(...loc.subarray(ID[d + '_Hand'] * 3, ID[d + '_Hand'] * 3 + 3)), v = T.clone().sub(sh), L = Math.min(v.length(), (l1 + l2) * .985); v.normalize(); const c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), out = new THREE.Vector3(g * .55, -1, -.1); out.addScaledVector(v, -out.dot(v)).normalize(); const E = sh.clone().addScaledVector(v, l1 * c).addScaledVector(out, l1 * Math.sqrt(Math.max(0, 1 - c * c))), H2 = sh.clone().addScaledVector(v, L);
        for (const [b, k, to] of [[d + '_UpperArm', d + '_Forearm', E], [d + '_Forearm', d + '_Hand', H2]]) { joints(0, 0, 0); const o = new THREE.Vector3().fromArray(P, ID[b] * 3), e = new THREE.Vector3().fromArray(P, ID[k] * 3).sub(o).normalize(); bend(ID[b], new THREE.Quaternion().setFromUnitVectors(e, to.clone().sub(o).normalize()).toArray()); } }
      put(J.drive[0] + i, 0, 0, 0); } top[a] = P[ID.Head * 3 + 1] + .185 * hs;
    if (a % 4 === 3) await tick(.1 + a / N * .4);
  }
  const bones = new THREE.DataTexture(D, w, h, THREE.RGBAFormat, THREE.HalfFloatType); bones.needsUpdate = true;
  // Clothes and faces: one layer each
  const S = Q.level > 0 ? 1 : 2, tw = 1024 / S, th = 512 / S, L = new Uint8Array(tw * th * 4 * N), cv = document.createElement('canvas'); cv.width = tw; cv.height = th; const g2 = cv.getContext('2d', { willReadFrequently: true });
  for (let a = 0; a < N; a++) { const im = await createImageBitmap(new Blob([get(H.av[a].tex)], { type: 'image/webp' })); g2.clearRect(0, 0, tw, th); g2.drawImage(im, 0, 0, tw, th); im.close?.(); const d = g2.getImageData(0, 0, tw, th).data; if (H.av[a].hair) { let r = 0, g = 0, b = 0, c = 1; for (let y = th * .75 | 0; y < th; y++) for (let x = tw / 2; x < tw; x += 3) { const o = (y * tw + x) * 4; if (d[o + 3] > 200) { r += d[o]; g += d[o + 1]; b += d[o + 2]; c++; } } for (let o = 0; o < d.length; o += 4) if (d[o + 3] < 90) { d[o] = r / c; d[o + 1] = g / c; d[o + 2] = b / c; } } for (let y = 0; y < th; y++) L.set(d.subarray(y * tw * 4, (y + 1) * tw * 4), (a * th + th - 1 - y) * tw * 4); if (a % 3 === 2) await tick(.5 + a / N * .4); }
  tex = new THREE.DataArrayTexture(L, tw, th, N); tex.format = THREE.RGBAFormat; tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; tex.needsUpdate = true; tex.onUpdate = () => { tex.image.data = null; tex.onUpdate = null; };
  const uni = { uBones: { value: bones }, uWear: { value: tex } }, vp = f => `#define NB ${NB}\n${f ? '#define FINE' : ''}\n${SKIN}`;
  const mk = f => patch(new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0, side: THREE.DoubleSide }), { uniforms: uni, vPars: vp(f), vNormal: 'vec3 pp_ = position; pose(pp_, objectNormal);', vMain: 'transformed = pp_;',
    fPars: 'varying vec2 vUv2; flat varying vec4 vT; flat varying float vLay; uniform mediump sampler2DArray uWear;',
    fMap: `vec4 tx_ = texture(uWear, vec3(vUv2, vLay)); if (tx_.a < .38) discard; vec3 wc = tx_.rgb; float face = step(.5, vUv2.x); float mx = max(wc.r, max(wc.g, wc.b)), mn = min(wc.r, min(wc.g, wc.b)), sat = (mx - mn) / (mx + .001); float sk = smoothstep(.0, .05, wc.r - wc.g) * smoothstep(-.01, .03, wc.g - wc.b) * smoothstep(.2, .4, sat); sk = max(sk, face);
      float lu = dot(wc, vec3(.3, .6, .1)); wc = mix(mix(vec3(lu), wc, vT.w) * vT.rgb, wc, sk); diffuseColor.rgb = wc * 1.12;`,
    fRough: 'roughnessFactor = mix(.86, .50, sk);', fEnd: 'float rim = pow(1. - clamp(dot(normalize(vWN) * (gl_FrontFacing ? 1. : -1.), normalize(cameraPosition - vWP)), 0., 1.), 3.); outgoingLight += (diffuseColor.rgb + .03) * vec3(1., .55, .25) * sunVis * rim * max(dot(normalize(vWP - cameraPosition), uSun), 0.) * 2.4; outgoingLight += diffuseColor.rgb * vec3(1., .32, .2) * sunVis * sk * .10;' });
  const dm = f => { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = s => { s.uniforms.uBones = uni.uBones; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vp(f)).replace('#include <begin_vertex>', 'vec3 transformed = position, nn_ = vec3(0., 1., 0.); pose(transformed, nn_);'); }; d.customProgramCacheKey = () => 'ppl' + f; return d; };
  const mats = [mk(true), mk(false)], dep = dm(false), CAP = [26, 60, 60];
  for (let l = 0; l < 3; l++) lods[l] = H.av.map(A => { const q = A.lods[l], g = new THREE.BufferGeometry(), p = get(q.p), pf = new Float32Array(p.length); for (let i = 0; i < p.length; i++) pf[i] = p[i] / 10000; g.setAttribute('position', new THREE.BufferAttribute(pf, 3)); g.setAttribute('normal', new THREE.BufferAttribute(get(q.n), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(get(q.u), 2, true)); g.setAttribute('aBi', new THREE.BufferAttribute(get(q.b), 4)); g.setAttribute('aBw', new THREE.BufferAttribute(get(q.w), 4, true)); g.setIndex(new THREE.BufferAttribute(get(q.i), 1));
    const n = CAP[l], I = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }, iP = I(), iT = I(); g.setAttribute('iP', iP); g.setAttribute('iT', iT); const m = new THREE.InstancedMesh(g, mats[l ? 1 : 0], n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = l < 2; m.receiveShadow = true; m.layers.enable(1); m.count = 0; m.visible = false; m.customDepthMaterial = dep; scene.add(m); return { m, iP, iT, n }; });
  await tick(1);
}
// Steps per metre, so feet don't slide
export const stride = n => { const c = CL[cast[n.av].g]; return lerp(c.walk.dist, c.run.dist, clamp(n.g - 1)) * n.h; };
const fr = (k, u) => J[k][0] + (u - Math.floor(u)) * J[k][1];
export function beginPeople() { mark = null; for (const l of lods) for (const o of l) o.m.count = 0; }
export function putPerson(n, d) {
  const near = Q.tree * .085 * (n.me ? 9 : 1), mid = Q.tree * .24; let l = d < near ? 0 : d < mid ? 1 : 2, o = lods[l][n.av]; while (o.m.count >= o.n) { if (++l > 2) return; o = lods[l][n.av]; } const i = o.m.count++, t = U.uTime.value, c = CL[cast[n.av].g], u = n.ph / TAU, act = n.md === 4 ? 'drive' : n.md === 3 ? 'sit' : n.act || (n.md === 1 ? 'text' : 'idle'); let A, B, k;
  if (n.md === 4) { A = B = J.drive[0] + clamp(16 - n.ph * 22, 0, 32); k = 0; } else if (n.fl > .02) { A = fr('walk', u); B = fr('fall', u * .8); k = Math.min(1, n.fl); } else if (n.g > 1) { A = fr('walk', u); B = fr(n.md === 2 ? 'panic' : 'run', u); k = sstep(0, .7, n.g - 1); } else { A = fr(act, t / (c[act]?.d || 1) + n.seed * 7); B = fr('walk', u); k = n.md === 3 ? 0 : sstep(.05, .55, n.g); }
  const f = F0[n.av], a = i * 4, P = o.iP.array, T = o.iT.array; P[a] = f + A; P[a + 1] = f + B; P[a + 2] = k; P[a + 3] = n.av; T[a] = n.tint[0]; T[a + 1] = n.tint[1]; T[a + 2] = n.tint[2]; T[a + 3] = n.tint[3]; o.m.instanceMatrix.array.set(n.m, i * 16);
}
export function endPeople() { for (const l of lods) for (const o of l) { o.m.visible = o.m.count > 0; if (o.m.visible) o.m.instanceMatrix.needsUpdate = o.iP.needsUpdate = o.iT.needsUpdate = true; } }
// Everybody in a car. Cars are drawn after the crowd (and again while paused), so remember where the crowd ended and carry on from there
export function beginDrivers() { if (mark) lods.forEach((l, i) => l.forEach((o, j) => { o.m.count = mark[i][j]; })); else mark = lods.map(l => l.map(o => o.m.count)); }
const D = { m: new Float32Array(16), md: 4, fl: 0, g: 0, seed: 0, tint: [1, 1, 1, 1] };
export function putDriver(c, t, d) { // d: metres from the camera
  const mine = c.assist; let a = c.av; if (mine) a = 0; else if (a === undefined) { const ok = cast.filter(p => p.role === 'm' || p.role === 'f'); a = c.av = c.type === 'cop' ? 1 : ok[Math.random() * ok.length | 0].i; }
  const [x, roof, z] = t.seat, h = .96, y = roof - top[a] * h, e = c.m.elements, m = D.m; for (let i = 0; i < 12; i++) m[i] = e[i] * h; for (let i = 0; i < 3; i++) m[12 + i] = e[i] * x + e[4 + i] * y + e[8 + i] * z + e[12 + i]; m[15] = 1; D.av = a; D.me = mine; D.ph = c.wh ? c.wh[0][0] : 0; putPerson(D, mine ? 0 : Math.max(d, Q.tree * .09)); }
export const peopleCount = () => lods.map(l => l.reduce((s, o) => s + o.m.count, 0));
