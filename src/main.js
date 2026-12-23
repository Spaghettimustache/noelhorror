// NOEL: start-up, headset / keyboard / touch input, and the frame loop.
import * as THREE from 'three';
import { V3, clamp } from './util.js';
import { rig, pose, gorilla, bodyStep, unstick, walk, walkStep, headWorld, headWorldQ, teleport } from './locomotion.js';
import { buildForest } from './forest.js';
import { Game } from './game.js';
import * as audio from './audio.js';
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), store = { get(k, d) { try { return localStorage.getItem('noel.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('noel.' + k, v); } catch { } } };

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1); renderer.setClearColor(0x05070c);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, 0.04, 90); rig.add(camera); scene.add(rig);
let game = null, forest = null, mode = 'menu', chunks = [], touch = matchMedia('(pointer: coarse)').matches;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 760 / Math.min(w, h) , 1.5)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = mode === 'menu' ? 50 : w < h ? 88 : 76; camera.updateProjectionMatrix(); if (game) game.snow.material.uniforms.uH.value = renderer.domElement.height; }
addEventListener('resize', () => { if (!renderer.xr.isPresenting) resize(); });

// ---- the headset
let snapped = false; const turnBy = () => +$('turn').value;
function readXR(frame, dt) {
  const ref = renderer.xr.getReferenceSpace(), vp = frame.getViewerPose(ref); if (vp) { const p = vp.transform.position, o = vp.transform.orientation; pose.head.set(p.x, p.y, p.z); pose.headQ.set(o.x, o.y, o.z, o.w); }
  for (const s of frame.session.inputSources) {
    const i = s.handedness === 'left' ? 0 : s.handedness === 'right' ? 1 : -1; if (i < 0) continue; const sp = s.gripSpace || s.targetRaySpace, ps = sp && frame.getPose(sp, ref); if (ps) { const p = ps.transform.position, o = ps.transform.orientation; pose.hand[i].set(p.x, p.y, p.z); pose.handQ[i].set(o.x, o.y, o.z, o.w); }
    if (i !== 1 || !s.gamepad || game.frozen) continue; const x = s.gamepad.axes[2] ?? 0, a = turnBy();
    if (a) { if (!snapped && Math.abs(x) > 0.7) { gorilla.turn((x > 0 ? -1 : 1) * a * Math.PI / 180); snapped = true; } else if (Math.abs(x) < 0.3) snapped = false; } else { const o = Math.abs(x) - 0.2; if (o > 0) gorilla.turn(-Math.sign(x) * o / 0.8 * 2.4 * dt); }
  }
}
const buzz = (s, ms, hand) => { for (const src of renderer.xr.getSession()?.inputSources || []) if (hand === undefined || src.handedness === (hand ? 'right' : 'left')) src.gamepad?.hapticActuators?.[0]?.pulse?.(s, ms); if (!renderer.xr.isPresenting && touch && s > 0.9) navigator.vibrate?.(ms); };
gorilla.onTouch = (i, at, surf, speed) => { if (mode === 'menu') return; audio.tap(surf, at, Math.min(0.25 + speed * 0.14, 1)); if (renderer.xr.isPresenting) buzz(Math.min(0.2 + speed * 0.1, 0.8), 25, i); };

// ---- keyboard and mouse
const keys = new Set(), view = $('view'), playing = () => mode === 'flat';
addEventListener('keydown', e => { if (!playing()) return; keys.add(e.code); if (e.code === 'Space') { walk.jump = true; e.preventDefault(); } if (e.code === 'KeyE' && !e.repeat) game.press = true; });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const lock = () => { if (!touch && document.pointerLockElement !== view) { try { view.requestPointerLock()?.catch?.(() => { }); } catch { } } };
let drag = null; const look = (dx, dy, k) => { walk.yaw -= dx * k; walk.pitch = clamp(walk.pitch - dy * k, -1.45, 1.45); };
view.addEventListener('mousedown', e => { if (!playing() || touch) return; if (document.pointerLockElement === view) game.press = true; else { drag = [e.clientX, e.clientY]; lock(); } });
addEventListener('mousemove', e => { if (!playing() || touch) return; if (document.pointerLockElement === view) { if (Math.abs(e.movementX) < 300) look(e.movementX, e.movementY, 0.0024); } else if (drag) { look(e.clientX - drag[0], e.clientY - drag[1], 0.005); drag = [e.clientX, e.clientY]; } }); addEventListener('mouseup', () => { drag = null; });
// ---- touch: a stick on the left, drag anywhere else to look
const stick = { id: null, x: 0, y: 0 }, eye = { id: null, x: 0, y: 0 };
$('stick').addEventListener('pointerdown', e => { stick.id = e.pointerId; $('stick').setPointerCapture(e.pointerId); moveStick(e); }); $('stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); }); for (const ev of ['pointerup', 'pointercancel']) $('stick').addEventListener(ev, () => { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; });
function moveStick(e) { const r = $('stick').getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 50, y = (e.clientY - r.top - r.height / 2) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = -y; $('stick').firstElementChild.style.transform = `translate(${x * 42}px,${y * 42}px)`; }
view.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && playing() && eye.id === null) { eye.id = e.pointerId; eye.x = e.clientX; eye.y = e.clientY; } }); addEventListener('pointermove', e => { if (e.pointerId !== eye.id) return; look(e.clientX - eye.x, e.clientY - eye.y, 0.0058); eye.x = e.clientX; eye.y = e.clientY; }); for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (e.pointerId === eye.id) eye.id = null; });
$('jump').addEventListener('pointerdown', () => { walk.jump = true; }); $('take').addEventListener('pointerdown', e => { e.preventDefault(); game.press = true; });
function readKeys() { const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0; walk.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); walk.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); walk.run = !!k('ShiftLeft', 'ShiftRight'); if (stick.id !== null) { walk.x = stick.x; walk.y = stick.y; walk.run = Math.hypot(stick.x, stick.y) > 0.92; } if (game.frozen) walk.x = walk.y = 0; }

