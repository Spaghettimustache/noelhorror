// Your arms, the lanterns with their notes, words in the air, the snow, and the small ones that run past.
import * as THREE from 'three';
import { V3, Q, UP, clamp, lerp, smooth, damp, deltaAngle, rng, rand, lookBasis } from './util.js';
import { mat, finish, canvas, G, GRADE } from './gfx.js';
import { Buf, M, box, tube, blob } from './build.js';
import { groundAt } from './forest.js';
import { gorilla, headWorld, headWorldQ, handWorldQ, gripOf, walk } from './locomotion.js';
const DN = new V3(0, -1, 0);
const span = (m, a, b) => { const v = b.clone().sub(a), l = v.length() || 1e-4; m.position.copy(a); m.quaternion.setFromUnitVectors(DN, v.divideScalar(l)); m.scale.set(1, l, 1); };
export function elbow(a, b, half, pole) { const d = b.clone().sub(a), L = d.length() || 1e-4, h = Math.sqrt(Math.max(0, half * half - L * L / 4)); return a.clone().addScaledVector(d, 0.5).addScaledVector(pole.clone().addScaledVector(d, -pole.dot(d) / (L * L)).normalize(), h); }

// ---- YOU: two long arms in birch-bark fur (no legs, of course). NOEL's four letters fill in on the back of your left hand.
const armSeg = (r0, r1, seed) => { const b = new Buf(); tube(b, [new V3(), new V3(0, -0.3, 0), new V3(0, -0.75, 0), new V3(0, -1, 0)], [r0, lerp(r0, r1, 0.2) * 1.15, r1 * 1.05, r1], 7, { jag: 0.16, seed, uv: [2, 1.4] }); return b.geometry(); };
function handGeo(s) {   // fingers along -Z, palm down, thumb on the inside
  const b = new Buf(), dark = [0.42, 0.38, 0.38]; tube(b, [new V3(0, 0, 0.07), new V3(0, 0.006, 0), new V3(0, 0.004, -0.075)], [0.036, 0.05, 0.046], 6, { jag: 0.1, seed: 3, uv: [1, 3] });
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.026, l = 0.085 - Math.abs(i - 1.4) * 0.012; tube(b, [new V3(x, 0.006, -0.06), new V3(x * 1.35, 0.012, -0.075 - l * 0.45), new V3(x * 1.5, -0.008, -0.075 - l)], [0.0165, 0.015, 0.009], 5, { col: [0.9, 0.9, 0.9], col2: dark, jag: 0.15, seed: i }); }
  tube(b, [new V3(-s * 0.035, 0, 0.012), new V3(-s * 0.075, -0.004, -0.02), new V3(-s * 0.09, -0.014, -0.06)], [0.019, 0.016, 0.009], 5, { col2: dark }); return b.geometry();
}
export class Arms {
  constructor(scene, T) {
    const m = mat({ map: T.birch, vcol: true }); this.root = new THREE.Group(); scene.add(this.root); const add = g => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.root.add(o); return o; };
    this.a = [0, 1].map(i => ({ up: add(armSeg(0.062, 0.05, 1 + i)), low: add(armSeg(0.052, 0.036, 3 + i)), hand: add(handGeo(i ? 1 : -1)) })); this.yaw = 0;
    this.cv = document.createElement('canvas'); this.cv.width = 128; this.cv.height = 48; this.tx = finish(this.cv, false); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.0375), mat({ keep: true, map: this.tx, blend: true, emit: 0.9, fogK: 0 })); p.frustumCulled = false;
    p.position.set(0, 0.056, -0.02); p.rotation.set(-Math.PI / 2, 0, 0); this.a[0].hand.add(p); this.letters(0);
  }
  letters(n) { const g = this.cv.getContext('2d'); g.clearRect(0, 0, 128, 48); g.font = '700 34px "Special Elite", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'NOEL'].forEach((c, i) => { g.fillStyle = i < n ? '#ff3a22' : 'rgba(0,0,0,.28)'; g.fillText(c, 20 + i * 29.5, 26); }); this.tx.needsUpdate = true; }
  update(dt) {
    const head = headWorld(), f = new V3(0, 0, -1).applyQuaternion(headWorldQ()); if (Math.hypot(f.x, f.z) > 0.25) this.yaw += deltaAngle(this.yaw, Math.atan2(-f.x, -f.z)) * (1 - Math.exp(-9 * dt)); if (walk.on) this.yaw = walk.bodyYaw;
    const R = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), F = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    for (const i of [0, 1]) { const s = i ? 1 : -1, a = this.a[i], q = handWorldQ(i).multiply(gripOf(i)), sh = head.clone().addScaledVector(R, s * 0.165).addScaledVector(F, -0.07); sh.y -= 0.2; const h = (i ? gorilla.lastRight : gorilla.lastLeft).clone(), w = h.clone().add(new V3(0, 0, 0.065).applyQuaternion(q));
      a.hand.position.copy(h); a.hand.quaternion.copy(q); const L = w.distanceTo(sh), e = elbow(sh, w, Math.max(0.34, L * 0.505), new V3(0, -0.55, 0).addScaledVector(R, s * 0.7).addScaledVector(F, -0.6)); span(a.up, sh, e); span(a.low, e, w); }
  }
}
// ---- A LANTERN and its note
const NOTES = [
  ['N', 'ever follow', 'a red light. The', 'yellow ones are ours.', 'The red ones hang', 'in his antlers.'],
  ['O', 'nce the colour', 'goes out of everything,', 'he has seen you.', 'When it all turns red,', 'RUN.'],
  ['E', 'ven up a tree', 'you only get a', 'little while. His legs', 'keep growing.'],
  ['L', 'eave by the', 'big tree. It opens for', 'anyone who knows his', 'name. You know it now.'],
];
export const paper = (g, W, H, seed = 1) => { const r = rng(seed * 31); g.fillStyle = '#e4d9bb'; g.fillRect(0, 0, W, H); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,92,50' : '255,250,230'},${r() * 0.12})`; g.fillRect(r() * W, r() * H, r() * W * 0.12, r() * 5); } const q = g.createRadialGradient(W * 0.5, H * 0.5, H * 0.3, W * 0.5, H * 0.5, H * 0.75); q.addColorStop(0, 'rgba(80,48,18,0)'); q.addColorStop(1, 'rgba(60,32,12,.6)'); g.fillStyle = q; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(70,48,24,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(W, H * 0.505); g.stroke(); };
export function noteTexture(n) {
  return finish(canvas(420, 540, (g, W, H) => { paper(g, W, H, n + 1); const [cap, ...l] = NOTES[n]; g.fillStyle = '#b01c12'; g.font = '210px "Reenie Beanie", cursive'; g.textBaseline = 'alphabetic'; g.save(); g.translate(28, 188); g.rotate(-0.05); for (const [x, y] of [[0, 0], [2, 1], [-1, 2], [3, -1]]) g.fillText(cap, x, y); g.restore();
    g.fillStyle = '#1c1410'; g.font = '50px "Reenie Beanie", cursive'; l.forEach((t, i) => { g.save(); g.translate(i ? 34 : 140, i ? 252 + (i - 1) * 60 : 178); g.rotate((i % 2 ? 1 : -1) * 0.012); g.fillText(t, 0, 0, i ? W - 60 : W - 160); g.restore(); });
    g.strokeStyle = '#1c1410'; g.lineWidth = 2.4; const x = 322, y = 470; g.beginPath(); g.moveTo(x, y + 40); g.lineTo(x + 6, y - 6); g.moveTo(x + 22, y + 40); g.lineTo(x + 14, y - 6); g.moveTo(x, y - 8); g.lineTo(x + 20, y - 8); g.arc(x + 10, y - 24, 11, 1.4, 7.6); for (const s of [-1, 1]) { g.moveTo(x + 10 + s * 5, y - 34); g.lineTo(x + 10 + s * 19, y - 58); g.moveTo(x + 10 + s * 12, y - 46); g.lineTo(x + 10 + s * 24, y - 45); } g.stroke(); }), false);   // (someone tried to draw him)
}
let lanternGeo = null;
export class Lantern {
  constructor(scene, T, mats, at, centre) {
    if (!lanternGeo) { const f = new Buf(), c = [0.3, 0.27, 0.25]; box(f, M(0, 0.015, 0), 0.17, 0.03, 0.17, { col: c }); box(f, M(0, 0.245, 0), 0.17, 0.02, 0.17, { col: c }); for (const x of [-1, 1]) for (const z of [-1, 1]) box(f, M(x * 0.072, 0.13, z * 0.072), 0.013, 0.22, 0.013, { col: c }); tube(f, [new V3(0, 0.25, 0), new V3(0, 0.31, 0)], [0.075, 0.02], 4, { col: c }); tube(f, [new V3(-0.05, 0.3, 0), new V3(-0.03, 0.37, 0), new V3(0.03, 0.37, 0), new V3(0.05, 0.3, 0)], [0.006, 0.006, 0.006, 0.006], 4, { col: c }); const fl = new Buf(); blob(fl, M(0, 0.1, 0), 0.03, 0.062, 0.03, 1); const gl = new Buf(); box(gl, M(0, 0.13, 0), 0.135, 0.205, 0.135); lanternGeo = { frame: f.geometry(), flame: fl.geometry(), glass: gl.geometry() }; }
    this.g = new THREE.Group(); this.g.position.copy(at); this.g.rotation.y = Math.atan2(-centre.x, -centre.z); scene.add(this.g); this.scene = scene; this.lit = 1; this.on = true;   // (its note faces the way you come from: the big tree)
    this.flame = mat({ keep: true, color: [2, 1.5, 0.7], emit: 1, fogK: 0.3 }); this.glass = mat({ keep: true, color: [1, 0.62, 0.22], emit: 1, blend: true, add: true, opacity: 0.32, fogK: 0.3 }); this.g.add(new THREE.Mesh(lanternGeo.frame, mats.rock), new THREE.Mesh(lanternGeo.flame, this.flame), new THREE.Mesh(lanternGeo.glass, this.glass));
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat({ keep: true, map: T.glow, color: [1, 0.66, 0.24], emit: 1, blend: true, add: true, fogK: 0.12, opacity: 1 })); this.halo.frustumCulled = false; scene.add(this.halo); this.pos = at.clone().add(new V3(0, 0.14, 0));
    this.note = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.22), mat({ map: finish(canvas(68, 88, (g, W, H) => { paper(g, W, H, 9); g.fillStyle = '#2a1c14'; for (let i = 0; i < 6; i++) g.fillRect(12, 26 + i * 9, 30 + (i * 17) % 18, 2); g.fillStyle = '#b01c12'; g.fillRect(12, 8, 10, 13); }), false), double: true, emit: 0.35 })); this.note.position.set(0, 0.125, 0.115); this.note.rotation.x = -0.16; this.g.add(this.note); this.notePos = this.note.getWorldPosition(new V3());
  }
  put() { this.on = false; this.note.visible = false; }
  update(dt, t, cam) { this.lit = damp(this.lit, this.on ? 1 : 0, 7, dt); const f = this.lit * (0.88 + 0.12 * Math.sin(t * 11 + this.pos.x) * Math.sin(t * 3.7)); this.k = f; this.flame.uniforms.uColor.value.setRGB(2 * f + 0.02, 1.5 * f + 0.02, 0.7 * f + 0.02); this.glass.uniforms.uOpacity.value = 0.32 * f; this.halo.visible = f > 0.02; this.halo.material.uniforms.uOpacity.value = 0.95 * f; const d = cam.distanceTo(this.pos); this.halo.scale.setScalar(1.3 + d * 0.16); this.halo.position.copy(this.pos); this.halo.lookAt(cam); this.note.rotation.z = Math.sin(t * 1.7) * 0.04; }
  dispose() { this.scene.remove(this.g, this.halo); }
}
// ---- WORDS (and a note you're holding) in front of you
export class Panel {
  constructor(scene, w, h) { this.m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat({ keep: true, blend: true, emit: 1, fogK: 0, depthTest: false })); this.m.renderOrder = 50; this.m.visible = false; this.m.frustumCulled = false; scene.add(this.m); this.a = 0; this.goal = 0; this.pos = new V3(); this.dist = 0.62; this.y = -0.04; }
  show(tx, dist = 0.62) { this.m.material.uniforms.map.value = tx; this.goal = 1; this.dist = dist; this.fresh = true; }
  hide() { this.goal = 0; }
  update(dt, stiff) { this.a = damp(this.a, this.goal, 9, dt); this.m.visible = this.a > 0.01; if (!this.m.visible) return; const h = headWorld(), q = headWorldQ(), want = new V3(0, this.y, -this.dist).applyQuaternion(q).add(h); if (this.fresh || stiff) { this.pos.copy(want).sub(h); this.fresh = false; } else this.pos.lerp(want.sub(h), 1 - Math.exp(-3.2 * dt)); this.m.position.copy(this.pos).add(h); if (stiff) this.m.quaternion.copy(q); else this.m.quaternion.copy(lookBasis(this.pos.clone(), UP)); this.m.material.uniforms.uOpacity.value = this.a; }
}
export const words = lines => finish(canvas(1024, 512, (g, W, H) => { g.textAlign = 'center'; g.textBaseline = 'middle'; let y = H / 2 - lines.reduce((s, l) => s + l[1] * 1.25, 0) / 2; for (const [t, size, col = '#e6dcc0'] of lines) { y += size * 0.625; g.font = `${size}px "Special Elite", monospace`; g.lineWidth = size * 0.16; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(t, W / 2, y); g.fillStyle = col; g.fillText(t, W / 2, y); y += size * 0.625; } }), false);
// ---- the dark, over your whole view (deaths, waking up)
export class Veil { constructor(scene) { this.m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Vector4(0, 0, 0, 1) } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec4 c;void main(){gl_FragColor=c;}', transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide })); this.m.renderOrder = 40; this.m.frustumCulled = false; scene.add(this.m); this.a = 1; this.goal = 0; this.k = 1.4; this.col = [0, 0, 0]; }
  to(a, k = 4, col = [0, 0, 0]) { this.goal = a; this.k = k; this.col = col; } update(dt, at) { this.a = damp(this.a, this.goal, this.k, dt); this.m.visible = this.a > 0.004; this.m.position.copy(at); this.m.material.uniforms.c.value.set(...this.col, this.a); } }
