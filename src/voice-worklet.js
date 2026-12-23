// Runs on the sound thread. noel-mic turns the microphone into 40 ms pieces at 16 kHz; noel-voice plays such pieces back smoothly.
const RATE = 16000, FRAME = 640;
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Float32Array(FRAME); this.n = 0; this.sum = 0; this.k = 0; this.ph = 0; this.dc = 0; }
  process(inputs) { const c = inputs[0], x = c && c[0]; if (x) for (let i = 0; i < x.length; i++) { const v = c[1] ? x[i] + c[1][i] : x[i]; this.dc += (v - this.dc) * 0.002; this.sum += v - this.dc; this.k++; this.ph += RATE / sampleRate; if (this.ph >= 1) { this.ph -= 1; this.out[this.n++] = this.sum / this.k; this.sum = 0; this.k = 0; if (this.n === FRAME) { this.port.postMessage(this.out.slice()); this.n = 0; } } } return true; }
}
class Voice extends AudioWorkletProcessor {
  constructor() { super(); this.N = RATE * 2; this.b = new Float32Array(this.N); this.w = 0; this.r = 0; this.on = false; this.g = 0; this.live = true; this.port.onmessage = e => { if (e.data === 'end') { this.live = false; return; } for (const v of e.data) { this.b[this.w % this.N] = v; this.w++; } }; }
  process(_, outputs) {
    const o = outputs[0][0], step = RATE / sampleRate; let have = this.w - this.r; if (!this.on && have >= 1920) this.on = true; if (have > 9600) this.r = this.w - 3200;   // (120 ms in hand before it starts; if it falls behind, skip ahead)
    for (let i = 0; i < o.length; i++) { const f = Math.floor(this.r); if (this.on && this.w - f < 3) this.on = false; this.g += ((this.on ? 1 : 0) - this.g) * 0.02; if (this.w - f >= 2 && (this.on || this.g > 0.01)) { const t = this.r - f; o[i] = (this.b[f % this.N] * (1 - t) + this.b[(f + 1) % this.N] * t) * this.g; this.r += step; } else o[i] = 0; } return this.live;
  }
}
registerProcessor('noel-mic', Mic); registerProcessor('noel-voice', Voice);
