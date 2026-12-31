// Makes him say every word in the spelling bee: node tools/make-words.mjs   (needs ffmpeg and pico2wave: apt install libttspico-utils)
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const T = mkdtempSync(join(tmpdir(), 'noel-words-')), OUT = new URL('../audio/', import.meta.url).pathname;
writeFileSync(join(T, 'w.mjs'), readFileSync(new URL('../src/wordlist.js', import.meta.url))); const { WORDS } = await import('file://' + join(T, 'w.mjs'));
// slower and lower than a person, in an empty room. Every one of them comes out the same loudness
const FX = 'silenceremove=start_periods=1:start_threshold=-46dB,areverse,silenceremove=start_periods=1:start_threshold=-46dB,areverse,aresample=44100,asetrate=44100*0.86,aresample=44100,asplit[a][b];[b]lowpass=1400,aecho=0.8:0.7:47|83|131:0.35|0.25|0.18,volume=0.45[c];[a]apad=pad_dur=0.5[d];[d][c]amix=duration=first:normalize=0,highpass=90,loudnorm=I=-17:TP=-2:LRA=7,aresample=32000,afade=t=in:d=0.01';
const HOW = { mirror: [105, 70], purple: [90, 85], witch: [90, 85], labyrinth: [105, 75] };   // (these came out mumbled the usual way)
const make = (name, say) => { const [high, fast] = HOW[name] || [82, 78]; const w = join(T, 'a.wav'); execFileSync('pico2wave', ['-l', 'en-US', '-w', w, `<pitch level="${high}"><speed level="${fast}">${say}</speed></pitch>`]); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-filter_complex', FX, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', `${OUT}w-${name}.mp3`]); };
for (const [w] of WORDS) make(w, w + '.'); make('_good', 'Good.'); make('_wrong', 'Wrong.'); make('_time', 'Too slow.');
rmSync(T, { recursive: true }); console.log(WORDS.length + 3, 'made');
