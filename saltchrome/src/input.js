// ===== Keys, mouse, gamepad and touch, all turned into the same handful of wishes
import { clamp } from './core.js';
export const key = {}, hit = new Set();          // held keys, and things pressed since the last frame
export const I = { fwd: 0, side: 0, thr: 0, brk: 0, str: 0, hand: false, run: false, slow: false, horn: false, back: false, lx: 0, ly: 0, pad: false, touch: false, live: false };
export const tch = { on: false, sx: 0, sy: 0, hand: 0, horn: 0, slow: 0, run: 0 };
const ACT = { KeyF: 'enter', KeyE: 'enter', Enter: 'enter', KeyC: 'cam', KeyR: 'flip', KeyN: 'radio', KeyM: 'map', KeyG: 'job', KeyT: 'tune' };
let cv, drag = null;
export function listen(canvas) {
  cv = canvas; addEventListener('keydown', e => { if (e.target.closest?.('input,select,textarea') && e.code !== 'Escape') return; if (e.ctrlKey || e.metaKey || e.altKey) return; if (!e.repeat && ACT[e.code]) hit.add(ACT[e.code]); if (!e.repeat && e.code === 'Space') hit.add('jump'); key[e.code] = true; if (I.live && /^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); });
  addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; drag = null; });
  addEventListener('mousemove', e => { if (!I.live) return; if (document.pointerLockElement === cv || drag) { I.lx += clamp(e.movementX, -90, 90); I.ly += clamp(e.movementY, -90, 90); } });
  cv.addEventListener('mousedown', e => { if (!I.live || tch.on) return; drag = e; if (document.pointerLockElement !== cv) try { const p = cv.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* the page may not be allowed to; dragging still works */ } }); addEventListener('mouseup', () => { drag = null; }); cv.addEventListener('contextmenu', e => e.preventDefault());
  // One finger anywhere that isn't a button turns the camera
  let id = null, px = 0, py = 0; cv.addEventListener('touchstart', e => { e.preventDefault(); if (id !== null) return; const t = e.changedTouches[0]; id = t.identifier; px = t.clientX; py = t.clientY; }, { passive: false }); cv.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === id) { I.lx += (t.clientX - px) * 2.2; I.ly += (t.clientY - py) * 2.2; px = t.clientX; py = t.clientY; } }, { passive: false }); for (const n of ['touchend', 'touchcancel']) cv.addEventListener(n, e => { for (const t of e.changedTouches) if (t.identifier === id) id = null; });
}
// One thumb drives: any push that isn't backwards goes, straight back brakes and then reverses, and to the side steers with a little less power
const push = (x, y) => { const m = Math.min(1, Math.hypot(x, y) * 1.1), a = Math.atan2(Math.abs(x), -y) * 57.3; return !m ? 0 : m * (a < 55 ? 1 : a < 100 ? 1 - .5 * (a - 55) / 45 : a < 125 ? .5 - 1.5 * (a - 100) / 25 : -1); };
const was = {}, dz = (v, d = .14) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
export function readInput(dt, inCar) {
  const k = key, up = k.KeyW || k.ArrowUp ? 1 : 0, dn = k.KeyS || k.ArrowDown ? 1 : 0, lf = k.KeyA || k.ArrowLeft ? 1 : 0, rt = k.KeyD || k.ArrowRight ? 1 : 0;
  I.fwd = up - dn; I.side = rt - lf; I.brk = 0; let thr = up - dn, str = lf - rt, ana = false; I.hand = !!k.Space; I.run = !!(k.ShiftLeft || k.ShiftRight); I.slow = !!(k.KeyQ || k.CapsLock) || (inCar && I.run); I.horn = !!k.KeyH; I.back = !!k.KeyB;
  if (tch.on) { if (inCar) { thr = push(tch.sx, tch.sy); if (tch.sx) { str = -Math.sign(tch.sx) * Math.abs(tch.sx) ** 1.5; ana = true; } if (!tch.sx && !tch.sy) I.brk = .4; I.hand ||= !!tch.hand; } else { I.side = tch.sx; I.fwd = -tch.sy; I.run ||= Math.hypot(tch.sx, tch.sy) > .92; } I.horn ||= !!tch.horn; I.slow ||= !!tch.slow; }
  let g = null; try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { g = p; break; } } catch { /* gamepads may be blocked in a frame */ }
  if (g) { const b = i => g.buttons[i]?.value || 0, x = dz(g.axes[0]), y = dz(g.axes[1]), rx = dz(g.axes[2]), ry = dz(g.axes[3]); if (Math.abs(x) + Math.abs(y) + b(7) + b(6) + b(0) > .1) I.pad = true; if (inCar) { if (b(7) || b(6)) { thr = b(7) - b(6); I.brk = 0; } else if (Math.abs(y) > .3) { thr = -y; I.brk = 0; } if (x) { str = -Math.sign(x) * Math.abs(x) ** 1.4; ana = true; } I.hand ||= b(0) > .5; } else if (x || y) { I.side = x; I.fwd = -y; I.run ||= b(0) > .5 || Math.hypot(x, y) > .95; }
    I.horn ||= b(10) > .5; I.slow ||= b(1) > .5; I.back ||= b(11) > .5; I.lx += rx * dt * 900; I.ly += ry * dt * 620; for (const [i, a] of [[3, 'enter'], [2, inCar ? 'flip' : 'jump'], [8, 'cam'], [9, 'pause'], [12, 'map'], [15, 'radio'], [13, 'job']]) { const d = b(i) > .5; if (d && !was[i]) hit.add(a); was[i] = d; } }
  I.thr = thr; const rate = ana ? 14 : str === 0 ? 7.5 : Math.sign(str) !== Math.sign(I.str) ? 9 : 4.2; const d = str - I.str; I.str += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
}
