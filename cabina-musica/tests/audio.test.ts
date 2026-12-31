import { describe, expect, it } from 'vitest';
import { detectBpm } from '../src/audio/bpm';
import { flatten, stepSeconds } from '../src/audio/timeline';
import { pluck } from '../src/audio/voices';
import { encodeWav } from '../src/audio/wav';
import { generateSong } from '../src/music/generator';
import { sectionSteps } from '../src/music/model';

const SR = 22050;
function clicks(bpm: number, first: number, secs = 40) {
  const d = new Float32Array(SR * secs);
  let k = 0;
  for (let t = first; t < secs - 0.2; t += 60 / bpm, k++) for (let i = 0; i < SR * 0.12; i++) d[Math.floor(t * SR) + i] += Math.sin((2 * Math.PI * 60 * i) / SR) * Math.exp(-i / (SR * 0.03));
  return d;
}

describe('audio', () => {
  it('detecta el tempo y el primer golpe', () => {
    for (const bpm of [74, 92.5, 100, 124, 128, 140]) {
      const r = detectBpm(clicks(bpm, 0.31), SR)!;
      expect(Math.abs(r.bpm - bpm), `${bpm} → ${r.bpm}`).toBeLessThan(0.3);
      const period = 60 / bpm, d = Math.abs(((r.beat - 0.31) % period + period) % period);
      expect(Math.min(d, period - d)).toBeLessThan(0.03);
    }
    expect(detectBpm(new Float32Array(SR * 20), SR)).toBeNull();
  });
  it('no confunde el dembow (3-3-2) con otro tempo', () => {
    const d = new Float32Array(SR * 40), step = 60 / 96 / 4;
    for (let s = 0; s * step < 39; s++) {
      const kick = s % 4 === 0, snare = [3, 6, 11, 14].includes(s % 16);
      for (let i = 0; i < SR * 0.1; i++) d[Math.floor(s * step * SR) + i] += Math.exp(-i / (SR * 0.03)) * ((kick ? Math.sin((2 * Math.PI * 60 * i) / SR) : 0) + (snare ? 0.7 * Math.sin(i * 1.7) : 0));
    }
    expect(detectBpm(d, SR)!.bpm).toBeCloseTo(96, 0);
  });
  it('la cuerda sale afinada', () => {
    for (const f of [82.41, 220, 440, 659.26]) {
      const d = pluck(f, 44100, 1.5, 0.55, 0.9965).subarray(8000);
      // autocorrelación con interpolación parabólica alrededor del periodo esperado
      const ac = (lag: number) => { let s = 0; for (let i = 0; i < 30000; i++) s += d[i] * d[i + lag]; return s; };
      const p = 44100 / f;
      let best = 0, bl = 0;
      for (let l = Math.floor(p * 0.9); l <= Math.ceil(p * 1.1); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
      const [a, b, c] = [ac(bl - 1), ac(bl), ac(bl + 1)];
      const lag = bl + (0.5 * (a - c)) / (a - 2 * b + c);
      expect(Math.abs(1200 * Math.log2(44100 / lag / f)), `${f} Hz`).toBeLessThan(8); // centésimas de semitono
    }
  });
  it('la línea de tiempo dura lo que dice', () => {
    const p = generateSong({ genre: 'house', seed: 3, energy: 0.8 });
    const { notes, seconds } = flatten(p);
    expect(seconds).toBeCloseTo(p.song.length * sectionSteps(p) * stepSeconds(p.bpm));
    expect(notes.every((n, i) => !i || n.t >= notes[i - 1].t)).toBe(true);
    expect(notes.at(-1)!.t).toBeLessThan(seconds);
  });
  it('escribe un WAV válido', async () => {
    const b = new DataView(await encodeWav([new Float32Array([0, 1]), new Float32Array([-1, 2])], 44100).arrayBuffer());
    expect(b.byteLength).toBe(44 + 8);
    expect(b.getUint32(24, true)).toBe(44100);
    expect([44, 46, 48, 50].map((o) => b.getInt16(o, true))).toEqual([0, -32767, 32767, 32767]);
  });
});
