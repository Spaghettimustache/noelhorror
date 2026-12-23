// ===== NOEL. Stick legs that can grow, arms down to the floor, ribs, wet black hair, and red bulbs in his antlers. His face is a mask:
// when he comes for you the jaw drops off it, the eyes push out of the holes, and there are more teeth further down.
// Everything he does is posed here in code: feet that plant and step, hands that run on the ground too, a head that never stops looking at you.
import * as THREE from '../vendor/three.module.min.js';
import { V3, Q, UP, clamp, lerp, smooth, damp, deltaAngle, rng, rand, lookBasis } from './util.js';
import { mat, finish, canvas } from './gfx.js';
import { Buf, M, tube, blob } from './build.js';
import { groundAt } from './forest.js';

const FW = 0.23, mouthY = x => -0.135 + 2.3 * x * x, topY = x => 0.335 * Math.sqrt(Math.max(0, 1 - (x / FW) ** 2)), botY = x => Math.min(mouthY(x) - 0.002, -0.325 * Math.sqrt(Math.max(0, 1 - (x / FW) ** 2)));
const bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
const faceZ = (x, y) => { const s = Math.abs(x); return -0.17 * Math.sqrt(Math.max(0, 1 - 0.85 * (x / FW) ** 2 - 0.6 * (y / 0.335) ** 2)) + 0.085 * bump(s, y, 0.09, 0.075, 0.055, 0.062) - 0.018 * bump(s, y, 0.085, 0.165, 0.08, 0.03) - 0.032 * bump(x, y, 0, -0.005, 0.022, 0.06) - 0.022 * bump(s, y, 0.125, -0.045, 0.05, 0.05); };
function faceTexture() {
  const r = rng(99);
  return finish(canvas(168, 238, (g, W, H) => {
    const X = x => (x + 0.24) / 0.48 * W, Y = y => H - (y + 0.34) / 0.68 * H;
    const Z = W / 120, blot = (x, y, a, b, c, k = 1) => { const q = g.createRadialGradient(0, 0, a, 0, 0, b); q.addColorStop(0, `rgba(${c},${k})`); q.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(X(x), Y(y)); g.scale(0.75, 1.25); g.fillStyle = q; g.fillRect(-W, -H, W * 2, H * 2); g.restore(); };
    g.fillStyle = '#cfc8b6'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.66 ? '62,52,46' : '246,240,226'},${r() * 0.18})`; g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 3); }
    for (const s of [-1, 1]) {   // cheeks that have fallen in, holes for eyes, and what ran out of them
      blot(s * 0.15, -0.07, 2, 26 * Z, '38,26,26', 0.75); blot(s * 0.05, 0.25, 1, 22 * Z, '70,56,52', 0.35);
      g.strokeStyle = 'rgba(64,38,58,.5)'; for (let i = 0; i < 9; i++) { let x = X(s * 0.09), y = Y(0.075), a = r() * 6.28; x += Math.cos(a) * 20 * Z; y += Math.sin(a) * 20 * Z; g.lineWidth = 0.8 + r(); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 1.1; g.lineTo(x += Math.cos(a) * 7, y += Math.sin(a) * 7); } g.stroke(); }
      const q = g.createRadialGradient(X(s * 0.09), Y(0.075), 11 * Z, X(s * 0.09), Y(0.075), 25 * Z); q.addColorStop(0, 'rgba(6,3,4,1)'); q.addColorStop(0.4, 'rgba(26,5,6,.97)'); q.addColorStop(0.62, 'rgba(70,12,12,.6)'); q.addColorStop(1, 'rgba(40,16,16,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 10; i++) { let x = X(s * 0.09) + (r() - 0.5) * 24 * Z, y = Y(0.05); g.strokeStyle = `rgba(${r() < 0.5 ? '58,6,6' : '12,4,5'},${0.55 + r() * 0.45})`; g.lineWidth = 1 + r() * 3.4; g.beginPath(); g.moveTo(x, y); for (let k = 0, n = 4 + r() * 12; k < n; k++) g.lineTo(x += (r() - 0.5) * 2.4, y += (4 + r() * 5) * Z); g.stroke(); }
    }
    for (let i = 0; i < 260; i++) { const x = (r() - 0.5) * 0.43, y = mouthY(x) + (r() - 0.5) * (r() - 0.2) * 0.12; g.fillStyle = `rgba(${r() < 0.6 ? '86,10,10' : '30,6,7'},${0.2 + r() * 0.5})`; g.fillRect(X(x), Y(y), 2 + r() * 4, 2 + r() * 9); }   // it has been eating
    g.strokeStyle = 'rgba(24,14,12,.9)'; for (let i = 0; i < 9; i++) { let x = r() * W, y = r() < 0.6 ? r() * 30 : r() * H, a = r() * 6.28; g.lineWidth = 0.7 + r() * 0.8; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 1.3; g.lineTo(x += Math.cos(a) * 7, y += Math.sin(a) * 7); } g.stroke(); }
    g.strokeStyle = '#120608'; g.lineWidth = 6; g.beginPath(); for (let i = -20; i <= 20; i++) { const x = i / 20 * 0.222; g[i === -20 ? 'moveTo' : 'lineTo'](X(x), Y(mouthY(x))); } g.stroke();
    for (let i = -11; i <= 11; i++) { const x = i / 11 * 0.19, y = Y(mouthY(x)); g.lineWidth = 1; g.beginPath(); g.moveTo(X(x), y - 8); g.lineTo(X(x) + r() * 3 - 1.5, y + 8); g.stroke(); }   // stitched shut (it isn't)
    g.fillStyle = 'rgba(8,4,5,.9)'; for (const s of [-1, 1]) g.fillRect(X(s * 0.016) - 2, Y(-0.03), 4, 9);
  }), false);
}
function eyeTexture() {   // far too wide open
  const r = rng(17); return finish(canvas(64, 64, (g, W) => {
    g.fillStyle = '#e9e2cf'; g.fillRect(0, 0, W, W); const q = g.createRadialGradient(32, 32, 12, 32, 32, 32); q.addColorStop(0, 'rgba(150,20,16,0)'); q.addColorStop(1, 'rgba(120,10,10,.95)'); g.fillStyle = q; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 26; i++) { let a = r() * 6.28, x = 32 + Math.cos(a) * 31, y = 32 + Math.sin(a) * 31; a += Math.PI; g.strokeStyle = `rgba(150,14,12,${0.5 + r() * 0.5})`; g.lineWidth = 0.6 + r(); g.beginPath(); g.moveTo(x, y); for (let k = 0, n = 2 + r() * 4; k < n; k++) { a += (r() - 0.5); g.lineTo(x += Math.cos(a) * 4.5, y += Math.sin(a) * 4.5); } g.stroke(); }
    for (const [R, c] of [[9, '#8d8a78'], [7.5, '#c9c7b4'], [4, '#050303']]) { g.fillStyle = c; g.beginPath(); g.arc(32, 32, R, 0, 7); g.fill(); }
  }), false);
}
const uvF = p => [(p.x + 0.24) / 0.48, (p.y + 0.34) / 0.68];
function facePart(y0, y1, rows, pivot = new V3()) {
  const b = new Buf(), n = 16, at = (i, j) => { const x = Math.sin((i / n * 2 - 1) * 1.5) / Math.sin(1.5) * FW * 0.985, y = lerp(y0(x), y1(x), j / rows); return new V3(x, y, faceZ(x, y)); };
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const q = [at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1)]; const w = q.map(uvF); q.forEach(p => p.sub(pivot)); b.quad(...q, ...w); }
  return b.geometry();
}
function seg(r0, r1, sides, seed, uv = 1) { const b = new Buf(); tube(b, [new V3(0, 0, 0), new V3(0, -0.34, 0), new V3(0, -0.68, 0), new V3(0, -1, 0)], [r0, lerp(r0, r1, 0.2) * 1.12, lerp(r0, r1, 0.7) * 0.92, r1], sides, { jag: 0.35, seed, uv: [1, uv] }); return b.geometry(); }
const TAU = Math.PI * 2, HINGE = new V3(0, -0.02, 0.05), DOWNV = new V3(0, -1, 0), FWD = new V3(0, 0, -1);
let shared = null;
function parts(T) {
  if (shared) return shared; const fur = mat({ map: T.fur, vcol: true }), bone = mat({ map: T.bark, vcol: true, color: [0.8, 0.72, 0.66] });
  const torso = new Buf(); tube(torso, [new V3(0, -0.12, 0), new V3(0, 0.1, 0.02), new V3(0, 0.45, 0.07), new V3(0, 0.86, 0.05), new V3(0, 1.12, -0.02), new V3(0, 1.36, -0.12)], [0.1, 0.17, 0.2, 0.34, 0.27, 0.09], 8, { jag: 0.4, seed: 12, uv: [2, 1] });
  const r = rng(5); for (let i = 0; i < 26; i++) { const a = r() * 6.28, h = 0.15 + r() * 0.95, R = 0.17 + 0.17 * smooth(0.1, 0.85, h), x = Math.cos(a) * R, z = Math.sin(a) * R + 0.05, l = 0.25 + r() * 0.5, w = 0.04 + r() * 0.05, t = new V3(-Math.sin(a) * w, 0, Math.cos(a) * w), p = new V3(x, h, z), q = p.clone().add(new V3(Math.cos(a) * 0.07, -l, Math.sin(a) * 0.07)); torso.tri(p.clone().add(t), p.clone().sub(t), q, [0, 1], [1, 1], [0.5, 0]); torso.tri(p.clone().sub(t), p.clone().add(t), q, [0, 1], [1, 1], [0.5, 0]); }
  const skull = new Buf(); blob(skull, M(0, 0.02, 0.1), 0.245, 0.33, 0.175, 2, { jag: 0.2, seed: 8, uv: 2, col: [0.55, 0.5, 0.5] });
  const bones = new Buf(), rib = [0.66, 0.59, 0.47], thick = y => y < 0.86 ? lerp(0.2, 0.34, clamp((y - 0.45) / 0.41)) : lerp(0.34, 0.27, clamp((y - 0.86) / 0.26)), back = y => y < 0.86 ? 0.06 : lerp(0.05, -0.02, clamp((y - 0.86) / 0.26));   // ribs, a breastbone, and a spine that's come through
  for (let j = 0; j < 7; j++) for (const s of [-1, 1]) { const y = 0.46 + j * 0.095, pts = [6, 30, 58, 86, 112].map((d, i) => { const a = d / 57.3, R = thick(y) * 1.0 + 0.012; return new V3(s * Math.sin(a) * R, y - 0.05 + [0, -0.035, -0.02, 0.03, 0.075][i], back(y) - Math.cos(a) * R); }); tube(bones, pts, [0.013, 0.019, 0.02, 0.016, 0.006], 5, { jag: 0.35, seed: 30 + j, col: rib, col2: [0.5, 0.42, 0.34] }); }
  tube(bones, [0.44, 0.7, 0.95, 1.1].map(y => new V3(0, y, back(y) - thick(y) - 0.016)), [0.008, 0.026, 0.03, 0.018], 5, { jag: 0.4, seed: 44, col: rib }); for (let j = 0; j < 9; j++) { const y = 0.25 + j * 0.115, z = back(y) + (y < 0.45 ? 0.18 : thick(y)) - 0.03; tube(bones, [new V3(0, y, z), new V3(0, y - 0.03, z + 0.1 + 0.06 * Math.sin(j / 8 * 3.1))], [0.034, 0.003], 4, { col: rib, col2: [0.75, 0.68, 0.55] }); }
  const hair = new Buf(), hr = rng(71), wet = [0.2, 0.17, 0.18]; for (let i = 0; i < 46; i++) { const front = i > 42, a = front ? 0 : (i / 42 - 0.5) * 4.3, x = front ? [-0.11, 0.035, 0.15][i - 43] : Math.sin(a) * 0.235, z = front ? -0.17 : Math.cos(a) * 0.225 + 0.09, top = front ? 0.31 : 0.2 + hr() * 0.1, l = front ? 0.36 + hr() * 0.25 : 0.62 + hr() * 0.55, w = front ? 0.006 : 0.016 + hr() * 0.02, tx = Math.cos(a) * w, tz = -Math.sin(a) * w; let p = new V3(x * 0.8, top, z * (front ? 1 : 0.8)); for (let k = 1; k <= 4; k++) { const u = k / 4, q = new V3(x * (1 + 0.16 * Math.sin(u * 3)) + (hr() - 0.5) * 0.05 * u, top - l * u, (front ? z - 0.02 * Math.sin(u * 3) : z * 1.06) + (hr() - 0.5) * 0.04 * u), A = 1 - (k - 1) / 4.2, B = 1 - k / 4.2; hair.quad(new V3(p.x - tx * A, p.y, p.z - tz * A), new V3(p.x + tx * A, p.y, p.z + tz * A), new V3(q.x + tx * B, q.y, q.z + tz * B), new V3(q.x - tx * B, q.y, q.z - tz * B), [0, u], [0.2, u], [0.2, u + 0.25], [0, u + 0.25], wet); p = q; } }
  const gullet = new Buf(), ringN = [[15, 0.128, 0.052, -0.035, 0.013], [11, 0.082, 0.03, 0.0, 0.009]]; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, b = (i + 1) / 14 * TAU, R = 0.145; gullet.tri(new V3(0, 0, 0.02), new V3(Math.cos(b) * R, Math.sin(b) * R, 0.012), new V3(Math.cos(a) * R, Math.sin(a) * R, 0.012), [0, 0], [0, 0], [0, 0], [0.01, 0, 0], [0.32, 0.03, 0.03], [0.32, 0.03, 0.03]); }   // further down: teeth all the way round
  for (const [n, R0, R1, z, w] of ringN) for (let i = 0; i < n; i++) { const a = (i + (n === 11 ? 0.5 : 0)) / n * TAU + hr() * 0.12, k = 0.85 + hr() * 0.3; tube(gullet, [new V3(Math.cos(a) * R0, Math.sin(a) * R0, 0.015), new V3(Math.cos(a) * lerp(R0, R1, 0.6 * k), Math.sin(a) * lerp(R0, R1, 0.6 * k), z - 0.012), new V3(Math.cos(a) * R1 * (2 - k), Math.sin(a) * R1 * (2 - k), z)], [w, w * 0.75, 0.001], 4, { col: [0.42, 0.1, 0.07], col2: [0.9, 0.82, 0.6] }); }
  const eye = new THREE.SphereGeometry(1, 14, 10), ep = eye.attributes.position, eu = eye.attributes.uv; for (let i = 0; i < ep.count; i++) { const k = ep.getZ(i) < 0 ? 0.5 : 0.5 / Math.max(0.01, Math.hypot(ep.getX(i), ep.getY(i))); eu.setXY(i, 0.5 + ep.getX(i) * k, 0.5 + ep.getY(i) * k); }
  const strand = new Buf(); tube(strand, [new V3(0, 0, 0), new V3(0, -0.5, 0), new V3(0, -1, 0)], [0.009, 0.0025, 0.008], 4, { col: [0.36, 0.03, 0.03], col2: [0.5, 0.07, 0.06], caps: false });
  const teeth = (up) => { const b = new Buf(), q = rng(up ? 3 : 4); for (const row of [0, 1]) for (let i = -11; i <= 11; i++) { if (q() < 0.1) continue; const x = (i + row * 0.5) / 11.5 * 0.186 + (q() - 0.5) * 0.008, y = mouthY(x) + (up ? 0.014 : -0.014), l = (0.05 + q() * 0.085) * (1 - Math.abs(i) / 15) * (row ? 0.7 : 1), p = new V3(x, y, faceZ(x, y) + 0.014 + row * 0.03), e = p.clone().add(new V3((q() - 0.5) * 0.03, up ? -l : l, (q() - 0.6) * 0.02)); if (!up) { p.sub(HINGE); e.sub(HINGE); } tube(b, [p, p.clone().lerp(e, 0.45).add(new V3(0, 0, -0.004)), e], [0.0105, 0.0078, 0.0008], 4, { col: [0.5, 0.2, 0.13], col2: [0.93, 0.86, 0.64] }); } return b.geometry(); };
  const ant = new Buf(), bulbs = new Buf(), spots = []; for (const s of [-1, 1]) { const a = [new V3(s * 0.1, 0.27, 0.06), new V3(s * 0.26, 0.5, 0.12), new V3(s * 0.5, 0.72, 0.1), new V3(s * 0.62, 1.08, 0.02), new V3(s * 0.54, 1.36, -0.08)]; tube(ant, a, [0.036, 0.032, 0.026, 0.019, 0.005], 5, { jag: 0.3, seed: 6 });
    for (const [i, x, y, z] of [[1, 0.02, 0.32, -0.16], [2, 0.3, 0.2, -0.1], [2, -0.06, 0.36, 0.1], [3, 0.26, 0.2, -0.12], [3, -0.2, 0.22, -0.06]]) { const e = a[i].clone().add(new V3(s * x, y, z)); tube(ant, [a[i], a[i].clone().lerp(e, 0.5).add(new V3(0, -0.03, 0)), e], [0.022, 0.014, 0.003], 4, { jag: 0.3, seed: i }); spots.push(e.clone().add(new V3(0, -0.05, 0)), a[i].clone().lerp(e, 0.45).add(new V3(0, -0.06, 0))); }
    for (let i = 1; i < 5; i++) spots.push(a[i].clone().add(new V3(0, -0.05, -0.02))); }
  for (const p of spots) blob(bulbs, M(p.x, p.y, p.z), 0.026, 0.036, 0.026, 0);
  const claw = s => { const b = new Buf(); blob(b, M(0, -0.06, 0), 0.055, 0.1, 0.04, 1, { jag: 0.3, seed: 2 }); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.034, l = 0.54 - Math.abs(i - 1.4) * 0.05; tube(b, [new V3(x, -0.12, 0), new V3(x * 2.2, -0.12 - l * 0.45, -0.035), new V3(x * 2.4, -0.12 - l * 0.8, -0.02), new V3(x * 2.1, -0.12 - l, 0.045)], [0.017, 0.014, 0.011, 0.002], 4, { jag: 0.3, seed: i }); } tube(b, [new V3(s * 0.05, -0.05, 0), new V3(s * 0.13, -0.17, -0.05), new V3(s * 0.12, -0.3, -0.06)], [0.017, 0.012, 0.002], 4); return b.geometry(); };
  const maw = new Buf(), gum = [0.9, 0.12, 0.1]; blob(maw, M(0, -0.17, 0.02), 0.185, 0.24, 0.1, 1, { jag: 0.2, seed: 9, uv: 2, col: gum }); const chin = new Buf(); blob(chin, M(0, -0.2, -0.045), 0.165, 0.1, 0.075, 1, { jag: 0.2, seed: 10, uv: 2, col: gum });   // what's behind the face
  const pin = new Buf(); blob(pin, new THREE.Matrix4(), 1, 1, 1, 1);
  return shared = { fur, bone, face: mat({ map: faceTexture(), smooth: true, double: true }), tooth: mat({ vcol: true }), torso: torso.geometry(), skull: skull.geometry(), upper: facePart(mouthY, topY, 11), jaw: facePart(botY, mouthY, 6, HINGE), teethUp: teeth(true), teethLow: teeth(false), antlers: ant.geometry(), bulbs: bulbs.geometry(), pin: pin.geometry(), maw: maw.geometry(), chin: chin.geometry(), bones: bones.geometry(), hair: hair.geometry(), gullet: gullet.geometry(), eye, strand: strand.geometry(), hairM: mat({ map: T.fur, vcol: true, double: true }), eyeM: mat({ map: eyeTexture(), smooth: true, keep: true, emit: 0.42, fogK: 0.7 }), claw: [claw(1), claw(-1)],
    limb: [seg(0.075, 0.05, 6, 21, 2), seg(0.05, 0.032, 6, 22, 2), seg(0.06, 0.042, 6, 23, 1.2), seg(0.042, 0.028, 6, 24, 1.2)], glow: T.glow };
}
export class Noel {
  constructor(scene, T) {
    const P = parts(T), add = (g, m, to = this.root) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; to.add(o); return o; };
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    this.torso = add(P.torso, P.fur); add(P.bones, P.tooth, this.torso); this.head = new THREE.Group(); this.root.add(this.head); this.bulbM = mat({ keep: true, color: [2.2, 0.1, 0.06], emit: 1, fogK: 0.4 }); this.eyeM = mat({ keep: true, color: [1.7, 1.65, 1.5], emit: 1, fogK: 0.4 });
    add(P.skull, P.fur, this.head); add(P.upper, P.face, this.head); add(P.teethUp, P.tooth, this.head); add(P.antlers, P.bone, this.head); add(P.bulbs, this.bulbM, this.head);
    this.jawG = new THREE.Group(); this.jawG.position.copy(HINGE); this.head.add(this.jawG); add(P.jaw, P.face, this.jawG); add(P.chin, P.fur, this.jawG); this.maw = add(P.maw, P.fur, this.head); add(P.teethLow, P.tooth, this.jawG);
    this.eyes = [-1, 1].map(s => { const e = add(P.pin, this.eyeM, this.head); e.position.set(s * 0.09, 0.075, -0.088); e.scale.setScalar(0.013); return e; }); this.balls = [-1, 1].map(s => { const e = add(P.eye, P.eyeM, this.head); e.position.set(s * 0.09, 0.075, -0.07); e.visible = false; return e; });
    this.hair = add(P.hair, P.hairM, this.head); this.throat = add(P.gullet, P.tooth, this.head); this.strands = [-0.172, -0.12, -0.045, 0.085, 0.14, 0.18].map((x, i) => { const m = add(P.strand, P.tooth, this.head), y = mouthY(x); m.userData = { a: new V3(x, y + 0.01, faceZ(x, y) + 0.02), b: new V3(x * (0.86 + (i % 3) * 0.06) + 0.012 * (i % 2), y - 0.02, faceZ(x, y) + 0.025).sub(HINGE) }; return m; });
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat({ keep: true, map: P.glow, color: [1, 0.06, 0.03], emit: 1, blend: true, add: true, fogK: 0.3, opacity: 0.55 })); this.halo.frustumCulled = false; this.root.add(this.halo);
    this.legs = [-1, 1].map(s => ({ s, up: add(P.limb[0], P.fur), low: add(P.limb[1], P.fur), foot: new V3(), from: new V3(), to: new V3(), t: 1, dur: 0.4 }));
    this.arms = [-1, 1].map((s, i) => ({ s, foot: new V3(), from: new V3(), to: new V3(), t: 1, dur: 0.3, up: add(P.limb[2], P.fur), low: add(P.limb[3], P.fur), claw: add(P.claw[i], P.fur), hand: new V3(), fresh: true }));
    this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.legH = 1.95; this.legGoal = 1.95; this.lean = 0.12; this.leanGoal = 0.12; this.jaw = 0; this.jawGoal = 0; this.reach = 0; this.reachGoal = 0; this.shake = 0; this.tilt = 0; this.tiltGoal = 0; this.nextTwitch = 0; this.t = rand(99); this.hang = null; this.headAt = null; this.bulbs = 1; this.onStep = null; this.crawl = 0; this.aim = null; this.jt = 0; this.jp = new V3(); this.jr = 0; this.eyeQ = [new Q(), new Q()]; this.lookQ = new Q(); this.freshHead = true; this.dive = 0; this.roll = 0; this.grips = null;   // (dive: flying at you, body stretched out behind. roll: leaning out sideways. grips: [{ at, to }, …] where each hand is holding on, and which way its fingers go)
  }
  get visible() { return this.root.visible; }
  headPos() { return this.head.position.clone(); }
  hide() { this.root.visible = false; this.hang = null; this.headAt = null; this.aim = null; this.dive = 0; this.roll = 0; this.grips = null; }
  show(x, z, yaw) { this.pos.set(x, groundAt(x, z), z); this.vel.set(0, 0, 0); this.yaw = yaw; this.hang = null; this.headAt = null; this.aim = null; this.legH = this.legGoal = 1.95; this.jaw = this.jawGoal = 0; this.reach = this.reachGoal = 0; this.shake = 0; this.lean = this.leanGoal = 0.12; this.root.visible = true; this.freshHead = true; this.crawl = 0; this.dive = 0; this.roll = 0; this.grips = null; for (const a of this.arms) { a.fresh = true; a.t = 1; a.foot.set(x, groundAt(x, z), z); } for (const l of this.legs) { l.t = 1; l.foot.set(x + Math.cos(yaw) * l.s * 0.27, 0, z - Math.sin(yaw) * l.s * 0.27); l.foot.y = groundAt(l.foot.x, l.foot.z); } }
  update(dt, look, camPos) {
    if (!this.root.visible) return; this.t += dt; const t = this.t;
    this.legH = damp(this.legH, this.legGoal, 2.5, dt); this.lean = damp(this.lean, this.leanGoal, 5, dt); this.jaw = damp(this.jaw, this.jawGoal, 22, dt); this.reach = damp(this.reach, this.reachGoal, 9, dt);
    const F = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), R = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), speed = Math.hypot(this.vel.x, this.vel.z), bq = new Q(), hip = new V3();
    this.crawl = damp(this.crawl, speed > 1.5 && this.reachGoal < 0.5 && this.legGoal < 2.4 && !this.hang && !this.headAt ? 1 : 0, 4, dt); const c = this.crawl, tall = lerp(this.legH, 0.82, c), D = this.headAt ? this.dive : 0;   // after you, he runs on his hands as well
    bq.setFromEuler(new THREE.Euler(-lerp(lerp(this.lean, 1.4, c), 1.25, D), this.yaw, Math.sin(t * 0.9) * (this.grips ? 0.015 : 0.05) + Math.sin(t * speed * 1.7) * 0.16 * c + this.roll, 'YXZ'));
    if (this.headAt) hip.copy(this.headAt).addScaledVector(F, lerp(-0.78, -1.35, D)).add(new V3(0, lerp(-1.78, -0.55, D), 0));   // (a face put right where we want it: the body follows)
    else if (this.hang) { hip.copy(this.hang).add(new V3(0, 1.62, 0)); bq.setFromEuler(new THREE.Euler(Math.PI + Math.sin(t * 2) * 0.06, this.yaw + Math.PI, Math.sin(t * 1.4) * 0.06, 'YXZ')); }
    else hip.set(this.pos.x, groundAt(this.pos.x, this.pos.z) + tall + Math.abs(Math.sin(t * speed * 1.6)) * 0.07 * Math.min(1, speed) + Math.sin(t * 1.3) * 0.02, this.pos.z);
    this.torso.position.copy(hip); this.torso.quaternion.copy(bq); const loc = (x, y, z) => new V3(x, y, z).applyQuaternion(bq).add(hip);
    // the head: it looks at you; now and then it snaps to a new tilt
    if (t > this.nextTwitch) { this.nextTwitch = t + rand(0.5, 3.4); this.tiltGoal = Math.random() < 0.22 ? 1.35 * (Math.random() < 0.5 ? -1 : 1) : rand(-0.75, 0.75) * (Math.random() < 0.6 ? 1 : 0.2); }   // (now and then: right over on its side)
    this.tilt = damp(this.tilt, this.tiltGoal, 16, dt); const hp = this.headAt ? this.headAt.clone() : loc(0, 1.52, -0.16); if (this.shake) { if (t > this.jt) { this.jt = t + rand(0.035, 0.085); this.jp.set(rand(-1, 1), rand(-1, 1), rand(-0.6, 0.6)); this.jr = rand(-1, 1) * (Math.random() < 0.25 ? 2.4 : 1); } hp.addScaledVector(this.jp, this.shake * 0.04); }   // it doesn't shake, it jerks: from one place to the next
    this.head.position.copy(hp); const d = this.aim ? this.aim.clone() : look.clone().sub(hp); if (d.lengthSq() < 1e-4) d.copy(F); d.normalize(); const q = lookBasis(d, this.hang ? DOWNV : UP).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), this.tilt * (this.headAt || this.hang ? 0.4 : 1) + this.jr * this.shake * 0.13));
    if (this.freshHead || this.shake) { this.lookQ.copy(q); this.freshHead = false; } else this.lookQ.slerp(q, 1 - Math.exp(-7 * dt)); this.head.quaternion.copy(this.lookQ);
    const J = this.jaw, open = smooth(0.15, 0.75, J), far = camPos ? camPos.distanceTo(hp) : 3; this.jawG.rotation.x = -J * 0.5; this.jawG.rotation.z = Math.sin(t * 31) * 0.03 * this.shake; this.jawG.position.set(HINGE.x, HINGE.y - J * 0.27, HINGE.z - J * 0.03); this.jawG.updateMatrix(); this.maw.scale.set(1, 1 + J * 0.55, 1);
    const pin = 0.012 + Math.min(0.02, far * 0.0009) + (Math.random() < 0.02 ? 0.01 : 0); for (const e of this.eyes) { e.visible = open < 0.4; e.scale.setScalar(pin); }   // two points of light, from a long way off
    if (t > (this.eyeT || 0)) { this.eyeT = t + rand(0.05, 0.3); for (const q of this.eyeQ) q.setFromEuler(new THREE.Euler(rand(-0.1, 0.1), rand(-0.1, 0.1), 0)); } const seen = open > 0.05 ? look.clone().sub(hp).applyQuaternion(this.lookQ.clone().invert()) : null; this.balls.forEach((e, i) => { e.visible = open > 0.05; e.scale.setScalar(open * (i ? 0.052 : 0.06)); e.position.z = lerp(-0.03, -0.09, open); if (seen) { const v = seen.clone().sub(e.position).normalize(); v.z = Math.min(v.z, -0.6); e.quaternion.setFromUnitVectors(FWD, v.normalize()).multiply(this.eyeQ[i]); } });   // (they're on you, whichever way his head goes)
    this.throat.visible = open > 0.05; this.throat.position.set(0, -0.2 - J * 0.16, -0.1); this.throat.scale.set(open, open * (0.8 + 0.35 * J), 1); this.throat.rotation.z = t * 0.9; for (const m of this.strands) { m.visible = open > 0.05; if (m.visible) this.stretch(m, m.userData.a, m.userData.b.clone().applyMatrix4(this.jawG.matrix)); } this.hair.scale.y = this.hang ? -1 : 1; this.hair.position.y = this.hang ? 0.42 : 0;
    const flick = this.bulbs * (0.82 + 0.18 * Math.sin(t * 9) * Math.sin(t * 2.3)); this.bulbM.uniforms.uColor.value.setRGB(2.2 * flick, 0.12 * flick, 0.07 * flick);
    this.halo.position.copy(hp).add(new V3(0, this.hang ? -0.75 : 0.75, 0)); if (camPos) this.halo.lookAt(camPos); this.halo.scale.setScalar(3.2); this.halo.visible = !this.headAt; this.halo.material.uniforms.uOpacity.value = 0.5 * flick;
    // legs
    for (const l of this.legs) {
      const other = this.legs[l.s < 0 ? 1 : 0], hj = loc(l.s * 0.11, 0, 0);
      if (this.hang) l.foot.copy(hip).add(new V3(l.s * 0.35, 2.6, 0.1)); else if (this.headAt) l.foot.copy(hip).add(new V3(l.s * 0.2, lerp(-2, -0.45, D), 0)).addScaledVector(F, lerp(-0.6, -1.7, D));
      else {
        const home = this.pos.clone().addScaledVector(R, l.s * (this.grips ? 0.08 : 0.27 + (this.legH - 1.95) * 0.12 + c * 0.2)).addScaledVector(F, -0.25 * c).addScaledVector(this.vel, 0.12); this.step(l, other, home, speed, dt);
      }
      this.limb(l.up, l.low, hj, l.foot, Math.max(tall * 0.58, 1.05), F.clone().multiplyScalar(this.hang ? 1 : -1).addScaledVector(R, l.s * (this.grips ? 0 : 0.35 + c * 0.9)).add(new V3(0, c, 0)), 0.5);
    }
    // arms: hanging and swaying, or out for you
    for (const a of this.arms) {
      const hold = this.grips && this.grips[a.s < 0 ? 0 : 1]; if (hold) { const sh = loc(a.s * 0.2, 1.02, 0.05); a.fresh = false; a.hand.copy(hold.at); this.limb(a.up, a.low, sh, a.hand, Math.max(0.62, sh.distanceTo(a.hand) * 0.51), F.clone().negate().add(new V3(0, -0.4, 0)), 0.5); const y = hold.to.clone().normalize().negate(), x = UP.clone().addScaledVector(y, -y.y).normalize().multiplyScalar(-a.s); a.claw.position.copy(a.hand); a.claw.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); continue; }
      const sh = loc(a.s * 0.27, 1.05, 0); const rest = this.hang ? sh.clone().add(new V3(a.s * 0.12, -1.7, 0)).addScaledVector(F, 0.35) : sh.clone().addScaledVector(R, a.s * (0.16 + Math.sin(t * 1.1 + a.s) * 0.05)).addScaledVector(F, 0.14 + Math.sin(t * (1.2 + speed * 1.7) + a.s * 1.57) * (0.08 + speed * 0.1)).add(new V3(0, -1.95, 0));
      const grab = look.clone().addScaledVector(R, a.s * (this.headAt ? 0.42 : 0.28)).add(new V3(0, this.headAt ? -0.1 : 0.05, 0)), want = rest.lerp(grab, this.reach); if (c > 0.02) { const home = this.pos.clone().addScaledVector(F, 1.5).addScaledVector(R, a.s * 0.5).addScaledVector(this.vel, 0.1); this.step(a, this.arms[a.s < 0 ? 1 : 0], home, speed, dt); want.lerp(a.foot.clone().add(new V3(0, 0.12, 0)), c); } const v = want.clone().sub(sh); if (v.length() > 2.15) want.copy(sh).add(v.setLength(2.15));
      if (a.fresh) { a.hand.copy(want); a.fresh = false; } else a.hand.lerp(want, 1 - Math.exp(-(this.headAt || this.hang || c > 0.5 ? 40 : 11) * dt));
      this.limb(a.up, a.low, sh, a.hand, 1.1, F.clone().multiplyScalar(-1).addScaledVector(R, a.s * 0.9).add(new V3(0, 0.3 * this.reach + 1.3 * c, 0)), 0.5); a.claw.position.copy(a.hand); a.claw.quaternion.copy(a.low.quaternion);
    }
  }
  step(l, other, home, speed, dt) {   // a foot (or a hand) stays where it is until it's been left behind
    home.y = groundAt(home.x, home.z);
    if (l.t < 1) { l.t = Math.min(1, l.t + dt / l.dur); l.to.lerp(home.clone().addScaledVector(this.vel, 0.14), 0.25); l.foot.lerpVectors(l.from, l.to, smooth(0, 1, l.t)); l.foot.y += Math.sin(l.t * Math.PI) * (0.3 + speed * 0.05); if (l.t >= 1) { l.foot.y = groundAt(l.foot.x, l.foot.z); if (this.onStep) this.onStep(l.foot, speed); } }
    else if (Math.hypot(home.x - l.foot.x, home.z - l.foot.z) > 0.28 + speed * 0.13 && other.t > 0.45) { l.t = 0; l.from.copy(l.foot); l.to.copy(home); l.dur = clamp(0.46 - speed * 0.065, 0.13, 0.46); }
  }
  stretch(m, a, b) { const v = b.clone().sub(a), l = v.length() || 1e-4; m.position.copy(a); m.quaternion.setFromUnitVectors(DOWNV, v.divideScalar(l)); m.scale.set(1, l, 1); }
  limb(up, low, a, b, half, pole) {
    const d = b.clone().sub(a), L = d.length() || 1e-4, bend = Math.sqrt(Math.max(0, half * half - L * L / 4)), p = pole.clone().addScaledVector(d, -pole.dot(d) / (L * L)).normalize(), k = a.clone().addScaledVector(d, 0.5).addScaledVector(p, bend);
    this.stretch(up, a, k); this.stretch(low, k, b);
  }
}
