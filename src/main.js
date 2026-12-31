// NOEL: start-up, headset / keyboard / touch input, and the frame loop.
import * as THREE from '../vendor/three.module.min.js';
import { V3, clamp } from './util.js';
import { rig, pose, gorilla, bodyStep, unstick, walk, walkStep, headWorld, headWorldQ, teleport } from './locomotion.js';
import { buildForest } from './forest.js';
import { Game } from './game.js';
import * as audio from './audio.js';
import { awake, tidy, VERSION } from './friends.js';
import { WOODS, SCHOOL, CLOUDS, BEE, PLACE, realMap } from './maps.js';
import { mic } from './voice.js';
import { SKINS, swatch } from './ape.js';
import { G, gpu } from './gfx.js';
const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), store = { get(k, d) { try { return localStorage.getItem('noel.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('noel.' + k, v); } catch { } } };

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1); renderer.setClearColor(0x05070c);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, 0.04, 90); rig.add(camera); scene.add(rig); gpu.renderer = renderer;
let game = null, forest = null, mode = 'menu', chunks = [], touch = matchMedia('(pointer: coarse)').matches;
function resize() {
  const w = innerWidth, h = innerHeight, m = mode === 'menu'; if (!renderer.xr.isPresenting) { renderer.setPixelRatio(Math.min(devicePixelRatio, 760 / Math.min(w, h), 1.5) * res); renderer.setSize(w, h, false); } camera.aspect = w / h; camera.fov = m ? 50 : w < h ? 88 : 76; camera.clearViewOffset(); if (m && w > h) camera.setViewOffset(w, h, -Math.min(430, w * 0.46) * 0.46, 0, w, h); camera.updateProjectionMatrix(); if (game) { game.snow.material.uniforms.uH.value = renderer.domElement.height; const up = game.map === CLOUDS; if (!m && bee() && !$('bee').hidden) camera.setViewOffset(w, h, 0, $('beePad').offsetHeight / 2, w, h); game.stage = game.map === BEE ? new V3(-19.3, 0, w > h ? -16.1 : -16.2) : game.map === SCHOOL ? (w > h ? new V3(4.6, 0, 11.6) : new V3(1.7, 0, 12)) : w > h ? new V3(up ? -1.5 : -1.75, 0, up ? 3.4 : 4.2) : new V3(up ? 0.8 : 0.95, 0, up ? 3.4 : 4.4); camera.far = up ? 420 : 110; camera.near = up ? 0.05 : 0.04; camera.updateProjectionMatrix(); }
}
addEventListener('resize', () => { if (!renderer.xr.isPresenting) resize(); });

// ---- the headset
let snapped = false, xWas = false; const turnBy = () => +$('turn').value;
function readXR(frame, dt) {
  const ref = renderer.xr.getReferenceSpace(), vp = frame.getViewerPose(ref); if (vp) { const p = vp.transform.position, o = vp.transform.orientation; pose.head.set(p.x, p.y, p.z); pose.headQ.set(o.x, o.y, o.z, o.w); }
  for (const s of frame.session.inputSources) {
    const i = s.handedness === 'left' ? 0 : s.handedness === 'right' ? 1 : -1; if (i < 0) continue; const sp = s.gripSpace || s.targetRaySpace, ps = sp && frame.getPose(sp, ref); if (ps) { const p = ps.transform.position, o = ps.transform.orientation; pose.hand[i].set(p.x, p.y, p.z); pose.handQ[i].set(o.x, o.y, o.z, o.w); }
    { const b = s.gamepad?.buttons, v = n => b?.[n]?.value ?? 0, on = n => !!(b?.[n]?.touched || b?.[n]?.pressed), c = pose.curl[i]; c[0] = [3, 4, 5, 6].some(on) ? 0.85 : 0; c[1] = Math.max(v(0), on(0) ? 0.16 : 0); c[2] = Math.max(v(1), on(1) ? 0.16 : 0); }   // your fingers: thumb on a button or the stick, trigger, grip
    if (i === 0) { const x = !!s.gamepad?.buttons[4]?.pressed; if (x && !xWas) muteMe(); xWas = x; }
    if (i !== 1 || !s.gamepad || game.frozen) continue; const x = s.gamepad.axes[2] ?? 0, a = turnBy();
    if (a) { if (!snapped && Math.abs(x) > 0.7) { gorilla.turn((x > 0 ? -1 : 1) * a * Math.PI / 180); snapped = true; } else if (Math.abs(x) < 0.3) snapped = false; } else { const o = Math.abs(x) - 0.2; if (o > 0) gorilla.turn(-Math.sign(x) * o / 0.8 * 2.4 * dt); }
  }
}
const buzz = (s, ms, hand) => { for (const src of renderer.xr.getSession()?.inputSources || []) if (hand === undefined || src.handedness === (hand ? 'right' : 'left')) src.gamepad?.hapticActuators?.[0]?.pulse?.(s, ms); if (!renderer.xr.isPresenting && touch && s > 0.9) navigator.vibrate?.(ms); };
gorilla.onTouch = (i, at, surf, speed) => { if (mode === 'menu') return; audio.tap(surf, at, Math.min(0.25 + speed * 0.14, 1)); if (renderer.xr.isPresenting) buzz(Math.min(0.2 + speed * 0.1, 0.8), 25, i); };

// ---- keyboard and mouse
const bee = () => game?.map === BEE;
addEventListener('keydown', e => { if (playing() && bee() && game.bee.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // (while you're spelling, every letter is a letter: Q doesn't leave and M isn't your mic)
const press = () => { game.press = true; walk.grab = 0.4; };
const keys = new Set(), view = $('view'), playing = () => mode === 'flat';
addEventListener('keydown', e => { if (!playing()) return; keys.add(e.code); if (e.code === 'Space') { walk.jump = true; e.preventDefault(); } if (e.code === 'KeyE' && !e.repeat) press(); if (e.code === 'KeyM' && !e.repeat) muteMe(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const lock = () => { if (!touch && game.want !== BEE && document.pointerLockElement !== view) { try { view.requestPointerLock()?.catch?.(() => { }); } catch { } } };
let drag = null; const look = (dx, dy, k) => { walk.yaw -= dx * k; walk.pitch = clamp(walk.pitch - dy * k, -1.45, 1.45); };
view.addEventListener('mousedown', e => { if (!playing() || touch) return; if (document.pointerLockElement === view) press(); else { drag = [e.clientX, e.clientY]; lock(); } });
addEventListener('mousemove', e => { if (!playing() || touch) return; if (document.pointerLockElement === view) { if (Math.abs(e.movementX) < 300) look(e.movementX, e.movementY, 0.0024); } else if (drag) { look(e.clientX - drag[0], e.clientY - drag[1], 0.005); drag = [e.clientX, e.clientY]; } }); addEventListener('mouseup', () => { drag = null; });
// ---- touch: a stick on the left, drag anywhere else to look. (An iPad can have a keyboard too: it goes by what you used last)
const useTouch = on => { if (touch === on) return; touch = on; if (mode === 'flat') controls(); }; addEventListener('pointerdown', e => { if (e.pointerType === 'touch') useTouch(true); else if (e.pointerType === 'mouse') useTouch(false); }, true); addEventListener('keydown', e => { if (mode === 'flat' && /^(Key[WASD]|Arrow)/.test(e.code)) useTouch(false); }, true);
for (const ev of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(ev, e => { if (ev !== 'contextmenu' || mode !== 'menu') e.preventDefault(); }, { passive: false }); document.addEventListener('touchmove', e => { if (mode !== 'menu' && e.cancelable) e.preventDefault(); }, { passive: false });
const stick = { id: null, x: 0, y: 0 }, eye = { id: null, x: 0, y: 0 };
$('stick').addEventListener('pointerdown', e => { stick.id = e.pointerId; $('stick').setPointerCapture(e.pointerId); moveStick(e); }); $('stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); }); for (const ev of ['pointerup', 'pointercancel']) $('stick').addEventListener(ev, () => { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; });
function moveStick(e) { const r = $('stick').getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 50, y = (e.clientY - r.top - r.height / 2) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = -y; $('stick').firstElementChild.style.transform = `translate(${x * 42}px,${y * 42}px)`; }
view.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && playing() && eye.id === null) { eye.id = e.pointerId; eye.x = e.clientX; eye.y = e.clientY; } }); addEventListener('pointermove', e => { if (e.pointerId !== eye.id) return; look(e.clientX - eye.x, e.clientY - eye.y, 0.0058); eye.x = e.clientX; eye.y = e.clientY; }); for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (e.pointerId === eye.id) eye.id = null; });
$('jump').addEventListener('pointerdown', () => { walk.jump = true; }); $('take').addEventListener('pointerdown', e => { e.preventDefault(); press(); });
function readKeys() { const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0; walk.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); walk.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); walk.run = !!k('ShiftLeft', 'ShiftRight'); if (stick.id !== null) { walk.x = stick.x; walk.y = stick.y; walk.run = Math.hypot(stick.x, stick.y) > 0.92; } if (game.frozen) walk.x = walk.y = 0; }

// ---- the loop
let last = 0, slow = 0, awakeIn = 2, res = 1; const tmp = new V3(), camAt = new V3();
function menuCamera(t) {
  if (bee()) { const tall = innerWidth < innerHeight; camera.position.set(tall ? -14.6 : -16.2, 1.35, -16.5 + Math.sin(t * 0.11) * 0.2); camera.lookAt(-22.3, tall ? 0.2 : 1.6, -16.6); rig.position.set(0, 0, 0); rig.quaternion.identity(); camera.updateMatrixWorld(true); return; }
  if (game.map === SCHOOL) { const tall = innerWidth < innerHeight; camera.position.set(3 + Math.sin(t * 0.11) * 0.25, tall ? 1.7 : 1.5, tall ? 7.9 : 8.3); camera.lookAt(3, tall ? 1.1 : 2.15, 19.5); rig.position.set(0, 0, 0); rig.quaternion.identity(); camera.updateMatrixWorld(true); return; }
  if (game.map === CLOUDS) { const tall = innerWidth < innerHeight; camera.position.set(Math.sin(t * 0.11) * 0.3, tall ? 1.7 : 1.5, tall ? 9.4 : 7.6); camera.lookAt(0, tall ? 1.6 : 4.1, -8); rig.position.set(0, 0, 0); rig.quaternion.identity(); camera.updateMatrixWorld(true); return; }
  const a = innerWidth / innerHeight, p = a < 1, by = forest.door.y, z = Math.max(8.6, 2.5 / (Math.tan(25 * Math.PI / 180) * (p ? a : (innerWidth - Math.min(430, innerWidth * 0.46)) / innerHeight)) + 2.5); camera.position.set(Math.sin(t * 0.11) * (p ? 0.12 : 0.4), by + (p ? 1.15 : 1.35), z); camera.lookAt(0, p ? by + 1.15 - (1.15 - 4.25 + 0.4663 * (z - 2.3)) / (z - 2.3) * z : by + 1.75, 0); rig.position.set(0, 0, 0); rig.quaternion.identity(); camera.updateMatrixWorld(true); }
function speed(dt, xr) {   // if it can't keep up: simpler light first, then fewer pixels
  if (mode === 'menu' || document.hidden) { slow = 0; return; } slow = clamp(slow + (dt > (xr ? 1 / 58 : 1 / 34) ? dt : -dt * 1.5), 0, 9); if (slow < 2.5) return; slow = 0; if (!G.uLite.value) G.uLite.value = 1; else if (!xr && res > 0.55) { res *= 0.8; resize(); }
}
function loop(time, frame) {
  const dt = clamp((time - last) / 1000, 0.001, 0.05); last = time; if (!game) return; const xr = renderer.xr.isPresenting && frame; step(dt, xr ? frame : null, time / 1000);
}
function step(dt, frame, now) {
  if (mode === 'menu') menuCamera(now);
  else if (frame) { readXR(frame, dt); if (game.frozen) { gorilla.velocity.set(0, 0, 0); gorilla.init(); } else { bodyStep(dt); gorilla.update(dt); unstick(dt); } rig.updateMatrixWorld(true); }
  else if (mode === 'flat') { readKeys(); walkStep(dt, game.t); camera.position.copy(pose.head); camera.quaternion.copy(pose.headQ); rig.updateMatrixWorld(true); }
  if (mode === 'menu') camAt.copy(camera.position); else camAt.copy(headWorld()); game.update(dt, camAt); if (shut) return; if (mode !== 'menu') audio.listen(headWorld(), headWorldQ()); else audio.listen(camera.position, camera.quaternion); if ((awakeIn -= dt) < 0) { awakeIn = 2; if (mode !== 'menu' || mic.on) audio.wake(); }
  if (mode === 'flat') { const p = game.prompt; $('take').hidden = !p; if (game.map === CLOUDS) { $('berries').hidden = game.phase !== 'calm' || game.heaven.ghost.visible; const v = game.phase === 'calm' ? game.heaven.p : 0; $('patience').style.transform = `scaleX(${v.toFixed(3)})`; $('patience').classList.toggle('late', v < 0.3); } }
  for (const c of game.lv ? game.lv.c.chunks : chunks) { const d = c.geometry.boundingSphere.center.distanceTo(camAt) - c.geometry.boundingSphere.radius; if (game.map !== CLOUDS) c.visible = d < (G.uLite.value ? 40 : 50); c.renderOrder = clamp(Math.ceil(d / 4), 0, 25); }   // (nothing past the fog, and the near things first: they hide the rest)
  speed(dt, !!frame);
  renderer.render(scene, camera);
}

// ---- in and out
const hud = (n, digits) => { if (digits) [...$('digits').children].forEach((c, i) => { c.textContent = digits[i] ?? ''; c.classList.toggle('on', digits[i] !== null); }); [...$('hud').children].forEach((c, i) => c.classList.toggle('on', i < n)); [...$('berries').querySelectorAll('b')].forEach((c, i) => c.classList.toggle('on', i < n)); }, thing = () => 'Take the ' + (game.map === CLOUDS ? 'strawberry' : game.map === SCHOOL ? 'number' : 'note');
function mapped() { const up = game.map === CLOUDS; document.body.classList.toggle('sky', up); for (const b of $('maps').children) b.setAttribute('aria-checked', String(+b.dataset.map === game.map)); $('take').textContent = touch ? thing() : 'E   ' + thing(); if (mode === 'flat') { $('hud').hidden = game.map !== WOODS; $('digits').hidden = game.map !== SCHOOL; $('berries').hidden = !up; $('touch').hidden = !touch || bee(); $('keys').hidden = touch || bee(); $('beeKeys').hidden = !touch; } resize(); }
function chooseMap(n) { const theirs = F().on && F().roomMap; if (theirs) n = theirs; else store.set('map', n); if (game.want === n && game.map === n) return; game.want = n; if (mode === 'menu') game.menu(); }
const F = () => game.friends;
function showMenu() { if (shut) return; mode = 'menu'; walk.on = true; $('menu').hidden = false; for (const id of ['hud', 'digits', 'berries', 'touch', 'take', 'keys', 'corner', 'bee']) $(id).hidden = true; if (document.pointerLockElement) document.exitPointerLock(); resize(); game.menu(); }
function controls() { $('touch').hidden = !touch || bee(); $('beeKeys').hidden = !touch; $('corner').hidden = false; drawMute(); $('take').textContent = touch ? thing() : 'E   ' + thing(); $('keys').hidden = touch || bee(); if (bee()) resize(); }
function begin(m) { mode = m; $('menu').hidden = true; walk.on = m === 'flat'; if (m === 'flat') { mapped(); $('keys').textContent = 'WASD to move, Shift to run, Space to jump, mouse to look, Q to leave' + (F().on ? ', M for your mic' : ''); $('keys').style.opacity = 1; setTimeout(() => { $('keys').style.opacity = 0; }, 9000); controls(); } F().play(true, game.want); game.begin(); clearTimeout(remind); remind = setTimeout(() => { if (mode === m && F().on && (m === 'vr' || !mic.on)) game.note2(`your mic is ${talking() ? 'on' : 'off'}${m === 'vr' ? '. X changes it' : touch ? '' : '. M changes it'}`); }, 11000); }
let remind = 0; const talking = () => mic.on && !mic.muted, drawMute = () => { $('mute').hidden = !F().on; $('mute').textContent = talking() ? 'Mic on' : 'Mic off'; $('mute').classList.toggle('off', !talking()); };
async function muteMe() {   // X, M, or the button: works even if you never turned the mic on before
  if (!F().on || mic.going) return; if (mic.on) mic.muted = !mic.muted; else { if (mode === 'vr' && await navigator.permissions?.query({ name: 'microphone' }).then(p => p.state, () => 'granted') !== 'granted') return game.note2('leave VR and turn on your mic', undefined, true); await micOn(); }
  drawMute(); drawRoom(); if (mode !== 'menu') game.note2(talking() ? 'mic on' : mic.on ? 'mic off' : /blocked/.test(micWhy) ? 'your mic is blocked' : /No mic/.test(micWhy) ? 'no mic found' : "the mic didn't start", undefined, true);
}
$('mute').addEventListener('click', muteMe); $('leave').addEventListener('click', () => showMenu());
$('flat').addEventListener('click', async () => { $('flat').disabled = true; lock(); if (touch) { try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => { }); } catch { } } await audio.start(+$('vol').value); $('flat').disabled = false; begin('flat'); });
$('vr').addEventListener('click', async () => {
  $('vr').disabled = true; const snd = audio.start(+$('vol').value);
  try { const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] }); await snd; await renderer.xr.setSession(s); s.addEventListener('end', () => { showMenu(); }); game.snow.material.uniforms.uH.value = 1700; begin('vr'); waitForHead(); } catch (e) { console.error(e); $('line').textContent = "VR didn't start. Put the headset on and press Enter VR again."; showMenu(); } $('vr').disabled = false;
});
function waitForHead() { const h = pose.head.clone(); let n = 0; const id = setInterval(() => { if (++n > 40 || pose.head.distanceTo(h) > 1e-4) { clearInterval(id); if (mode === 'vr') game.spawn(); } }, 50); }   // (the first real head position puts you on the ground)
addEventListener('keydown', e => { if (e.code === 'KeyQ' && playing()) showMenu(); });
document.addEventListener('visibilitychange', () => { if (renderer.xr.isPresenting || !game) return; audio.suspend(document.hidden); if (mode !== 'menu') F().play(!document.hidden); });   // (a hidden page stops running, so somebody else has to be host)
$('vol').value = store.get('vol', 1); $('turn').value = store.get('turn', '45'); $('vol').addEventListener('input', e => { audio.setScareVolume(+e.target.value); store.set('vol', e.target.value); }); $('turn').addEventListener('change', e => store.set('turn', e.target.value));

