// ===== Gorilla movement: no walking stick, you run on your hands. This is the GorillaLocomotion port from Gilla WebXR
// (after Another Axiom's GorillaLocomotion.Player), with the same feel settings. Push off the ground, trunks and branches.
import * as THREE from '../vendor/three.module.min.js';
import { V3, Q, UP, DOWN, clamp, deltaAngle, lookBasis } from './util.js';
import { closest, raycast, sphereCast } from './physics.js';

export const CFG = { velocityHistorySize: 8, maxArmLength: 1.5, unStickDistance: 1, velocityLimit: 0.4, maxJumpSpeed: 7.5, jumpMultiplier: 1.25,
  minimumRaycastDistance: 0.032191392, defaultSlideFactor: 0.03, defaultPrecision: 0.995, handOffset: 0.04619139, gravity: 7.6, wallPushOut: 1.5, headRadius: 0.15 };
export const rig = new THREE.Group();
export const pose = { head: new V3(0, 1.5, 0), headQ: new Q(), hand: [new V3(-0.25, 1.1, -0.25), new V3(0.25, 1.1, -0.25)], handQ: [new Q(), new Q()], curl: [[0, 0, 0], [0, 0, 0]] };   // (curl: thumb, trigger finger, grip finger. 0 open, 1 closed)
export const headWorld = () => pose.head.clone().applyQuaternion(rig.quaternion).add(rig.position);
export const headWorldQ = () => rig.quaternion.clone().multiply(pose.headQ);
export const handWorld = i => pose.hand[i].clone().applyQuaternion(rig.quaternion).add(rig.position);
export const handWorldQ = i => rig.quaternion.clone().multiply(pose.handQ[i]);
export const forward = (flat = false) => { const f = new V3(0, 0, -1).applyQuaternion(headWorldQ()); if (flat) { f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, -1).applyQuaternion(rig.quaternion); f.normalize(); } return f; };

