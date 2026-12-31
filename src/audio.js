// ===== Sound: everything placed around your head (HRTF), with a limiter at the end so nothing ever clips. His scream is short, and not much louder than the rest.
import { V3, rand, pick } from './util.js';
const NAMES = ['wind', 'drone', 'heart', 'snow0', 'snow1', 'snow2', 'wood0', 'wood1', 'wood2', 'stone', 'ice', 'stomp0', 'stomp1', 'stomp2', 'note', 'sting', 'riser', 'boom', 'crack', 'whisper', 'breath', 'bells', 'toll', 'paper', 'out', 'creak', 'pop', 'giggle', 'crows', 'win', 'musicbox', 'chase', 'heaven', 'hum', 'berry', 'ping', 'puff0', 'puff1', 'puff2'];
const LOOP = { wind: 14, drone: 16, chase: 6, heaven: 32, hum: 8 }, B = {};
let ctx = null, master, world, scare, amb, rest, solid, held = null;
export const NOTE = 0.45;   // how long his scream is, in seconds
export const room = () => ctx ? { ctx, world, scare } : null;   // (for the voices)
export const sound = { ready: false, log: [] };
const raw = {}; export const preload = () => Promise.all(NAMES.map(n => fetch(`audio/${n}.mp3`).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => { raw[n] = b; }).catch(() => console.warn('sound missing:', n))));
export async function start(scareVol = 1) {   // (call it from a click: browsers won't make a sound before one)
  if (!listening) session('playback');
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C({ latencyHint: 'interactive' });
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 16; lim.attack.value = 0.002; lim.release.value = 0.18;
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(lim); lim.connect(ctx.destination);
    world = ctx.createGain(); amb = ctx.createGain(); scare = ctx.createGain(); rest = ctx.createGain(); rest.connect(master); for (const g of [world, amb, scare]) g.connect(rest); world.gain.value = 0.75; amb.gain.value = 0.55;
    solid = ctx.createGain(); solid.connect(ctx.destination);   // (his scream goes straight out: nothing may push it up or down)
  }
  setScareVolume(scareVol); if (ctx.state !== 'running') ctx.resume().catch(() => { });
  if (!sound.ready) { await Promise.all(Object.entries(raw).map(([n, b]) => new Promise(ok => { const done = a => { if (a) B[n] = a; delete raw[n]; ok(); }; try { const p = ctx.decodeAudioData(b, done, () => done()); if (p && p.catch) p.catch(() => { }); } catch { done(); } }))); sound.ready = true; }
}
export async function need(name) {   // one of the sounds that only come when they're wanted (there are a hundred words)
  if (!ctx || B[name]) return; try { const b = await (await fetch(`audio/${name}.mp3`)).arrayBuffer(); B[name] ||= await new Promise((ok, no) => { const p = ctx.decodeAudioData(b, ok, no); p?.catch?.(no); }); } catch { console.warn('sound missing:', name); }
}
const session = type => { try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { } };   // (iPhones and iPads: 'playback' makes sound even with the silent switch on)
let listening = false; export const capture = on => { listening = on; session(on ? 'play-and-record' : 'playback'); };   // (but Safari won't open the microphone in that mode, so it has to be changed BEFORE asking for it)
export const wake = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => { }); };
export const setScareVolume = v => { if (scare) { scare.gain.value = v * 0.6; solid.gain.value = v * 0.8; } };
export const suspend = on => { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => { }); };
function out(kind) { return kind === 'solid' ? solid : kind === 'scare' ? scare : kind === 'amb' ? amb : world; }
// play('stomp0', { at: V3, vol, rate, bus: 'scare', ref: metres where it's full volume, wait: seconds })
export function play(name, o = {}) {
  sound.log.push([name, o.bus || '', o.vol ?? 1]); if (sound.log.length > 60) sound.log.shift();
  const b = B[name]; if (!ctx || !b) return null; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = (o.rate || 1) * (o.vary ? rand(1 - o.vary, 1 + o.vary) : 1); g.gain.value = o.vol ?? 1; s.connect(g); let p = null;
  if (o.at) { p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 2; p.rolloffFactor = o.roll || 1.2; move(p, o.at); g.connect(p); p.connect(out(o.bus)); } else g.connect(out(o.bus));
  if (o.loop) { s.loop = true; s.loopStart = LOOP[name] ? 0.3 : 0; s.loopEnd = LOOP[name] ? 0.3 + LOOP[name] : b.duration; } s.start(ctx.currentTime + (o.wait || 0), o.loop && LOOP[name] ? 0.3 : 0);
  const h = { gain(v, t = 0.4) { g.gain.setTargetAtTime(v, ctx.currentTime, t / 3); }, move(v) { if (p) move(p, v); }, rate(v, t = 1) { s.playbackRate.setTargetAtTime(v, ctx.currentTime, t / 3); }, stop(t = 0.1) { g.gain.setTargetAtTime(0, ctx.currentTime, t / 3); try { s.stop(ctx.currentTime + t * 2); } catch { } }, done: false }; s.onended = () => { h.done = true; s.disconnect(); g.disconnect(); if (p) p.disconnect(); }; return h;
}
// his scream: one short note, and while it lasts everything else is quieter
export function shriek(vol = 1) {
  held?.stop(0.01); held = play('note', { bus: 'solid', vol: vol * 0.88 }); if (!held) return null;
  const t = ctx.currentTime, g = rest.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(0.3, t, 0.006); g.setTargetAtTime(1, t + NOTE + 0.05, 0.3); return held;
}
export const move = (p, v) => { if (p.positionX) { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; } else p.setPosition(v.x, v.y, v.z); };
const F = new V3(), U = new V3();
export function listen(pos, q) { if (!ctx) return; const l = ctx.listener; F.set(0, 0, -1).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q); if (l.positionX) { l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z; l.forwardX.value = F.x; l.forwardY.value = F.y; l.forwardZ.value = F.z; l.upX.value = U.x; l.upY.value = U.y; l.upZ.value = U.z; } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(F.x, F.y, F.z, U.x, U.y, U.z); } }
const SURFS = [['snow0', 'snow1', 'snow2'], ['wood0', 'wood1', 'wood2'], ['stone'], ['ice'], ['puff0', 'puff1', 'puff2']];
export const tap = (surf, at, vol) => play(pick(SURFS[surf] || SURFS[0]), { at, vol, vary: 0.12, ref: 1 });
