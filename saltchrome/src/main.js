// ===== Salt & Chrome. Loads everything behind the poster, then runs the city.
import * as THREE from 'three';
import { U, Q, SUN, V3, LEVELS, setLevel, clamp, damp, lerp, on, emit } from './core.js';
import * as T from './textures.js';
import { makeSky } from './sky.js';
import { W, buildWorld, stream } from './world.js';
import { updateBoats } from './boats.js';
import * as C from './city.js';
import { updateProps, touch, mendFar } from './props.js';
import { makeMirror } from './water.js';
import { makePost } from './post.js';
import { loadCars, beginCars, drawCar, endCars, prewarm, smooth, dent, popHood, ownMesh, freeMesh, CARS } from './cars.js';
import { cars, Car, stepCars } from './vehicle.js';
import { loadFx, stepFx, fx, bloodPool, fuelPool, scorch, skid, clearDebris, opt, count } from './fx.js';
import { stepTraffic, updateParks, phase, resetTraffic, tally } from './traffic.js';
import { beginDrivers, endPeople, peopleCount } from './people.js';
import { loadCrowd, stepCrowd, resetCrowd, ahead, peds, drawCrowd, makePed } from './crowd.js';
import { me, cam, clock, init, startCar, stand, take, stepClock, stepPlayer, stepCamera, respawn, slowmo } from './player.js';
import { law, stepLaw, loadHeli, calm, crime } from './police.js';
import { job, purse, loadJobs, offer, drop, stepJobs, earn } from './jobs.js';
import { I, hit, key, listen, readInput, tch } from './input.js';
import { startAudio, stepAudio, radio, suspend } from './audio.js';
import { el, $, progress, makeMap, stepHud, menus, loadPrefs, prefs, hudApi, tip, bigMap, toggleJob } from './hud.js';

const S = { r: null, scene: new THREE.Scene(), c3: new THREE.PerspectiveCamera(58, 1, .12, 6000), state: 'load', scale: 1, ft: 16, n: 0, stats: {} };
const wait = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }), paintWait = () => new Promise(r => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(() => wait().then(f)); setTimeout(f, 60); });
let sun, sky, mir, post, cube, lightTex = 0;

function guess() { // what this machine can probably manage; the running game then fine-tunes it
  let n = ''; try { const g = S.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } catch { /* hidden by the browser */ } S.gpu = n; if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 0;
  if (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100) return /Apple/i.test(n) || /Adreno.*(7[3-9]\d|8\d\d)|Mali-G7[1-9]\d|Xclipse/i.test(n) ? 1 : 0; if (/RTX\s?(30|40|50)[789]0|RX\s?(6[89]|7[89]|9\d)\d\d|M\d\s?(Max|Ultra)/i.test(n)) return 3; if (/Intel|UHD|Iris|HD Graphics|Mali|Adreno|Radeon\(TM\) Graphics|Vega \d\b/i.test(n) && !/Arc/i.test(n)) return 1; return 2;
}
function size() { const w = innerWidth || 1280, h = innerHeight || 720, pr = Math.min(devicePixelRatio || 1, Q.px); const q = Math.round(S.scale * 20) / 20; S.r.setPixelRatio(1); S.c3.aspect = w / h; S.c3.updateProjectionMatrix(); const bw = Math.max(320, Math.round(w * pr)), bh = Math.max(200, Math.round(h * pr)); S.r.setSize(bw, bh, false); post.size(bw * q, bh * q); mir.size(bw * q, bh * q); }
function applyLevel(n) { setLevel(n); sun.shadow.mapSize.set(Q.dyn, Q.dyn); sun.shadow.map?.dispose(); sun.shadow.map = null; for (const t of cube.rt) t.dispose(); cube.rt = [mkCube(), mkCube()]; cube.f = 0; cube.ready = false; touch(); size(); }
const mkCube = () => new THREE.WebGLCubeRenderTarget(Q.cube, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });

async function load() {
  loadPrefs(); const cv = $('#view'); try { S.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { fail(); return; } const r = S.r; if (!r.capabilities.isWebGL2) { fail(); return; }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (S.state !== 'fail') { S.state = 'fail'; $('#failt').textContent = 'The graphics card stopped answering. Reload the page to start again, and try a lower Graphics setting.'; $('#fail').classList.remove('hide'); } });
  const q = new URLSearchParams(location.search).get('q'); S.auto = prefs.gfx === 'auto' && q === null; setLevel(clamp(q !== null ? +q : prefs.gfx === 'auto' ? guess() : prefs.gfx, 0, 3)); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = Q.level ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = true; r.info.autoReset = false; r.setClearColor(0x2a2220, 1);
  const s = S.scene, t = {}; let base = 0, span = 0, last = performance.now(); const part = (a, b, msg) => { base = a; span = b - a; progress(a, msg); return paintWait(); }, tick = async p => { progress(base + span * clamp(p)); if (performance.now() - last > 24) { await paintWait(); last = performance.now(); } };
  await part(.01, .05, 'Raining on the streets'); T.makeNoise(); await wait(); t.waterN = T.makeWaterN(); await wait(); const leaves = T.makeLeaves(), parts = T.makeParticles(), decals = T.makeDecals();
  await part(.06, .24, 'Painting the shopfronts'); t.fac = await T.makeFacades(Math.min(Q.fac, r.capabilities.maxTextureSize), Math.min(8, r.capabilities.getMaxAnisotropy()), tick); t.leaves = leaves;
  await part(.25, .30, 'Bringing the sun up'); sky = makeSky(r, Q.sky); s.add(sky.dome); s.environment = sky.env; s.environmentIntensity = 1.45; sun = new THREE.DirectionalLight(new THREE.Color(1, .60, .30), 8); sun.castShadow = true; sun.shadow.mapSize.set(Q.dyn, Q.dyn); Object.assign(sun.shadow.camera, { left: -EXT, right: EXT, top: EXT, bottom: -EXT, near: 1, far: 230 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; s.add(sun, sun.target);
  await part(.31, .55, 'Building Port Halcyon'); await buildWorld(r, s, t, tick);
  await part(.56, .63, 'Polishing the cars'); await loadCars(s, tick); prewarm(); await wait(); loadFx(s, parts, decals); await part(.64, .70, 'Waking the neighbourhood'); await loadCrowd(s, tick); loadHeli(s); loadJobs(s);
  mir = makeMirror(); post = makePost(r); post.u.ex.value = 1.3; const cc = new THREE.CubeCamera(2.3, 4000, new THREE.WebGLCubeRenderTarget(1)); cc.coordinateSystem = r.coordinateSystem; cc.updateCoordinateSystem(); s.add(cc); for (const k of cc.children) k.layers.set(1); cube = { cc, rt: [mkCube(), mkCube()], f: 0, w: 0, ready: false }; U.uLive.value = sky.city; U.uLiveOn.value = 1; s.add(S.c3); size();
  await part(.70, .80, 'Opening the streets'); makeMap(); const X = C.ax[C.NX] + 8.0, Z = C.az[7] + 34; S.home = [X, Z]; init(X, Z); respawn(X, Z, true); for (let i = 0, w = 1; w && i < 60; i++) { w = stream(s, X, Z, 40); if (!i) S.w0 = Math.max(1, w); await tick(1 - w / S.w0); }
  const f = focus(); updateParks(X, Z); for (const c of [...cars]) if (c.mode === 'parked' && Math.hypot(c.x - X, c.z - Z) < 9) c.remove(); stepTraffic(.01, f, ahead); stepCrowd(.01, f, []); for (let i = 0; i < 40; i++) { U.uTime.value += .05; stepTraffic(.05, f, ahead); stepCrowd(.05, f, []); if (i % 10 === 9) await tick(i / 40); }
  await part(.81, .97, 'Warming up the engine'); await warm(tick);
  progress(1, 'Good morning'); el.ready = true; menus({ gfx: v => { S.auto = v === 'auto'; S.scale = 1; applyLevel(v === 'auto' ? guess() : v); $('#gnote').textContent = v === 'auto' ? 'Auto keeps it smooth on this device' : 'Texture sharpness changes the next time you load'; }, play, resume: () => pause(false), again: () => { pause(false); calm(); respawn(...S.home, true); } }); listen(cv);
  await paintWait(); S.state = 'title'; hudApi.show(el.title, true); el.load.classList.add('done'); setTimeout(() => hudApi.show(el.load, false), 1000); S.last = performance.now(); requestAnimationFrame(frame); $('#play').focus({ preventScroll: true });
}
function fail() { S.state = 'fail'; $('#fail').classList.remove('hide'); el.load.classList.add('hide'); }
// Draw one of everything while the poster is still up, so nothing has to be prepared mid-chase
async function warm(tick) {
  const { r, scene: s, c3 } = S, x = me.last.x, z = me.last.z; c3.position.set(x + 5, 2.2, z + 8); c3.lookAt(x, 1, z); c3.updateMatrixWorld(); const own = me.last; ownMesh(own); popHood(own, .3); dent(own, [0, .6, 2], [0, 0, -1], .2, .8); smooth(own.own, own.type); fx.sparks(x, 1, z, 0, 1, 0, 12); fx.smoke(x, 1, z, .5, 4); fx.fire(x, 1, z, 1, 3); fx.spray(x, .2, z, 1, 0, 5); fx.glass(x, 1, z, 0, 0, 5); fx.gas(x, 1, z, 2); fx.drip(x, 1, z, 0, 0); { const b = opt.blood; opt.blood = true; fx.blood(x, 1, z, 0, 0, 6); bloodPool(x + 2, z, .01, 0); opt.blood = b; } fuelPool(x, z, .01); scorch(x, z, .01); skid(x, z, x + .2, z, .01, .01); own.lose('mirrors', 5); const hid = s.children.filter(o => !o.visible); for (const h of hid) { h._c = h.count; h.visible = true; }
  try { await Promise.race([r.compileAsync(s, c3), new Promise(q => setTimeout(q, 25000))]); } catch { /* the first frame will do it */ } for (const h of hid) h.visible = false; await tick(.6);
  const f = focus(); for (let i = 0; i < 8; i++) { stepFx(.016, c3.position); cube.f = i % 6; if (i === 0) for (const h of hid) if (!h.isInstancedMesh) h.visible = true; draw(.016, f, true); if (i === 0) for (const h of hid) h.visible = false; r.getContext().finish(); await tick(.65 + i * .04); }
  freeMesh(own); own.own = null; own.hp = 100; clearDebris(); for (let i = 0; i < 200; i++) stepFx(.05, c3.position); cube.ready = false; for (let i = 0; i < 6; i++) liveCube(true); await tick(1);
}
const F = { x: 0, z: 0, dx: 0, dz: 1, car: null, foot: false }; function focus() { const y = cam.yaw + cam.ox; F.x = me.x; F.z = me.z; F.dx = Math.sin(y); F.dz = Math.cos(y); F.car = me.mode === 'car' ? me.car : null; F.foot = me.mode === 'foot' && !me.ped.body; return F; }

// ----- Pictures of the street around you, one side at a time, for the paint to reflect
const EXT = 36; function liveCube(force) {
  if (!Q.live) { U.uLive.value = sky.city; return; } if (!force && S.n % Q.live) return; const { cc } = cube, w = cube.rt[cube.w], r = S.r; if (cube.f === 0) { cc.position.set(me.x, me.y + 1.15, me.z); cc.updateMatrixWorld(true); } const was = U.uReflOn.value, l = U.uLive.value; U.uReflOn.value = 0; U.uLive.value = cube.ready ? cube.rt[1 - cube.w].texture : sky.city; w.texture.generateMipmaps = cube.f === 5; r.setRenderTarget(w, cube.f); r.clear(); r.render(S.scene, cc.children[cube.f]); r.setRenderTarget(null); U.uReflOn.value = was; if (++cube.f > 5) { cube.f = 0; cube.ready = true; U.uLive.value = w.texture; cube.w = 1 - cube.w; } else U.uLive.value = cube.ready ? cube.rt[1 - cube.w].texture : sky.city;
}
const LX = new V3(), LY = new V3(), sc = new V3(); { LX.crossVectors(new V3(0, 1, 0), SUN).normalize(); LY.crossVectors(SUN, LX).normalize(); }
function shade(f) { // the near shadows follow you, a whole texel at a time so they never swim
  const p = 2 * EXT / Q.dyn, d = me.mode === 'car' ? 19 : 14, x = f.x + f.dx * d, z = f.z + f.dz * d; sc.set(x, 0, z); const a = Math.round(sc.dot(LX) / p) * p, b = Math.round(sc.dot(LY) / p) * p, c = sc.dot(SUN); sc.set(0, 0, 0).addScaledVector(LX, a).addScaledVector(LY, b).addScaledVector(SUN, c); sun.target.position.copy(sc); sun.position.copy(sc).addScaledVector(SUN, 110); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
}
function draw(dt, f, all) {
  const { r, scene, c3 } = S; r.info.reset(); beginCars(c3); beginDrivers(); const px = c3.position.x, pz = c3.position.z, bon = S.state === 'play' && cam.mode === 2 && me.mode === 'car'; for (const c of cars) drawCar(c, px, pz); endCars(); endPeople(); for (const c of cars) if (c.own && c.own.stale) { smooth(c.own, c.type); break; }
  shade(f); r.shadowMap.needsUpdate = Q.level > 0 || S.n % 2 === 0 || all; if (r.shadowMap.needsUpdate) { r.setRenderTarget(post.target); } sky.dome.position.set(0, 0, 0);
  mir.cam.near = c3.near; const m0 = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false; if (Q.refl && c3.position.y > .05) mir.render(r, scene, c3, [W.water.sea, W.water.can]); else U.uReflOn.value = 0; liveCube(all); r.shadowMap.needsUpdate = m0;
  const d = r.info.render.calls; r.setRenderTarget(post.target); r.clear(); r.render(scene, c3); S.stats.calls = r.info.render.calls; S.stats.tris = r.info.render.triangles; S.stats.pre = d; r.setRenderTarget(null); post.render(c3);
}

// ----- The game
function play() { startAudio(); S.state = 'play'; I.live = true; hudApi.show(el.title, false); hudApi.show(el.hud, true); hudApi.show(el.touch, tch.on); document.activeElement?.blur?.(); $('#view').focus({ preventScroll: true }); cam.snap = true; cam.ox = cam.oy = 0; hit.clear(); S.fade = 0; if (job.st === 'none') setTimeout(() => job.st === 'none' && offer(), 9000); howTo(); }
// What the controls do, said once on foot and once at the wheel
const told = {}; function howTo(car = me.mode === 'car') { if (told[car]) return; told[car] = 1; tip(car ? tch.on ? 'Push the stick where you want to go. Pull back to brake and reverse' : '[W] [A] [S] [D] to drive, [Space] to slide, [F] to get out, [Esc] for the menu' : tch.on ? 'Left thumb walks, right thumb looks around' : '[W] [A] [S] [D] to walk, [Shift] to run, [F] beside a car to get in, [Esc] for the menu', 8); }
on('taken', () => howTo(true));
function pause(v) { if (v && S.state !== 'play' || !v && S.state !== 'pause') return; if (S.map) { S.map = false; bigMap(false); } S.state = v ? 'pause' : 'play'; I.live = !v; hudApi.show(el.pause, v); hudApi.show(el.set, false); hudApi.show(el.keys, false); hudApi.show(el.touch, !v && tch.on); hit.clear(); for (const k in key) key[k] = false; if (v) { document.exitPointerLock?.(); $('#resume').focus({ preventScroll: true }); } else { S.last = performance.now(); $('#view').focus({ preventScroll: true }); } suspend(v); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.state === 'play') pause(true); } });
document.addEventListener('pointerlockchange', () => { S.locked = !!document.pointerLockElement; if (!S.locked && S.state === 'play' && S.was) { S.was = false; if (document.hasFocus()) pause(true); } if (S.locked) S.was = true; });
addEventListener('resize', () => { if (post) size(); });
addEventListener('keydown', e => { if (e.code !== 'Escape' && e.code !== 'KeyP') return; if (hudApi.sub()) hudApi.back(); else if (S.state === 'pause') { pause(false); } else if (S.map) hit.add('map'); else if (S.state === 'play') pause(true); });
// When it goes wrong
const OUT = { held: ['Nicked', n => n > 0 ? `They kept you overnight and took $${n}` : 'They kept you overnight. You had nothing for them to take'], hurt: ['Out cold', n => `The hospital sends a bill for $${n}`], boom: ['Up in smoke', n => `The hospital sends a bill for $${n}`], wet: ['Soaked', n => `Fishing you out cost $${n}`] };
on('out', k => { if (S.out > 0 || S.state !== 'play') return; S.out = 3.4; S.outK = k; const n = Math.min(purse.cash, k === 'wet' ? 80 : k === 'held' ? 300 : 200); purse.cash -= n; const [a, b] = OUT[k]; el.out.querySelector('b').textContent = a; el.out.querySelector('span').textContent = b(n); el.out.classList.add('on'); clock.auto = 1.2; clock.as = .35; });
function goodbye(rdt) { S.out -= rdt; if (S.out < 1.5 && S.outK) { S.outK = null; calm(); if (job.st === 'run') offer(); const x = me.x, z = me.z; respawn(clamp(x, C.ax[1], C.ax[C.NX - 1]), clamp(z, C.az[1], C.az[C.NZ - 1])); resetCrowd(); let g = 0; while (stream(S.scene, me.x, me.z, 60) && g++ < 6); } if (S.out < .8) el.out.classList.remove('on'); }
on('explode', (x, z) => { post.u.hurt.value = Math.max(post.u.hurt.value, clamp(1.2 - Math.hypot(x - me.x, z - me.z) / 50)); });