// ---- the sky: fog at the bottom, black at the top, and a moon behind it all that's barely there
export function makeSky(scene) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(60, 20, 12), new THREE.ShaderMaterial({ uniforms: { uFogCol: G.uFogCol, uMono: G.uMono, uTint: G.uTint, uMoonDir: { value: new V3(-0.45, 0.62, -0.75).normalize() }, uFogD: G.uFogD }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 d; uniform vec3 uFogCol, uMoonDir; uniform float uFogD; ${GRADE} void main(){ vec3 n = normalize(d); float h = clamp(n.y, 0., 1.), m = max(dot(n, uMoonDir), 0.), clear = 1. - smoothstep(.05, .12, uFogD); vec3 c = uFogCol * mix(1., .3, smoothstep(.05, .75, h)); c += vec3(.5, .56, .7) * clear * (smoothstep(.9982, .9988, m) * .85 + pow(m, 60.) * .16 + pow(m, 9.) * .05); gl_FragColor = vec4(grade(c), 1.); }` }));
  o.renderOrder = -10; o.frustumCulled = false; scene.add(o); return o;
}
// ---- snow, always falling round you
export function makeSnow(scene) {
  const n = 700, p = new Float32Array(n * 3), r = rng(3); for (let i = 0; i < n * 3; i++) p[i] = r(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.boundingSphere = new THREE.Sphere(new V3(), 1e6);
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: G.uTime, uC: G.uHeadPos, uMono: G.uMono, uTint: G.uTint, uFogCol: G.uFogCol, uH: { value: 700 } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uH; uniform vec3 uC; varying float a; void main(){ vec3 B = vec3(16., 9., 16.), q = position * B; q.y -= uTime * (.55 + fract(position.x * 7.) * .5); q.x += sin(uTime * .6 + position.z * 30.) * .5 + uTime * .25; vec3 w = mod(q - uC, B) - B * .5 + uC; vec4 v = viewMatrix * vec4(w, 1.); a = (1. - smoothstep(3., 8., length(v.xyz))) * smoothstep(.3, 1.1, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uH * .012 / max(.1, -v.z), 1., 9.); }`,
    fragmentShader: 'uniform vec3 uTint, uFogCol; uniform float uMono; varying float a; void main(){ vec2 d = gl_PointCoord - .5; if (dot(d, d) > .23) discard; vec3 c = vec3(.72, .78, .88); gl_FragColor = vec4(mix(c, .75 * uTint, uMono), a * .75); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; scene.add(o); return o;
}
// ---- THE LOST: small black gorillas with white eyes. They were here before you. They just run.
export class Lost {
  constructor(scene, T) { const fur = mat({ map: T.fur, vcol: true, color: [0.7, 0.7, 0.7] }), b = new Buf(); tube(b, [new V3(0, 0.12, 0.1), new V3(0, 0.3, 0.04), new V3(0, 0.52, -0.02), new V3(0, 0.66, -0.08)], [0.12, 0.2, 0.22, 0.1], 7, { jag: 0.25, seed: 4 }); blob(b, M(0, 0.8, -0.13), 0.155, 0.185, 0.165, 1, { jag: 0.18, seed: 2 }); const e = new Buf(); for (const s of [-1, 1]) blob(e, M(s * 0.058, 0.83, -0.283), 0.017, 0.026, 0.012, 0);
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.body = new THREE.Group(); this.body.add(new THREE.Mesh(b.geometry(), fur), new THREE.Mesh(e.geometry(), mat({ color: [1.8, 1.8, 1.7], emit: 1, fogK: 0.4 }))); this.root.add(this.body); this.arms = [-1, 1].map(s => ({ s, up: new THREE.Mesh(armSeg(0.06, 0.048, 7), fur), low: new THREE.Mesh(armSeg(0.05, 0.04, 8), fur) })); for (const a of this.arms) { this.root.add(a.up, a.low); a.up.frustumCulled = a.low.frustumCulled = false; } this.t = 0; }
  pose(x, z, yaw, dt, speed) { this.t += dt * speed * 1.5; const y = groundAt(x, z) + Math.abs(Math.sin(this.t)) * 0.12; this.body.position.set(x, y, z); this.body.rotation.set(-0.35 + Math.sin(this.t * 2) * 0.12, yaw, 0, 'YXZ'); this.body.updateMatrixWorld(); for (const a of this.arms) { const sh = this.body.localToWorld(new V3(a.s * 0.17, 0.52, 0)), ph = this.t + (a.s > 0 ? Math.PI : 0), F = new V3(-Math.sin(yaw), 0, -Math.cos(yaw)), h = sh.clone().addScaledVector(F, 0.2 + Math.sin(ph) * 0.38); h.y = groundAt(h.x, h.z) + 0.05 + Math.max(0, Math.cos(ph)) * 0.22; const e = elbow(sh, h, 0.36, new V3(a.s, 0.2, 0).addScaledVector(F, -0.8)); span(a.up, sh, e); span(a.low, e, h); } }
}