// ---- the loop
let last = 0, slow = 0; const tmp = new V3(), camAt = new V3();
function menuCamera(t) { const a = innerWidth / innerHeight, p = a < 1, by = forest.door.y, z = Math.max(8.6, 2.5 / (Math.tan(25 * Math.PI / 180) * a) + 2.5); camera.position.set(Math.sin(t * 0.11) * (p ? 0.12 : 0.5) - (p ? 0 : 0.2), by + (p ? 1.6 : 1.35), z); camera.lookAt(0, by + (p ? 0.9 : 1.75), 0); rig.position.set(0, 0, 0); rig.quaternion.identity(); camera.updateMatrixWorld(true); }
function loop(time, frame) {
  const dt = clamp((time - last) / 1000, 0.001, 0.05); last = time; if (!game) return; const xr = renderer.xr.isPresenting && frame; step(dt, xr ? frame : null, time / 1000);
}
function step(dt, frame, now) {
  if (mode === 'menu') menuCamera(now);
  else if (frame) { readXR(frame, dt); if (game.frozen) { gorilla.velocity.set(0, 0, 0); gorilla.init(); } else { bodyStep(dt); gorilla.update(dt); unstick(dt); } rig.updateMatrixWorld(true); }
  else if (mode === 'flat') { readKeys(); walkStep(dt, game.t); camera.position.copy(pose.head); camera.quaternion.copy(pose.headQ); rig.updateMatrixWorld(true); }
  if (mode === 'menu') camAt.copy(camera.position); else camAt.copy(headWorld()); game.update(dt, camAt); if (mode !== 'menu') audio.listen(headWorld(), headWorldQ());
  if (mode === 'flat') { const p = game.prompt; $('take').hidden = !p; }
  for (const c of chunks) c.visible = c.geometry.boundingSphere.center.distanceTo(camAt) - c.geometry.boundingSphere.radius < 41;   // (past the fog)
  renderer.render(scene, camera);
}

// ---- in and out
const hud = n => [...$('hud').children].forEach((c, i) => c.classList.toggle('on', i < n));
function showMenu() { mode = 'menu'; walk.on = true; $('menu').hidden = false; for (const id of ['hud', 'touch', 'take', 'keys']) $(id).hidden = true; if (document.pointerLockElement) document.exitPointerLock(); resize(); game.menu(); }
function begin(m) { mode = m; $('menu').hidden = true; walk.on = m === 'flat'; if (m === 'flat') { resize(); $('hud').hidden = false; $('touch').hidden = !touch; $('take').textContent = touch ? 'Take the note' : 'E   Take the note'; $('keys').textContent = 'WASD to move, Shift to run, Space to jump, mouse to look, Q to quit'; $('keys').hidden = touch; $('keys').style.opacity = 1; setTimeout(() => { $('keys').style.opacity = 0; }, 9000); } game.begin(); }
$('flat').addEventListener('click', async () => { $('flat').disabled = true; lock(); if (touch) { try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => { }); } catch { } } await audio.start(+$('vol').value); $('flat').disabled = false; begin('flat'); });
$('vr').addEventListener('click', async () => {
  $('vr').disabled = true; const snd = audio.start(+$('vol').value);
  try { const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] }); await snd; await renderer.xr.setSession(s); s.addEventListener('end', () => { showMenu(); }); game.snow.material.uniforms.uH.value = 1700; begin('vr'); waitForHead(); } catch (e) { console.error(e); $('line').textContent = "VR didn't start. Put the headset on and press Enter VR again."; } $('vr').disabled = false;
});
function waitForHead() { const h = pose.head.clone(); let n = 0; const id = setInterval(() => { if (++n > 40 || pose.head.distanceTo(h) > 1e-4) { clearInterval(id); if (mode === 'vr') game.spawn(); } }, 50); }   // (the first real head position puts you on the ground)
addEventListener('keydown', e => { if (e.code === 'KeyQ' && playing()) showMenu(); });
document.addEventListener('visibilitychange', () => { if (!renderer.xr.isPresenting) audio.suspend(document.hidden); });
$('vol').value = store.get('vol', 1); $('turn').value = store.get('turn', '45'); $('vol').addEventListener('input', e => { audio.setScareVolume(+e.target.value); store.set('vol', e.target.value); }); $('turn').addEventListener('change', e => store.set('turn', e.target.value));

(async () => {
  await Promise.all(['40px "Special Elite"', '40px "Reenie Beanie"'].map(f => document.fonts.load(f).catch(() => { }))); await new Promise(r => setTimeout(r, 30));
  forest = buildForest(scene); walk.ladders = forest.ladders; game = new Game(scene, forest); game.onHud = hud; game.buzz = (s, ms) => buzz(s, ms); chunks = scene.children.filter(c => c.userData.chunk); showMenu(); if (Q.has('debug')) window.NOEL = { THREE, game, forest, scene, camera, renderer, rig, pose, walk, gorilla, step, begin, audio, headWorld, teleport, hold: () => renderer.setAnimationLoop(null) };
  renderer.setAnimationLoop(loop); await audio.preload(); const vr = await navigator.xr?.isSessionSupported?.('immersive-vr').catch(() => false); $('flat').textContent = vr ? 'Play without VR' : touch ? 'Play on this phone' : 'Play on this screen'; $('flat').disabled = false;
  $('vr').hidden = !vr; $('turnRow').hidden = !vr; $('line').textContent = vr ? 'Four lanterns. Four notes. One door.' : 'Best in a VR headset: open this page in the Quest browser.';
})();
