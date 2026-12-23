// ===== Voices. Yours goes to the others through the server in small pieces; theirs comes out of their heads. The last five seconds
// each person SAID (not the silence) stay in this game's memory, because sometimes something else says them again. Never saved, never sent on.
import * as audio from './audio.js';
export const RATE = 16000, FRAME = 640;
const KEEP = RATE * 5, enc = v => { let s = Math.max(-1, Math.min(1, v)) * 32635, m = s < 0 ? 0x80 : 0; if (s < 0) s = -s; s += 132; let e = 7; for (let k = 0x4000; e > 0 && !(s & k); k >>= 1) e--; return ~(m | e << 4 | (s >> e + 3) & 15) & 255; };
const DEC = Float32Array.from({ length: 256 }, (_, i) => { const u = ~i & 255, e = u >> 4 & 7, s = ((u & 15) * 8 + 132 << e) - 132; return (u & 128 ? -s : s) / 32768; });   // (mu-law: a phone line's worth of quality, which suits this)
export const pack = (f, n) => { const b = new Uint8Array(f.length + 2); b[0] = 1; b[1] = n & 255; for (let i = 0; i < f.length; i++) b[i + 2] = enc(f[i]); return b; }, unpack = b => { const f = new Float32Array(b.length); for (let i = 0; i < b.length; i++) f[i] = DEC[b[i]]; return f; };
export const loudness = f => { let s = 0; for (const v of f) s += v * v; return Math.sqrt(s / f.length); };
export class Memory {   // the last five seconds of talking
  constructor() { this.b = new Float32Array(KEEP); this.n = 0; }
  add(f) { for (const v of f) this.b[this.n++ % KEEP] = v; }
  get secs() { return Math.min(this.n, KEEP) / RATE; }
  clip() { const r = audio.room(), n = Math.min(this.n, KEEP); if (!r || n < RATE * 0.35) return null; const c = r.ctx.createBuffer(1, n, RATE), d = c.getChannelData(0), a = this.n > KEEP ? this.n % KEEP : 0; let top = 0.02; for (let i = 0; i < n; i++) { d[i] = this.b[(a + i) % KEEP]; top = Math.max(top, Math.abs(d[i])); } const k = Math.min(12, 0.95 / top); for (let i = 0; i < n; i++) d[i] *= k * Math.min(1, i / 160, (n - i) / 160); return c; }
}
let ready = null; const load = ctx => ready ||= ctx.audioWorklet ? ctx.audioWorklet.addModule(new URL('./voice-worklet.js', import.meta.url).href) : Promise.reject(new Error('no worklet'));
export class Mouth {   // where somebody else's voice comes out
  constructor() { this.memory = new Memory(); this.level = 0; this.muted = false; this.hush = false; this.heardAt = -9; const r = audio.room(); if (r) load(r.ctx).then(() => { if (this.over) return; const c = r.ctx; this.node = new AudioWorkletNode(c, 'noel-voice', { numberOfInputs: 0, outputChannelCount: [1] }); this.g = c.createGain(); this.g.gain.value = 1.5; this.p = c.createPanner(); this.p.panningModel = 'HRTF'; this.p.distanceModel = 'inverse'; this.p.refDistance = 2.5; this.p.rolloffFactor = 1.1; this.node.connect(this.g); this.g.connect(this.p); this.p.connect(r.world); this.quiet(); }).catch(() => { }); }
  hear(bytes) { const f = unpack(bytes); this.level = Math.max(this.level, loudness(f)); if (!this.muted) this.memory.add(f); if (this.node && !this.muted) this.node.port.postMessage(f); }
  quiet() { if (this.g) this.g.gain.value = this.muted || this.hush ? 0 : 1.5; }
  at(v, dt) { if (this.p) audio.move(this.p, v); this.level = Math.max(0, this.level - dt * 0.5); }
  end() { this.over = true; if (this.node) { this.node.port.postMessage('end'); this.node.disconnect(); this.p.disconnect(); } }
}
export function say(clip, at, { rate = 1, vol = 1, wait = 0 } = {}) {   // somebody's words, out of something that isn't them
  const r = audio.room(); if (!r || !clip) return null; const c = r.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createPanner(), w = c.createWaveShaper(), curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 1.8) / Math.tanh(1.8); w.curve = curve; s.buffer = clip; s.playbackRate.value = rate; g.gain.value = vol; p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 3; p.rolloffFactor = 0.8; audio.move(p, at); s.connect(w); w.connect(g); g.connect(p); p.connect(r.scare); const t = c.currentTime + wait; s.start(t);
  return { secs: clip.duration / rate, droop(to, secs) { s.playbackRate.linearRampToValueAtTime(to, c.currentTime + secs); }, stop() { try { g.gain.setTargetAtTime(0, c.currentTime, 0.01); s.stop(c.currentTime + 0.08); } catch { } } };
}
// ---- your microphone. It only sends while you're talking
export const mic = { on: false, muted: false, memory: new Memory(), level: 0, send: null, stream: null,
  async start() {
    if (this.on) return true; const r = audio.room(); if (!r || !navigator.mediaDevices?.getUserMedia) throw new Error('none'); this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { }
    if (r.ctx.state !== 'running') r.ctx.resume().catch(() => { }); await load(r.ctx); this.src = r.ctx.createMediaStreamSource(this.stream); this.node = new AudioWorkletNode(r.ctx, 'noel-mic', { numberOfOutputs: 0 }); this.src.connect(this.node); let floor = 0.004, hold = 0, n = 0, before = [];
    this.node.port.onmessage = e => { const f = e.data, l = loudness(f); this.level = l; floor += (Math.min(l, 0.05) - floor) * (l < floor ? 0.2 : 0.004); if (l > Math.max(0.007, floor * 2.6)) hold = 9; else if (hold > 0) hold--; if (this.muted) { before = []; return; } if (!hold) { before.push(f); if (before.length > 2) before.shift(); return; } for (const q of [...before, f]) { this.memory.add(q); this.send?.(pack(q, n++)); } before = []; }; this.on = true; this.muted = false; return true;
  },
  stop() { this.on = false; if (this.node) { this.node.port.onmessage = null; this.src.disconnect(); this.node = null; } for (const t of this.stream?.getTracks() || []) t.stop(); this.stream = null; } };