class GorillaPlayer {
  velocity = new V3(); denormalizedVelocityAverage = new V3(); lastLeft = new V3(); lastRight = new V3(); lastHead = new V3(); lastPosition = new V3();
  velocityHistory = []; velocityIndex = 0; wasLeft = false; wasRight = false; hitSlip = 0; hitSurf = 0; hitNormal = new V3(0, 1, 0); leftSlip = 0; rightSlip = 0; onTouch = null;
  curHand(i) {
    const p = handWorld(i).add(new V3(i ? CFG.handOffset : -CFG.handOffset, 0, 0).applyQuaternion(handWorldQ(i))), h = headWorld(), d = p.clone().sub(h);
    return d.length() < CFG.maxArmLength ? p : h.add(d.normalize().multiplyScalar(CFG.maxArmLength));
  }
  init() {
    this.velocityHistory = Array.from({ length: CFG.velocityHistorySize }, () => new V3()); this.denormalizedVelocityAverage.set(0, 0, 0); this.wasLeft = this.wasRight = false;
    this.lastLeft.copy(this.followerToHand(this.curHand(0))); this.lastRight.copy(this.followerToHand(this.curHand(1)));
    this.lastHead.copy(headWorld()); this.velocityIndex = 0; this.lastPosition.copy(rig.position);
  }
  followerToHand(hand) { const o = headWorld(), d = hand.clone().sub(o), dist = d.length(); if (dist > 1e-4) { const h = sphereCast(o, CFG.minimumRaycastDistance, d, dist); if (h) return o.addScaledVector(d.normalize(), h.distance); } return hand; }
  collisionsSphereCast(start, r, move, precision) {
    const dist = move.length(), rr = r * precision; let h = sphereCast(start, rr, move, (1 - precision) * r + dist);
    if (h) {
      let final = h.point.clone().addScaledVector(h.normal, r); const dir = final.clone().sub(start), extra = (1 - precision * precision) * r, inner = sphereCast(start, rr * precision, dir, extra + dir.length());
      if (inner) { final = start.clone().addScaledVector(dir.clone().normalize(), Math.max(h.distance - extra, 0)); h = inner; }
      else { const ray = raycast(start, dir, rr * precision * 0.999 + dir.length()); if (ray) return { hit: true, end: start.clone(), info: ray }; }
      return { hit: true, end: final, info: h };
    }
    const ray = raycast(start, move, rr * 0.999 + dist); return ray ? { hit: true, end: start.clone(), info: ray } : { hit: false };
  }
  took(info) { this.hitSlip = info.slip; this.hitSurf = info.surf; this.hitNormal.copy(info.normal); }
  iterativeCast(start, r, move, precision, single) {
    const rr = r * precision, a = this.collisionsSphereCast(start, rr, move, precision);
    if (a.hit) {
      const first = a.end.clone(), slide = a.info.slip > 0 ? a.info.slip : single ? 0.001 : CFG.defaultSlideFactor; this.took(a.info);
      const target = start.clone().add(move), slideMove = target.clone().sub(first).projectOnPlane(a.info.normal).multiplyScalar(slide), b = this.collisionsSphereCast(first, r, slideMove, precision * precision);
      if (b.hit) return { hit: true, end: b.end };
      const slid = first.clone().add(slideMove), c = this.collisionsSphereCast(slid, r, target.clone().sub(slid), precision * precision * precision);
      return { hit: true, end: c.hit ? c.end : first };
    }
    const m2 = move.lengthSq() > 0 ? move.clone().normalize().multiplyScalar(rr * 0.34 + move.length()) : move.clone(), b = this.collisionsSphereCast(start, rr * 0.66, m2, precision * 0.66);
    if (b.hit) { this.took(b.info); return { hit: true, end: start.clone() }; }
    return { hit: false, end: new V3() };
  }
  touch(move) {   // a grippy surface stops you dead and carries you; a slippery one only a little
    const slip = clamp(this.hitSlip), n = this.hitNormal.clone(); if (slip <= 0) { this.velocity.set(0, 0, 0); return move; }
    this.velocity.projectOnPlane(n); const into = move.dot(n); return n.clone().multiplyScalar(into <= 0 ? into * (1 - slip) : into).add(move.clone().projectOnPlane(n).multiplyScalar(1 - slip));
  }
  update(dt) {
    const P = CFG.defaultPrecision, minR = CFG.minimumRaycastDistance, gravity = new V3(0, -2 * 9.8 * dt * dt, 0), was = [this.wasLeft, this.wasRight], last = [this.lastLeft, this.lastRight];
    this.leftSlip = this.rightSlip = 0; const moves = [new V3(), new V3()], hit = [false, false], surf = [0, 0], slips = [0, 0];
    for (const i of [0, 1]) {
      const r = this.iterativeCast(last[i], minR, gravity.clone().add(this.curHand(i).sub(last[i])), P, true);
      if (r.hit) { moves[i] = this.touch((was[i] ? last[i] : r.end).clone().sub(this.curHand(i))); hit[i] = true; surf[i] = this.hitSurf; slips[i] = clamp(this.hitSlip); }
    }
    let move = moves[0].add(moves[1]); if ((hit[0] || was[0]) && (hit[1] || was[1])) move.multiplyScalar(0.5);
    const head = headWorld(), hc = this.iterativeCast(this.lastHead, CFG.headRadius, move.clone().add(head).sub(this.lastHead), P, false);
    if (hc.hit) { move = hc.end.clone().sub(this.lastHead); const dir = move.clone().add(head.clone().sub(this.lastHead)); if (raycast(this.lastHead, dir, dir.length() + CFG.headRadius * P * 0.999)) move = this.lastHead.clone().sub(head); }
    if (move.lengthSq() > 0) rig.position.add(move);
    this.lastHead.copy(headWorld());
    const touching = [hit[0], hit[1]];
    for (const i of [0, 1]) {
      const single = !((touching[0] || was[0]) && (hit[1] || was[1])), r = this.iterativeCast(last[i], minR, this.curHand(i).sub(last[i]), P, single);
      if (r.hit) { last[i].copy(r.end); slips[i] = clamp(this.hitSlip); surf[i] = this.hitSurf; touching[i] = true; } else last[i].copy(this.curHand(i));
    }
    this.storeVelocities(dt);
    if ((touching[0] && slips[0] <= 0) || (touching[1] && slips[1] <= 0)) {   // let go of a surface with speed: that's the jump
      const avg = this.denormalizedVelocityAverage, m = avg.length();
      if (m > CFG.velocityLimit) { if (m * CFG.jumpMultiplier > CFG.maxJumpSpeed) this.velocity.copy(avg).normalize().multiplyScalar(CFG.maxJumpSpeed); else this.velocity.copy(avg).multiplyScalar(CFG.jumpMultiplier); }
    }
    for (const i of [0, 1]) if (touching[i]) {
      const cur = this.curHand(i); if (cur.distanceTo(last[i]) > CFG.unStickDistance) { const h = headWorld(), dir = cur.clone().sub(h); if (!sphereCast(h, minR * P, dir, dir.length() - minR)) { last[i].copy(cur); touching[i] = false; } }
    }
    for (const i of [0, 1]) if (touching[i] && !was[i] && this.onTouch) this.onTouch(i, last[i], surf[i], this.denormalizedVelocityAverage.length());
    this.wasLeft = touching[0]; this.wasRight = touching[1];
  }
  storeVelocities(dt) {
    this.velocityIndex = (this.velocityIndex + 1) % CFG.velocityHistorySize; const oldest = this.velocityHistory[this.velocityIndex], cur = rig.position.clone().sub(this.lastPosition).divideScalar(Math.max(dt, 1e-4));
    this.denormalizedVelocityAverage.add(cur.clone().sub(oldest).divideScalar(CFG.velocityHistorySize)); this.velocityHistory[this.velocityIndex] = cur; this.lastPosition.copy(rig.position);
  }
  turn(rad) {
    const pivot = headWorld(), q = new Q().setFromAxisAngle(UP, rad); rig.position.sub(pivot).applyQuaternion(q).add(pivot); rig.quaternion.premultiply(q);
    this.denormalizedVelocityAverage.applyQuaternion(q); for (const v of this.velocityHistory) v.applyQuaternion(q); this.lastPosition.sub(pivot).applyQuaternion(q).add(pivot);
    for (const last of [this.lastLeft, this.lastRight]) { const res = last.clone().sub(pivot).applyQuaternion(q).add(pivot), h = this.iterativeCast(last, CFG.minimumRaycastDistance, res.clone().sub(last), CFG.defaultPrecision, true); last.copy(h.hit ? h.end : res); }
  }
}
export const gorilla = new GorillaPlayer();

