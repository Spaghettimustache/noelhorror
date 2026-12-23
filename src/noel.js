// ===== NOEL. Stick legs that can grow, arms down to the floor, a cracked porcelain face that opens, and red bulbs in his antlers.
// Everything he does is posed here in code: feet that plant and step, a head that never stops looking at you.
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
  return finish(canvas(120, 170, (g, W, H) => {
    const X = x => (x + 0.24) / 0.48 * W, Y = y => H - (y + 0.34) / 0.68 * H;
    g.fillStyle = '#d9d2bf'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '70,60,48' : '250,246,232'},${r() * 0.16})`; g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 3); }
    for (const s of [-1, 1]) {   // doll's cheeks, black sockets, and what ran out of them
      let q = g.createRadialGradient(X(s * 0.135), Y(-0.03), 1, X(s * 0.135), Y(-0.03), 15); q.addColorStop(0, 'rgba(150,32,26,.6)'); q.addColorStop(1, 'rgba(150,32,26,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
      q = g.createRadialGradient(X(s * 0.09), Y(0.075), 7, X(s * 0.09), Y(0.075), 22); q.addColorStop(0, 'rgba(8,5,6,1)'); q.addColorStop(0.45, 'rgba(12,7,8,.96)'); q.addColorStop(1, 'rgba(20,10,10,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 7; i++) { let x = X(s * 0.09) + (r() - 0.5) * 20, y = Y(0.05); g.strokeStyle = `rgba(10,5,6,${0.5 + r() * 0.5})`; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, y); for (let k = 0, n = 3 + r() * 9; k < n; k++) g.lineTo(x += (r() - 0.5) * 2.4, y += 4 + r() * 5); g.stroke(); }
    }
    g.strokeStyle = 'rgba(24,14,12,.9)'; for (let i = 0; i < 9; i++) { let x = r() * W, y = r() < 0.6 ? r() * 30 : r() * H, a = r() * 6.28; g.lineWidth = 0.7 + r() * 0.8; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 1.3; g.lineTo(x += Math.cos(a) * 7, y += Math.sin(a) * 7); } g.stroke(); }
    g.strokeStyle = '#120608'; g.lineWidth = 4; g.beginPath(); for (let i = -20; i <= 20; i++) { const x = i / 20 * 0.205; g[i === -20 ? 'moveTo' : 'lineTo'](X(x), Y(mouthY(x))); } g.stroke();
    for (let i = -11; i <= 11; i++) { const x = i / 11 * 0.19, y = Y(mouthY(x)); g.lineWidth = 1; g.beginPath(); g.moveTo(X(x), y - 5); g.lineTo(X(x) + r() * 2 - 1, y + 5); g.stroke(); }   // stitched shut (it isn't)
    g.fillStyle = 'rgba(8,4,5,.9)'; for (const s of [-1, 1]) g.fillRect(X(s * 0.012) - 1, Y(-0.045), 2, 3);
  }), false);
}
const uvF = p => [(p.x + 0.24) / 0.48, (p.y + 0.34) / 0.68];
function facePart(y0, y1, rows, pivot = new V3()) {
  const b = new Buf(), n = 16, at = (i, j) => { const x = Math.sin((i / n * 2 - 1) * 1.5) / Math.sin(1.5) * FW * 0.985, y = lerp(y0(x), y1(x), j / rows); return new V3(x, y, faceZ(x, y)); };
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const q = [at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1)]; const w = q.map(uvF); q.forEach(p => p.sub(pivot)); b.quad(...q, ...w); }
  return b.geometry();
}
function seg(r0, r1, sides, seed, uv = 1) { const b = new Buf(); tube(b, [new V3(0, 0, 0), new V3(0, -0.34, 0), new V3(0, -0.68, 0), new V3(0, -1, 0)], [r0, lerp(r0, r1, 0.2) * 1.12, lerp(r0, r1, 0.7) * 0.92, r1], sides, { jag: 0.35, seed, uv: [1, uv] }); return b.geometry(); }
const HINGE = new V3(0, -0.02, 0.05), DOWNV = new V3(0, -1, 0);
let shared = null;
function parts(T) {
  if (shared) return shared; const fur = mat({ map: T.fur, vcol: true }), bone = mat({ map: T.bark, vcol: true, color: [0.8, 0.72, 0.66] });
  const torso = new Buf(); tube(torso, [new V3(0, -0.12, 0), new V3(0, 0.1, 0.02), new V3(0, 0.45, 0.07), new V3(0, 0.86, 0.05), new V3(0, 1.12, -0.02), new V3(0, 1.36, -0.12)], [0.1, 0.17, 0.2, 0.34, 0.27, 0.09], 8, { jag: 0.4, seed: 12, uv: [2, 1] });
  const r = rng(5); for (let i = 0; i < 26; i++) { const a = r() * 6.28, h = 0.15 + r() * 0.95, R = 0.17 + 0.17 * smooth(0.1, 0.85, h), x = Math.cos(a) * R, z = Math.sin(a) * R + 0.05, l = 0.25 + r() * 0.5, w = 0.04 + r() * 0.05, t = new V3(-Math.sin(a) * w, 0, Math.cos(a) * w), p = new V3(x, h, z), q = p.clone().add(new V3(Math.cos(a) * 0.07, -l, Math.sin(a) * 0.07)); torso.tri(p.clone().add(t), p.clone().sub(t), q, [0, 1], [1, 1], [0.5, 0]); torso.tri(p.clone().sub(t), p.clone().add(t), q, [0, 1], [1, 1], [0.5, 0]); }
  const skull = new Buf(); blob(skull, M(0, 0.02, 0.09), 0.245, 0.33, 0.24, 2, { jag: 0.2, seed: 8, uv: 2, col: [0.55, 0.5, 0.5] });
  const teeth = (up) => { const b = new Buf(), q = rng(up ? 3 : 4); for (let i = -9; i <= 9; i++) { const x = i / 9 * 0.175 + (q() - 0.5) * 0.006, y = mouthY(x) + (up ? 0.012 : -0.012), l = (0.055 + q() * 0.05) * (1 - Math.abs(i) / 13), p = new V3(x, y, faceZ(x, y) + 0.016), e = p.clone().add(new V3((q() - 0.5) * 0.012, up ? -l : l, 0.004)); if (!up) { p.sub(HINGE); e.sub(HINGE); } tube(b, [p, e], [0.0105, 0.001], 4, { col: [0.95, 0.88, 0.66] }); } return b.geometry(); };
  const ant = new Buf(), bulbs = new Buf(), spots = []; for (const s of [-1, 1]) { const a = [new V3(s * 0.1, 0.27, 0.06), new V3(s * 0.26, 0.5, 0.12), new V3(s * 0.5, 0.72, 0.1), new V3(s * 0.62, 1.08, 0.02), new V3(s * 0.54, 1.36, -0.08)]; tube(ant, a, [0.036, 0.032, 0.026, 0.019, 0.005], 5, { jag: 0.3, seed: 6 });
    for (const [i, x, y, z] of [[1, 0.02, 0.32, -0.16], [2, 0.3, 0.2, -0.1], [2, -0.06, 0.36, 0.1], [3, 0.26, 0.2, -0.12], [3, -0.2, 0.22, -0.06]]) { const e = a[i].clone().add(new V3(s * x, y, z)); tube(ant, [a[i], a[i].clone().lerp(e, 0.5).add(new V3(0, -0.03, 0)), e], [0.022, 0.014, 0.003], 4, { jag: 0.3, seed: i }); spots.push(e.clone().add(new V3(0, -0.05, 0)), a[i].clone().lerp(e, 0.45).add(new V3(0, -0.06, 0))); }
    for (let i = 1; i < 5; i++) spots.push(a[i].clone().add(new V3(0, -0.05, -0.02))); }
  for (const p of spots) blob(bulbs, M(p.x, p.y, p.z), 0.026, 0.036, 0.026, 0);
  const claw = s => { const b = new Buf(); blob(b, M(0, -0.06, 0), 0.055, 0.1, 0.04, 1, { jag: 0.3, seed: 2 }); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.034, l = 0.42 - Math.abs(i - 1.4) * 0.04; tube(b, [new V3(x, -0.12, 0), new V3(x * 2.2, -0.12 - l * 0.45, -0.035), new V3(x * 2.4, -0.12 - l * 0.8, -0.02), new V3(x * 2.1, -0.12 - l, 0.045)], [0.017, 0.014, 0.011, 0.002], 4, { jag: 0.3, seed: i }); } tube(b, [new V3(s * 0.05, -0.05, 0), new V3(s * 0.13, -0.17, -0.05), new V3(s * 0.12, -0.3, -0.06)], [0.017, 0.012, 0.002], 4); return b.geometry(); };
  const maw = new Buf(), gum = [0.9, 0.12, 0.1]; blob(maw, M(0, -0.17, 0.02), 0.185, 0.24, 0.1, 1, { jag: 0.2, seed: 9, uv: 2, col: gum }); const chin = new Buf(); blob(chin, M(0, -0.2, -0.045), 0.165, 0.1, 0.075, 1, { jag: 0.2, seed: 10, uv: 2, col: gum });   // what's behind the face
  const pin = new Buf(); blob(pin, new THREE.Matrix4(), 1, 1, 1, 1);
  return shared = { fur, bone, face: mat({ map: faceTexture(), smooth: true, double: true }), tooth: mat({ vcol: true }), torso: torso.geometry(), skull: skull.geometry(), upper: facePart(mouthY, topY, 11), jaw: facePart(botY, mouthY, 6, HINGE), teethUp: teeth(true), teethLow: teeth(false), antlers: ant.geometry(), bulbs: bulbs.geometry(), pin: pin.geometry(), maw: maw.geometry(), chin: chin.geometry(), claw: [claw(1), claw(-1)],
    limb: [seg(0.075, 0.05, 6, 21, 2), seg(0.05, 0.032, 6, 22, 2), seg(0.06, 0.042, 6, 23, 1.2), seg(0.042, 0.028, 6, 24, 1.2)], glow: T.glow };
}
export class Noel {
  constructor(scene, T) {
    const P = parts(T), add = (g, m, to = this.root) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; to.add(o); return o; };
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    this.torso = add(P.torso, P.fur); this.head = new THREE.Group(); this.root.add(this.head); this.bulbM = mat({ keep: true, color: [2.2, 0.1, 0.06], emit: 1, fogK: 0.4 }); this.eyeM = mat({ color: [1.7, 1.65, 1.5], emit: 1, fogK: 0.5 });
    add(P.skull, P.fur, this.head); add(P.upper, P.face, this.head); add(P.teethUp, P.tooth, this.head); add(P.antlers, P.bone, this.head); add(P.bulbs, this.bulbM, this.head);
    this.jawG = new THREE.Group(); this.jawG.position.copy(HINGE); this.head.add(this.jawG); add(P.jaw, P.face, this.jawG); add(P.chin, P.fur, this.jawG); this.maw = add(P.maw, P.fur, this.head); add(P.teethLow, P.tooth, this.jawG);
    this.eyes = [-1, 1].map(s => { const e = add(P.pin, this.eyeM, this.head); e.position.set(s * 0.09, 0.075, -0.088); e.scale.setScalar(0.013); return e; });
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat({ keep: true, map: P.glow, color: [1, 0.06, 0.03], emit: 1, blend: true, add: true, fogK: 0.3, opacity: 0.55 })); this.halo.frustumCulled = false; this.root.add(this.halo);
    this.legs = [-1, 1].map(s => ({ s, up: add(P.limb[0], P.fur), low: add(P.limb[1], P.fur), foot: new V3(), from: new V3(), to: new V3(), t: 1, dur: 0.4 }));
    this.arms = [-1, 1].map((s, i) => ({ s, up: add(P.limb[2], P.fur), low: add(P.limb[3], P.fur), claw: add(P.claw[i], P.fur), hand: new V3(), fresh: true }));
    this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.legH = 1.95; this.legGoal = 1.95; this.lean = 0.12; this.leanGoal = 0.12; this.jaw = 0; this.jawGoal = 0; this.reach = 0; this.reachGoal = 0; this.shake = 0; this.tilt = 0; this.tiltGoal = 0; this.nextTwitch = 0; this.t = rand(99); this.hang = null; this.headAt = null; this.bulbs = 1; this.onStep = null; this.lookQ = new Q(); this.freshHead = true;
  }
  get visible() { return this.root.visible; }
  headPos() { return this.head.position.clone(); }
  hide() { this.root.visible = false; this.hang = null; this.headAt = null; }
  show(x, z, yaw) { this.pos.set(x, groundAt(x, z), z); this.vel.set(0, 0, 0); this.yaw = yaw; this.hang = null; this.headAt = null; this.legH = this.legGoal = 1.95; this.jaw = this.jawGoal = 0; this.reach = this.reachGoal = 0; this.shake = 0; this.lean = this.leanGoal = 0.12; this.root.visible = true; this.freshHead = true; for (const a of this.arms) a.fresh = true; for (const l of this.legs) { l.t = 1; l.foot.set(x + Math.cos(yaw) * l.s * 0.27, 0, z - Math.sin(yaw) * l.s * 0.27); l.foot.y = groundAt(l.foot.x, l.foot.z); } }
  update(dt, look, camPos) {
    if (!this.root.visible) return; this.t += dt; const t = this.t;
    this.legH = damp(this.legH, this.legGoal, 2.5, dt); this.lean = damp(this.lean, this.leanGoal, 5, dt); this.jaw = damp(this.jaw, this.jawGoal, 22, dt); this.reach = damp(this.reach, this.reachGoal, 9, dt);
    const F = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), R = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), speed = Math.hypot(this.vel.x, this.vel.z), bq = new Q().setFromEuler(new THREE.Euler(-this.lean, this.yaw, Math.sin(t * 0.9) * 0.05, 'YXZ')), hip = new V3();
    if (this.headAt) hip.copy(this.headAt).addScaledVector(F, -0.4).add(new V3(0, -1.5, 0));   // (a face put right where we want it: the body follows)
    else if (this.hang) { hip.copy(this.hang).add(new V3(0, 1.62, 0)); bq.setFromEuler(new THREE.Euler(Math.PI + Math.sin(t * 2) * 0.06, this.yaw + Math.PI, Math.sin(t * 1.4) * 0.06, 'YXZ')); }
    else hip.set(this.pos.x, groundAt(this.pos.x, this.pos.z) + this.legH + Math.abs(Math.sin(t * speed * 1.6)) * 0.07 * Math.min(1, speed) + Math.sin(t * 1.3) * 0.02, this.pos.z);
    this.torso.position.copy(hip); this.torso.quaternion.copy(bq); const loc = (x, y, z) => new V3(x, y, z).applyQuaternion(bq).add(hip);
    // the head: it looks at you; now and then it snaps to a new tilt
    if (t > this.nextTwitch) { this.nextTwitch = t + rand(0.5, 3.4); this.tiltGoal = rand(-0.75, 0.75) * (Math.random() < 0.6 ? 1 : 0.2); }
    this.tilt = damp(this.tilt, this.tiltGoal, 16, dt); const hp = this.headAt ? this.headAt.clone() : loc(0, 1.52, -0.16); if (this.shake) hp.add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(this.shake * 0.045));
    this.head.position.copy(hp); const d = look.clone().sub(hp); if (d.lengthSq() < 1e-4) d.copy(F); d.normalize(); const q = lookBasis(d, this.hang ? DOWNV : UP).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), this.tilt * (this.headAt ? 0.4 : 1) + rand(-1, 1) * this.shake * 0.12));
    if (this.freshHead || this.shake) { this.lookQ.copy(q); this.freshHead = false; } else this.lookQ.slerp(q, 1 - Math.exp(-7 * dt)); this.head.quaternion.copy(this.lookQ);
    this.jawG.rotation.x = -this.jaw * 0.42; this.jawG.position.set(HINGE.x, HINGE.y - this.jaw * 0.13, HINGE.z - this.jaw * 0.02); this.maw.scale.y = 1 + this.jaw * 0.75; const pin = 0.012 + this.jaw * 0.008 + (Math.random() < 0.02 ? 0.01 : 0); for (const e of this.eyes) e.scale.setScalar(pin);
    const flick = this.bulbs * (0.82 + 0.18 * Math.sin(t * 9) * Math.sin(t * 2.3)); this.bulbM.uniforms.uColor.value.setRGB(2.2 * flick, 0.12 * flick, 0.07 * flick);
    this.halo.position.copy(hp).add(new V3(0, this.hang ? -0.75 : 0.75, 0)); if (camPos) this.halo.lookAt(camPos); this.halo.scale.setScalar(3.2); this.halo.visible = !this.headAt; this.halo.material.uniforms.uOpacity.value = 0.5 * flick;
    // legs
    for (const l of this.legs) {
      const other = this.legs[l.s < 0 ? 1 : 0], hj = loc(l.s * 0.11, 0, 0);
      if (this.hang) l.foot.copy(hip).add(new V3(l.s * 0.35, 2.6, 0.1)); else if (this.headAt) l.foot.copy(hip).add(new V3(l.s * 0.2, -2, 0)).addScaledVector(F, -0.6);
      else {
        const home = this.pos.clone().addScaledVector(R, l.s * (0.27 + (this.legH - 1.95) * 0.12)).addScaledVector(this.vel, 0.12); home.y = groundAt(home.x, home.z);
        if (l.t < 1) { l.t = Math.min(1, l.t + dt / l.dur); l.to.lerp(home.clone().addScaledVector(this.vel, 0.14), 0.25); l.foot.lerpVectors(l.from, l.to, smooth(0, 1, l.t)); l.foot.y += Math.sin(l.t * Math.PI) * (0.3 + speed * 0.05); if (l.t >= 1) { l.foot.y = groundAt(l.foot.x, l.foot.z); if (this.onStep) this.onStep(l.foot, speed); } }
        else if (Math.hypot(home.x - l.foot.x, home.z - l.foot.z) > 0.28 + speed * 0.13 && other.t > 0.45) { l.t = 0; l.from.copy(l.foot); l.to.copy(home); l.dur = clamp(0.46 - speed * 0.065, 0.13, 0.46); }
      }
      this.limb(l.up, l.low, hj, l.foot, Math.max(this.legH * 0.58, 1.05), F.clone().multiplyScalar(this.hang ? 1 : -1).addScaledVector(R, l.s * 0.35), 0.5);
    }
    // arms: hanging and swaying, or out for you
    for (const a of this.arms) {
      const sh = loc(a.s * 0.27, 1.05, 0), rest = this.hang ? sh.clone().add(new V3(a.s * 0.12, -1.7, 0)).addScaledVector(F, 0.35) : sh.clone().addScaledVector(R, a.s * (0.16 + Math.sin(t * 1.1 + a.s) * 0.05)).addScaledVector(F, 0.14 + Math.sin(t * (1.2 + speed * 1.7) + a.s * 1.57) * (0.08 + speed * 0.1)).add(new V3(0, -1.95, 0));
      const grab = look.clone().addScaledVector(R, a.s * (this.headAt ? 0.42 : 0.28)).add(new V3(0, this.headAt ? -0.1 : 0.05, 0)), want = rest.lerp(grab, this.reach), v = want.clone().sub(sh); if (v.length() > 2.15) want.copy(sh).add(v.setLength(2.15));
      if (a.fresh) { a.hand.copy(want); a.fresh = false; } else a.hand.lerp(want, 1 - Math.exp(-(this.headAt || this.hang ? 40 : 11) * dt));
      this.limb(a.up, a.low, sh, a.hand, 1.1, F.clone().multiplyScalar(-1).addScaledVector(R, a.s * 0.9).add(new V3(0, 0.3 * this.reach, 0)), 0.5); a.claw.position.copy(a.hand); a.claw.quaternion.copy(a.low.quaternion);
    }
  }
  limb(up, low, a, b, half, pole) {
    const d = b.clone().sub(a), L = d.length() || 1e-4, bend = Math.sqrt(Math.max(0, half * half - L * L / 4)), p = pole.clone().addScaledVector(d, -pole.dot(d) / (L * L)).normalize(), k = a.clone().addScaledVector(d, 0.5).addScaledVector(p, bend);
    for (const [m, s, e] of [[up, a, k], [low, k, b]]) { const v = e.clone().sub(s), l = v.length() || 1e-4; m.position.copy(s); m.quaternion.setFromUnitVectors(DOWNV, v.divideScalar(l)); m.scale.set(1, l, 1); }
  }
}