let tq = 0; function tune(raw) { // hold the frame rate: a softer picture first, then a lower setting
  S.ft += (raw * 1000 - S.ft) * .06; if (raw > .2) S.ft = Math.min(S.ft, 24); tq -= raw; if (prefs.fps && S.n % 20 === 0) el.fps.textContent = `${Math.round(1000 / S.ft)} fps, ${LEVELS[Q.level].name}, ${Math.round(S.scale * 100)}%`; if (tq > 0 || S.n < 40) return; const lim = Q.minScale; if (S.ft > 18.6 && S.scale > lim) { S.scale = Math.max(lim, S.scale - (S.ft > 26 ? .15 : .1)); S.cap = S.scale + .049; size(); tq = 1.4; S.good = 0; } else if (S.ft > 25 && S.auto && Q.level > 0) { S.scale = .9; applyLevel(Q.level - 1); tq = 3; S.good = 0; S.cap = 1; } else if (S.ft < 17.3 && S.scale < Math.min(1, S.cap ?? 1)) { S.good = (S.good || 0) + 1; tq = 1; if (S.good > 4) { S.scale = Math.min(1, S.scale + .05); size(); S.good = 0; } } else { tq = .6; if (S.ft < 17 && (S.cap ?? 1) < 1 && (S.good = (S.good || 0) + 1) > 40) { S.cap += .1; S.good = 0; } }
}
let fails = 0; function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(.5, Math.max(0, (now - S.last) / 1000)); S.last = now; if (S.state === 'pause' || S.state === 'fail' || S.hold || document.hidden) return; try { step(raw); fails = 0; } catch (e) { console.error(e); if (++fails > 30) { S.state = 'fail'; $('#failt').textContent = 'Something went wrong: ' + e.message + '. Reload the page to start again.'; $('#fail').classList.remove('hide'); } }
}
export function step(raw) {
  const t0 = performance.now(), rdt = Math.min(raw, .05), playing = S.state === 'play', ctl = playing && !(S.out > 0) && !S.map; S.n++; readInput(rdt, me.mode === 'car'); if (S.out > 0) goodbye(rdt);
  if (playing) { if (hit.has('pause')) { hit.clear(); pause(true); return; } if (hit.has('radio')) { radio.n = (radio.n + 1) % 4; emit('say', '', radio.names[radio.n], 'tip'); } if (hit.has('job')) toggleJob(); if (hit.has('map')) { S.map = !S.map; bigMap(S.map); } if (S.map) { hit.clear(); return; } }
  const dt = stepClock(rdt); U.uTime.value += dt; stepPlayer(dt, rdt, ctl); if (playing) { stepLaw(dt, ctl); if (ctl) stepJobs(dt); } hit.clear(); const f = focus(); if (!playing) { f.dx = Math.sin(S.ty || 0); f.dz = Math.cos(S.ty || 0); f.car = null; f.foot = false; }
  stepTraffic(dt, f, ahead); const a = performance.now(); stepCars(dt, f); const b = performance.now(); for (const c of cars) if (c.mode !== 'parked') { const n = Math.abs(c.x - me.x) + Math.abs(c.z - me.z) < 170; if (c.body || c.horn > 0) c.frame(dt, n); else c.st[0] = c.brk; }
  stepCrowd(dt, f, me.mode === 'foot' && playing ? [me.ped] : []); stepFx(dt, S.c3.position); if (playing) stepCamera(S.c3, dt, rdt); else titleCam(rdt); const c1 = performance.now();
  if (S.n % 5 === 0) updateParks(me.x, me.z); updateProps(me.x, me.z, phase); updateBoats(); if (S.n % 240 === 0) mendFar(me.x, me.z, C.posts); stream(S.scene, me.x + f.dx * 25, me.z + f.dz * 25, W.wanted > 2 ? 2.6 : 1.6); const d = performance.now();
  const u = post.u, sp = me.speed; u.blur.value = playing ? clamp((sp - 20) / 55) * .20 + (1 - clock.s) * .10 : 0; u.hurt.value = Math.max(damp(u.hurt.value, 0, 2.5, rdt), (me.hurt || 0) * .8, me.hp < 30 ? .3 : 0); if (S.n % 12 === 0) S.lit = C.rayWalls(me.x, 3.2, me.z, SUN.x, SUN.y, SUN.z, 330) >= 330 ? 1 : 0; u.ex.value = damp(u.ex.value, S.lit ? 1.30 : 2.0, 1.1, rdt); u.fade.value = damp(u.fade.value, S.fadeTo ?? 1, 6, rdt); post.sunSeen = damp(post.sunSeen, sunSeen(), 9, rdt); if (!S.quiet) draw(dt, f); const e = performance.now(); if (playing) stepHud(rdt); stepAudio(rdt, S.c3, !playing); tune(raw); Object.assign(S.stats, { traffic: a - t0, cars: b - a, rest: c1 - b, stream: d - c1, draw: e - d, all: performance.now() - t0, parts: count() });
}
const v0 = new V3(); function sunSeen() { const p = S.c3.position; S.c3.getWorldDirection(v0); return v0.dot(SUN) < .2 ? 0 : C.rayWalls(p.x, p.y, p.z, SUN.x, SUN.y, SUN.z, 400) >= 400 ? 1 : 0; }
// The view behind the title: round the car, slowly
let tt = 0; function titleCam(rdt) { tt += rdt; const q = me.last || me; const a = -.95 + Math.sin(tt * .10) * .2, r = 6.6 + Math.sin(tt * .13) * .5, c = S.c3, w = c.aspect > 1 ? 1.75 : 0, y = q.yaw; c.position.set(q.x + Math.sin(y + a) * r, .95 + .25 * Math.sin(tt * .11), q.z + Math.cos(y + a) * r); c.up.set(0, 1, 0); c.lookAt(q.x - Math.cos(y + a) * w, .95, q.z + Math.sin(y + a) * w); const f = c.aspect < 1 ? 66 : 44; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); } c.updateMatrixWorld(); S.ty = y + a + Math.PI; }
if (/[?&]dev/.test(location.search)) window.SC = { S, me, cam, clock, cars, law, job, purse, peds, W, C, Q, U, I, key, hit, step, crime, Car, CARS, THREE, emit, on, respawn, stand, take, applyLevel, tally, draw, focus, fx, prefs, startCar, slowmo, pause, drawCrowd, makePed, peopleCount };
load().catch(e => { console.error(e); $('#failt').textContent = 'It couldn’t finish loading: ' + e.message; $('#fail').classList.remove('hide'); });