// Gravity, and the head and body (spheres) against the world.
const BODY = [[0, 0.15], [-0.205, 0.15], [-0.355, 0.15]];
export function bodyStep(dt) {
  gorilla.velocity.y -= CFG.gravity * dt; const disp = gorilla.velocity.clone().multiplyScalar(dt);
  for (let it = 0; it < 3 && disp.lengthSq() > 1e-12; it++) {
    let best = null; for (const [off, r] of BODY) { const c = headWorld(); c.y += off; const h = sphereCast(c, r, disp, disp.length()); if (h && (!best || h.distance < best.distance)) best = h; }
    if (!best) { rig.position.add(disp); break; }
    const len = disp.length(), travel = Math.max(best.distance - 0.002, 0); rig.position.addScaledVector(disp.clone().divideScalar(len), travel);
    disp.multiplyScalar(1 - travel / len).projectOnPlane(best.normal); const vn = gorilla.velocity.dot(best.normal);
    if (vn < 0) { gorilla.velocity.addScaledVector(best.normal, -vn); const tang = gorilla.velocity.clone().projectOnPlane(best.normal), ts = tang.length(); if (ts > 0 && best.slip <= 0) gorilla.velocity.sub(tang.multiplyScalar(Math.min(1, 0.6 * -vn / ts))); }
  }
  for (const [off, r] of BODY) {
    const c = headWorld(); c.y += off; const i = closest(c, r);
    if (i && i.distance < r) { const n = i.distance > 1e-6 ? c.clone().sub(i.point).divideScalar(i.distance) : UP.clone(); rig.position.addScaledVector(n, Math.min(r - i.distance, CFG.wallPushOut * dt * 4)); const vn = gorilla.velocity.dot(n); if (vn < 0) gorilla.velocity.addScaledVector(n, -vn); }
  }
}
const safe = { pos: new V3(), ok: false, deep: 0 };
export function unstick(dt) {   // a head left inside something goes back to where it was last clear
  const i = closest(headWorld(), CFG.headRadius), r = i ? i.distance / CFG.headRadius : 1;
  if (r > 0.9) { safe.pos.copy(rig.position); safe.ok = true; safe.deep = 0; } else if (r < 0.35 && (safe.deep += dt) > 1.2 && safe.ok) { rig.position.copy(safe.pos); gorilla.velocity.set(0, 0, 0); gorilla.init(); safe.deep = 0; }
}
export function teleport(p, yaw) {   // p: the ground you land on; yaw: where you face
  gorilla.velocity.set(0, 0, 0); const hy = Math.atan2(-forward(true).x, -forward(true).z);
  if (walk.on) { walk.yaw = walk.bodyYaw = yaw; walk.pitch = 0; walk.fresh = true; rig.quaternion.identity(); rig.position.copy(p); }
  else { rig.quaternion.premultiply(new Q().setFromAxisAngle(UP, yaw - hy)); rig.position.set(0, 0, 0); const h = headWorld(); rig.position.set(p.x - h.x, p.y + 0.62 - h.y, p.z - h.z); }
  gorilla.init(); safe.ok = false; safe.deep = 0;
}