// ===== Loading in: a code, a name, a skin, and which server
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', tidyCode = v => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), page = id => { for (const s of ['lobby', 'ready', 'servers']) $(s).hidden = s !== id; $('menu').scrollTop = 0; };
const saved = () => { try { return JSON.parse(store.get('servers', '[]')).filter(s => s && s.url); } catch { return []; } }; const boxed = (() => { try { return self !== top; } catch { return true; } })(); let servers = [], chosen = null, here = null, names = '';
const status = (t, bad) => { $('status').textContent = t; $('status').classList.toggle('bad', !!bad); };
function gather() { const seen = new Set(); servers = [...(here ? [here] : []), ...(boxed ? [] : window.NOEL_SERVERS || []).map(s => ({ name: String(s.name || 'Server').slice(0, 30), url: tidy(s.url) })), ...saved().map(s => ({ ...s, mine: true }))].filter(s => s.url && !seen.has(s.url) && seen.add(s.url)); const want = store.get('server', ''); chosen = servers.find(s => s.url === want) || servers[0] || null; drawServers(); }
function drawServers() {
  $('server').textContent = chosen ? `Server: ${chosen.name}` : 'Add a server'; $('enter').disabled = !chosen || tidyCode($('code').value).length < 2; $('server').hidden = boxed; if (!chosen) status(boxed ? "Codes don't work in this preview. To play with friends, open " + ((window.NOEL_SERVERS || [])[0]?.url || 'the game from its server').replace('https://', '') + '. You can play alone here.' : "Playing with friends needs a server. Add one and the code box works. Playing alone doesn't need it."); else if (/needs a server/.test($('status').textContent)) status('');
  $('list').replaceChildren(...servers.map(s => { const d = document.createElement('div'), b = document.createElement('button'), n = document.createElement('small'); b.className = 'pick'; b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(s === chosen)); b.textContent = s.name; n.textContent = `${s.url.replace(/^https?:\/\//, '')}${s.state ? ' (' + s.state + ')' : ''}`; b.append(n); b.onclick = () => { store.set('server', s.url); chosen = s; drawServers(); check(s); }; d.append(b); if (s.mine) { const x = document.createElement('button'); x.className = 'link'; x.type = 'button'; x.textContent = 'Remove'; x.onclick = () => { store.set('servers', JSON.stringify(saved().filter(q => q.url !== s.url))); gather(); }; d.append(x); } return d; }));
}
async function check(s) { if (s.state === 'ready') return true; s.state = 'waking up, this can take a minute'; drawServers(); const v = await awake(s.url), ok = v >= VERSION; s.old = !!v && !ok; s.state = ok ? 'ready' : v ? 'needs an update' : 'not answering'; drawServers(); return ok; }
$('server').onclick = () => { page('servers'); for (const s of servers) if (!s.state) check(s); }; $('done').onclick = () => page('lobby');
$('add').onsubmit = async e => { e.preventDefault(); const url = tidy($('addr').value), note = (t, bad) => { $('addNote').textContent = t; $('addNote').classList.toggle('bad', !!bad); }; if (!url || !/[.:]/.test(url.slice(8))) return note("That doesn't look like an address. It should look like noel-abcd.onrender.com", true); note('Looking for it. A free server can take a minute to wake up.'); if (!await awake(url)) return note('No NOEL server answered there. Check the address, then try again.', true); const l = saved().filter(s => s.url !== url); l.push({ name: new URL(url).hostname.split('.')[0], url }); store.set('servers', JSON.stringify(l)); store.set('server', url); $('addr').value = ''; note('Added.'); gather(); const s = servers.find(s => s.url === url); if (s) { s.state = 'ready'; drawServers(); } };
$('code').addEventListener('input', e => { const v = tidyCode(e.target.value); if (v !== e.target.value) e.target.value = v; $('enter').disabled = !chosen || v.length < 2; }); $('dice').onclick = () => { $('code').value = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join(''); $('enter').disabled = !chosen; };
const who = () => ({ code: tidyCode($('code').value), name: $('name').value.trim() || 'Somebody', skin: game.skin }), WHY = { full: 'That room is full. It holds 8.', code: 'Codes need at least 2 letters or numbers.', old: 'This page is older than the server. Reload it.', behind: 'That server is older than this page. Whoever runs it has to update it.', down: "Couldn't reach the server. Try again in a minute." };
$('join').onsubmit = async e => {
  e.preventDefault(); if (!chosen || $('enter').disabled) return; $('code').blur(); audio.start(+$('vol').value); $('enter').disabled = true; const s = chosen; if (store.get('mic', 'on') !== 'off') micOn(); status(s.state === 'ready' ? 'Joining…' : 'Waking the server up. This can take a minute.');
  try { if (!await check(s)) throw new Error(s.old ? 'behind' : 'down'); status('Joining…'); await F().join(s.url, who()); store.set('code', who().code); status(''); ready(); } catch (err) { mic.stop(); status(WHY[err.message] || WHY.down, true); if (err.message === 'down') s.state = ''; } $('enter').disabled = false;
};
$('alone').onclick = () => { audio.start(+$('vol').value); F().leave(); mic.stop(); ready(); }; $('back').onclick = () => { F().leave(); mic.stop(); page('lobby'); };
function ready() { page('ready'); for (const b of $('maps').children) b.disabled = false; drawRoom(); if (!F().on || !F().roomMap) chooseMap(realMap(+store.get('map', WOODS))); }
function drawRoom() {
  const f = F(), on = f.on || f.wanted; $('room').hidden = !on; if (!on) return; $('big').textContent = f.code || f.me.code; const li = (name, sub, p) => { const l = document.createElement('li'); l.append(name); const s = document.createElement('small'); s.textContent = sub; l.append(s); if (p) { const b = document.createElement('button'); b.className = 'link'; b.textContent = p.mouth.muted ? 'Unmute' : 'Mute'; b.onclick = () => f.mute(p.id); l.append(b); } return l; };
  $('who').replaceChildren(li(f.me.name, f.on ? 'you' : 'lost the server, trying again'), ...[...f.peers.values()].map(p => li(p.name, p.playing ? PLACE[p.map] : 'getting ready', p))); [...$('who').children].forEach((l, i) => { l.dataset.id = i ? [...f.peers.keys()][i - 1] : 'me'; }); drawMic(); const theirs = mode === 'menu' && f.roomMap; for (const b of $('maps').children) b.disabled = !!theirs && +b.dataset.map !== theirs; if (theirs && theirs !== game.want) chooseMap(theirs);
}
// the microphone: asked for as soon as you join a room (the browser asks you first), and it always says how it's going
const ua = navigator.userAgent, ALLOW = /OculusBrowser|Quest/.test(ua) ? 'Press the icon at the left of the web address, find Microphone, choose Allow, then reload the page.' : /iPad|iPhone|Macintosh.*Safari/.test(ua) && navigator.maxTouchPoints > 1 ? 'Reload the page and press Allow when it asks. If it never asks, press the button at the left of the web address, then Website Settings, then Microphone, then Allow.' : 'Press the icon next to the web address, allow the microphone, then reload the page.';
const NOMIC = { NotAllowedError: 'Your mic is blocked, so nobody can hear you. ' + ALLOW, SecurityError: 'Your mic is blocked, so nobody can hear you. ' + ALLOW, NotFoundError: 'No mic was found. Connect one, then press Turn on your mic.', NotReadableError: 'Another app is using your mic. Close it, then press Turn on your mic.', AbortError: 'Another app is using your mic. Close it, then press Turn on your mic.' }; let micWhy = '';
async function micOn() {
  micWhy = ''; const p = mic.start(); drawMic(); try { await p; store.set('mic', 'on'); } catch (e) { if (e.message !== 'stopped') { console.warn('mic:', e.name, e.message); micWhy = e.message === 'none' ? "This app can't use your mic. Open the game in Safari, Chrome or the Quest browser." : NOMIC[e.name] || `The mic didn't start (${e.name}). Press Turn on your mic to try again.`; } } drawMic(); drawMute();
}
function drawMic() { const say = mic.on ? mic.silent ? ["Your mic is on, but it's completely silent. Check it isn't muted, and that your device lets this browser use it.", 1] : mic.muted ? ['Your mic is muted.', 1] : ['Your mic is on. Everyone in this room can hear you. Talk, and the bar moves.'] : mic.going ? ['Press Allow, so your friends can hear you.'] : micWhy ? [micWhy, 1] : ["Your mic is off. Your friends can't hear you.", 1]; if ($('micNote').textContent !== say[0]) $('micNote').textContent = say[0]; $('micNote').classList.toggle('bad', !!say[1]); $('mic').textContent = mic.on ? mic.muted ? 'Unmute your mic' : 'Turn mic off' : 'Turn on your mic'; $('mic').disabled = !!mic.going; $('meter').hidden = !talking(); }
mic.onchange = () => { micWhy = 'Your mic stopped. Press Turn on your mic.'; drawMic(); drawMute(); if (mode !== 'menu') game.note2('your mic stopped'); };
$('mic').onclick = () => { audio.start(+$('vol').value); if (mic.on && mic.muted) { mic.muted = false; return drawMic(); } if (mic.on) { mic.stop(); store.set('mic', 'off'); micWhy = ''; return drawMic(); } micOn(); };
setInterval(() => { if (mode !== 'menu' || $('ready').hidden || !F().on) return; drawMic(); $('meter').firstElementChild.style.transform = `scaleX(${clamp(Math.sqrt(mic.level) * 2.2)})`; for (const l of $('who').children) { const p = F().peers.get(+l.dataset.id); l.classList.toggle('talks', p ? p.mouth.level > 0.02 : talking() && mic.level > 0.01); } }, 90);
$('invite').onclick = async () => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('room', F().code); if (chosen && chosen !== here && !(window.NOEL_SERVERS || []).some(s => tidy(s.url) === chosen.url)) u.searchParams.set('server', chosen.url); try { if (touch && navigator.share) await navigator.share({ title: 'NOEL', url: u.href }); else { await navigator.clipboard.writeText(u.href); $('invite').textContent = 'Link copied'; setTimeout(() => { $('invite').textContent = 'Invite'; }, 2500); } } catch (e) { if (e.name !== 'AbortError') $('line').textContent = u.href; } };
for (const b of $('maps').children) b.onclick = () => chooseMap(+b.dataset.map);
// ---- the angel shuts the game. A website is allowed to close itself only if another page opened it, so when the browser says no, it leaves instead: an empty page, and the game's gone
let shut = false;
function shutDown() {
  shut = true; store.set('shut', '1'); try { F().leave(); mic.stop(); } catch { } audio.suspend(true); renderer.setAnimationLoop(null); const s = renderer.xr.getSession(), gone = () => {
    document.title = '\u200b'; document.body.replaceChildren(); document.body.style.background = '#000'; addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); try { window.close(); } catch { }
    setTimeout(() => { if (window.closed) return; const app = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone; if (boxed || app) setTimeout(() => addEventListener('pointerdown', () => location.reload(), { once: true }), 1500); else location.href = 'about:blank'; }, 300);   // (as an app there's nowhere to go back to: it stays black until you touch it)
  }; if (s) s.end().catch(() => { }).finally(gone); else { if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => { }); if (document.pointerLockElement) document.exitPointerLock(); gone(); }
}
function setSkin(i) { game.look(i); store.set('skin', i); [...$('skins').children].forEach((b, k) => b.setAttribute('aria-checked', String(k === i))); }
function lobby() {
  $('name').value = store.get('name', '') || 'Player' + (10 + Math.floor(Math.random() * 90)); $('name').addEventListener('change', () => store.set('name', $('name').value.trim())); for (const id of ['name', 'code', 'addr']) $(id).addEventListener('blur', () => setTimeout(() => scrollTo(0, 0), 60));   // (iPhones leave the page pushed up after the keyboard)
  $('skins').append(...SKINS.map((s, i) => { const b = document.createElement('button'), c = document.createElement('canvas'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', s.name); c.width = 68; c.height = 78; swatch(i, c); b.append(c); b.onclick = () => setSkin(i); return b; })); setSkin(clamp(+store.get('skin', 0) | 0, 0, SKINS.length - 1));
  $('code').value = tidyCode(Q.get('room') || store.get('code', '')); const s = tidy(Q.get('server')); if (Q.get('server') && s && !saved().some(q => q.url === s)) { store.set('servers', JSON.stringify([...saved(), { name: new URL(s).hostname.split('.')[0], url: s }])); store.set('server', s); }
  F().onchange = () => { drawRoom(); game.board(); if (!F().on && !F().wanted && !$('ready').hidden && !$('room').hidden) drawRoom(); }; gather(); if (chosen) check(chosen);   // (wake it up while they're still typing)
  if (!servers.some(s => s.url === location.origin)) awake(location.origin, 8000).then(v => { if (v >= VERSION) { here = { name: 'This website', url: location.origin, state: 'ready' }; gather(); } });
}

(async () => {
  await Promise.all(['40px "Special Elite"', '40px "Reenie Beanie"'].map(f => document.fonts.load(f).catch(() => { }))); await new Promise(r => setTimeout(r, 30));
  const woods = new THREE.Group(); scene.add(woods); forest = buildForest(woods); forest.root = woods; walk.ladders = forest.ladders; game = new Game(scene, forest); game.onHud = hud; game.onMap = mapped; game.onBee = resize; game.onClose = shutDown; game.buzz = (s, ms, hand) => buzz(s, ms, hand); chunks = woods.children.filter(c => c.userData.chunk); showMenu(); lobby(); if (store.get('shut')) { store.set('shut', ''); $('shut').hidden = false; } if (Q.has('debug')) window.NOEL = { THREE, game, forest, scene, camera, renderer, rig, pose, walk, gorilla, step, begin, chooseMap, shutDown, get shut() { return shut; }, audio, mic, showMenu, headWorld, teleport, hold: () => renderer.setAnimationLoop(null) };
  renderer.setAnimationLoop(loop); await audio.preload(); const vr = await navigator.xr?.isSessionSupported?.('immersive-vr').catch(() => false); $('flat').textContent = vr ? 'Play without VR' : 'Play on this screen'; $('flat').classList.toggle('red', !vr); $('flat').disabled = false;
  $('vr').hidden = !vr; $('turnRow').hidden = !vr; $('line').textContent = '';
})();