// ===== PC and phones (no headset): the gorilla knuckle-walks for you.
export const walk = { on: false, head: 0.78, yaw: 0, pitch: 0, bodyYaw: 0, phase: 0, moving: 0, air: 0, grab: 0, lift: [0, 0], hand: [null, null], fresh: true, x: 0, y: 0, run: false, jump: false, speed: 1, ladders: [] };
const WALK_BODY = [[0, 0.16], [-0.3, 0.21]];
export function walkStep(dt, time) {
  rig.quaternion.identity(); pose.head.set(0, walk.head, 0); pose.headQ.setFromEuler(new THREE.Euler(walk.pitch, walk.yaw, 0, 'YXZ'));
  const head = headWorld(), v = gorilla.velocity, F = new V3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw)), R = new V3(Math.cos(walk.yaw), 0, -Math.sin(walk.yaw)), mv = F.multiplyScalar(walk.y).add(R.multiplyScalar(walk.x));
  const amt = Math.min(1, mv.length()); if (amt > 1e-3) mv.normalize();
  const ground = raycast(head, DOWN, walk.head + 0.5), grounded = !!ground && time > walk.air, ice = grounded && ground.slip > 0.5, slide = ice && ground.normal.y < 0.992;
  const change = mv.multiplyScalar((walk.run ? 4.5 : 2.2) * amt).sub(new V3(v.x, 0, v.z)), accel = (slide ? 0.5 : ice ? 2 : grounded ? 14 : 3) * dt; if (change.length() > accel) change.setLength(accel); v.x += change.x; v.z += change.z;
  if (slide) { const n = ground.normal, k = Math.exp(-0.5 * dt); v.x = (v.x + n.x * n.y * 9.8 * dt) * k; v.z = (v.z + n.z * n.y * 9.8 * dt) * k; }   // down you go
  if (grounded) v.y = clamp((ground.point.y + walk.head - head.y) * 10, -3, 3) + CFG.gravity * dt;
  if (walk.jump && grounded) { v.y = 4.3; walk.air = time + 0.3; } walk.jump = false;
  if (amt > 0.1) for (const l of walk.ladders) {   // walk into a ladder and you go up it
    const x = head.x - l.at.x, z = head.z - l.at.z, wish = -Math.sin(walk.yaw) * walk.y + Math.cos(walk.yaw) * walk.x, wishZ = -Math.cos(walk.yaw) * walk.y - Math.sin(walk.yaw) * walk.x;
    if (Math.hypot(x, z) < 0.6 && x * l.into.x + z * l.into.z < 0.05 && (wish * l.into.x + wishZ * l.into.z) > 0.35 * amt && head.y - walk.head < l.at.y + 0.12) { v.y = 2 + CFG.gravity * dt; walk.air = time + 0.05; }
  }
  v.y -= CFG.gravity * dt; const total = v.clone().multiplyScalar(dt), steps = Math.max(1, Math.ceil(total.length() / 0.07));
  for (let s = 0; s < steps; s++) {
    const disp = total.clone().divideScalar(steps);
    for (let it = 0; it < 3 && disp.lengthSq() > 1e-12; it++) {
      let best = null; for (const [off, r] of WALK_BODY) { const c = headWorld(); c.y += off; const h = sphereCast(c, r, disp, disp.length()); if (h && h.distance < 0.004 && disp.dot(h.normal) >= 0) continue; if (h && (!best || h.distance < best.distance)) best = h; }
      if (!best) { rig.position.add(disp); break; }
      const len = disp.length(), travel = Math.max(best.distance - 0.003, 0); rig.position.addScaledVector(disp.clone().divideScalar(len), travel); disp.multiplyScalar(1 - travel / len).projectOnPlane(best.normal); const vn = v.dot(best.normal); if (vn < 0) v.addScaledVector(best.normal, -vn);
    }
    for (let it = 0; it < 6; it++) { let moved = false; for (const [off, r] of WALK_BODY) { const c = headWorld(); c.y += off; const i = closest(c, r); if (!i || i.distance >= r - 1e-4) continue; const n = i.distance > 1e-5 ? c.clone().sub(i.point).divideScalar(i.distance) : UP.clone(); rig.position.addScaledVector(n, r - i.distance + 0.001); const vn = v.dot(n); if (vn < 0) v.addScaledVector(n, -vn); moved = true; } if (!moved) break; }
  }
  unstick(dt); animateArms(dt, time, grounded);
}
const REACH = 0.8;
function animateArms(dt, time, grounded) {   // each hand plants, pushes back under you, lifts and swings ahead
  const head = headWorld(), v = gorilla.velocity, hv = new V3(v.x, 0, v.z), speed = hv.length(); walk.bodyYaw += deltaAngle(walk.bodyYaw, walk.yaw) * Math.min(1, dt * 8);
  const F = new V3(-Math.sin(walk.bodyYaw), 0, -Math.cos(walk.bodyYaw)), R = new V3(Math.cos(walk.bodyYaw), 0, -Math.sin(walk.bodyYaw)), going = grounded && speed > 0.08, stride = 0.55 + Math.min(speed, 3.5) * 0.14;
  if (going) walk.phase += speed * dt / stride * Math.PI; walk.moving += clamp((going ? 1 : 0) - walk.moving, -dt * 5, dt * 5); const dir = speed > 0.08 ? hv.divideScalar(speed) : F.clone();
  if (walk.fresh) { walk.hand = [null, null]; walk.fresh = false; }
  for (const i of [0, 1]) {
    const side = i ? 1 : -1, ph = walk.phase + (i ? Math.PI : 0), sh = head.clone().addScaledVector(R, side * 0.16).addScaledVector(F, -0.05); sh.y -= 0.23; let p;
    if (grounded || time > walk.air + 0.6) {
      const lift = Math.max(0, Math.cos(ph)) * (0.07 + Math.min(speed, 3.5) * 0.03) * walk.moving; p = sh.clone().addScaledVector(R, side * 0.06).addScaledVector(F, 0.47).addScaledVector(dir, Math.sin(ph) * stride / Math.PI * walk.moving);
      const hit = raycast(new V3(p.x, head.y + 0.1, p.z), DOWN, walk.head + 0.9); p.y = (hit ? hit.point.y : head.y - walk.head) + 0.035 + lift; if (lift < 0.004 && walk.lift[i] >= 0.004 && going && gorilla.onTouch) gorilla.onTouch(i, p.clone(), hit ? hit.surf : 0, speed); walk.lift[i] = lift;
    } else { p = sh.clone().addScaledVector(F, 0.42).addScaledVector(R, side * 0.1); p.y -= 0.12; walk.lift[i] = 1; }
    const arm = p.clone().sub(sh); if (arm.length() > REACH) p.copy(sh).add(arm.setLength(REACH));
    walk.hand[i] = walk.hand[i] ? walk.hand[i].lerp(p, 1 - Math.exp(-dt * 22)) : p.clone(); (i ? gorilla.lastRight : gorilla.lastLeft).copy(walk.hand[i]);
    pose.hand[i].copy(walk.hand[i]).sub(rig.position); pose.handQ[i].copy(lookBasis(F.clone().add(new V3(0, -0.3, 0)), UP)).multiply(gripOf(i).clone().invert());
  }
}
// How a hand (fingers along -Z, palm down) sits on a controller's grip pose.
const GRIP = [1, -1].map(s => { const f = new V3(0, -Math.sin(Math.PI / 3), -Math.cos(Math.PI / 3)); return lookBasis(f, new V3(-s, 0, 0)); });
export const gripOf = i => GRIP[i];
