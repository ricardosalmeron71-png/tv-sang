// Todos los instrumentos se sintetizan aquí: no hay muestras que descargar y suenan sin internet.
import type { Inst } from '../music/model';
import { freq } from '../music/theory';

type Ctx = BaseAudioContext;
const noiseCache = new WeakMap<Ctx, AudioBuffer>();
const pluckCache = new Map<string, Float32Array<ArrayBuffer>>();
const bufCache = new WeakMap<Ctx, Map<string, AudioBuffer>>();

function noise(ctx: Ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

/** Cuerda pulsada (Karplus-Strong): ruido que da vueltas en un retardo afinado y se va apagando. */
export function pluck(f: number, sr: number, secs: number, bright: number, damp: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(sr * secs));
  const period = sr / f - 0.5; // el promedio de dos muestras retrasa medio paso
  const N = Math.floor(period), frac = period - N;
  const line = new Float32Array(N + 2);
  let seed = 1234567, lp = 0;
  for (let i = 0; i < line.length; i++) {
    seed = (seed * 16807) % 2147483647;
    lp += bright * ((seed / 2147483647) * 2 - 1 - lp);
    line[i] = lp;
  }
  let w = 0, prev = 0;
  const len = line.length;
  for (let i = 0; i < out.length; i++) {
    const a = line[(w - N + len) % len], b = line[(w - N - 1 + len) % len];
    const x = a + (b - a) * frac;
    const y = damp * 0.5 * (x + prev);
    prev = x;
    line[w] = y;
    w = (w + 1) % len;
    out[i] = x;
  }
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  const fade = Math.floor(sr * 0.05);
  for (let i = 0; i < out.length; i++) out[i] *= (0.9 / (peak || 1)) * Math.min(1, (out.length - i) / fade);
  return out;
}

/** Piano: parciales ligeramente desafinados hacia arriba (como cuerdas reales), los agudos se apagan antes. */
function pianoWave(f: number, sr: number): Float32Array<ArrayBuffer> {
  const secs = Math.min(3, 1.2 + 260 / f);
  const out = new Float32Array(Math.floor(sr * secs));
  const B = 0.0004;
  for (let k = 1; k <= 9; k++) {
    const fk = f * k * Math.sqrt(1 + B * k * k);
    if (fk > sr * 0.42) break;
    const amp = (k === 1 ? 1 : 0.75) / k ** 1.25 * (k === 7 ? 0.3 : 1);
    const dec = Math.exp(-(1.3 + k * 0.75 + f / 700) / sr);
    // Oscilador recursivo: mucho más rápido que llamar a Math.sin por muestra
    const c = 2 * Math.cos((2 * Math.PI * fk) / sr);
    let s1 = Math.sin((-2 * Math.PI * fk) / sr), s2 = Math.sin((-4 * Math.PI * fk) / sr), e = amp;
    for (let i = 0; i < out.length; i++) {
      const s = c * s1 - s2;
      s2 = s1; s1 = s;
      out[i] += s * e;
      e *= dec;
    }
  }
  const at = Math.floor(sr * 0.002), fade = Math.floor(sr * 0.08);
  for (let i = 0; i < out.length; i++) out[i] *= 0.42 * Math.min(1, i / at, (out.length - i) / fade);
  return out;
}

function cached(ctx: Ctx, kind: 'guitar' | 'bass' | 'piano', midi: number): AudioBuffer {
  let m = bufCache.get(ctx);
  if (!m) bufCache.set(ctx, (m = new Map()));
  const key = `${kind}:${midi}:${ctx.sampleRate}`;
  let b = m.get(key);
  if (!b) {
    let w = pluckCache.get(key);
    if (!w) {
      const f = freq(midi), sr = ctx.sampleRate;
      w = kind === 'guitar' ? pluck(f, sr, 2.4, 0.55, 0.9965) : kind === 'bass' ? pluck(f, sr, 2.2, 0.22, 0.9975) : pianoWave(f, sr);
      pluckCache.set(key, w);
    }
    b = ctx.createBuffer(1, w.length, ctx.sampleRate);
    b.copyToChannel(w, 0);
    m.set(key, b);
  }
  return b;
}

/** Calcula por adelantado las notas que se van a usar, para que no haya tirones al tocar. */
export function prewarm(ctx: Ctx, notes: Iterable<[Inst, number]>) {
  const list = [...new Map([...notes].filter(([i]) => i === 'guitar' || i === 'bass' || i === 'piano').map((x) => [x.join(), x])).values()];
  let k = 0;
  const step = () => {
    const end = performance.now() + 8;
    while (k < list.length && performance.now() < end) { const [i, n] = list[k++]; cached(ctx, i as 'guitar', n); }
    if (k < list.length) setTimeout(step, 4);
  };
  step();
}

function env(ctx: Ctx, out: AudioNode, t: number, a: number, peak: number, hold: number, rel: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + Math.max(a, hold));
  g.gain.setTargetAtTime(0, t + Math.max(a, hold), rel / 4);
  g.connect(out);
  return g;
}
function osc(ctx: Ctx, type: OscillatorType, f: number, t: number, end: number, out: AudioNode, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = detune;
  o.connect(out);
  o.start(t);
  o.stop(end);
  return o;
}
function filter(ctx: Ctx, type: BiquadFilterType, f: number, q: number, out: AudioNode) {
  const x = ctx.createBiquadFilter();
  x.type = type;
  x.frequency.value = f;
  x.Q.value = q;
  x.connect(out);
  return x;
}
function decay(ctx: Ctx, out: AudioNode, t: number, peak: number, d: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  g.connect(out);
  return g;
}
function hiss(ctx: Ctx, out: AudioNode, t: number, d: number) {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  s.connect(out);
  s.start(t, Math.random() * 1.5 * (d < 0.5 ? 1 : 0));
  s.stop(t + d + 0.02);
}

function drum(ctx: Ctx, out: AudioNode, piece: number, t: number, v: number) {
  switch (piece) {
    case 0: {
      const g = decay(ctx, out, t, v * 1.05, 0.38);
      const o = osc(ctx, 'sine', 150, t, t + 0.4, g);
      o.frequency.setValueAtTime(155, t);
      o.frequency.exponentialRampToValueAtTime(47, t + 0.09);
      hiss(ctx, filter(ctx, 'lowpass', 2800, 0.5, decay(ctx, out, t, v * 0.35, 0.02)), t, 0.02);
      break;
    }
    case 1: {
      hiss(ctx, filter(ctx, 'highpass', 1500, 0.6, decay(ctx, out, t, v * 0.6, 0.19)), t, 0.2);
      const g = decay(ctx, out, t, v * 0.55, 0.12);
      const o = osc(ctx, 'triangle', 240, t, t + 0.14, g);
      o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
      break;
    }
    case 2: hiss(ctx, filter(ctx, 'highpass', 8000, 0.8, decay(ctx, out, t, v * 0.36, 0.055)), t, 0.06); break;
    case 3: hiss(ctx, filter(ctx, 'highpass', 7000, 0.8, decay(ctx, out, t, v * 0.34, 0.32)), t, 0.33); break;
    case 4:
      for (const [dt, d] of [[0, 0.02], [0.012, 0.02], [0.025, 0.16]]) hiss(ctx, filter(ctx, 'bandpass', 1500, 1.4, decay(ctx, out, t + dt, v * 1.1, d)), t + dt, d);
      break;
    case 5: {
      const o = osc(ctx, 'sine', 170, t, t + 0.34, decay(ctx, out, t, v * 0.85, 0.32));
      o.frequency.setValueAtTime(175, t);
      o.frequency.exponentialRampToValueAtTime(92, t + 0.2);
      break;
    }
    case 6: {
      // El güiro es una raspada: el volumen sube y se corta
      const g = ctx.createGain(), d = v > 0.7 ? 0.1 : 0.05;
      g.gain.setValueAtTime(0.02, t);
      g.gain.linearRampToValueAtTime(v * 0.42, t + d * 0.7);
      g.gain.linearRampToValueAtTime(0, t + d);
      g.connect(out);
      hiss(ctx, filter(ctx, 'bandpass', 5600, 1.6, g), t, d);
      break;
    }
    case 7:
      hiss(ctx, filter(ctx, 'highpass', 4200, 0.4, decay(ctx, out, t, v * 0.4, 1.5)), t, 1.5);
      break;
  }
}

function sample(ctx: Ctx, out: AudioNode, b: AudioBuffer, t: number, dur: number, v: number, rel: number) {
  const s = ctx.createBufferSource();
  s.buffer = b;
  const g = ctx.createGain();
  g.gain.setValueAtTime(v, t);
  const end = t + Math.min(dur, b.duration);
  g.gain.setValueAtTime(v, end);
  g.gain.setTargetAtTime(0, end, rel / 4);
  s.connect(g).connect(out);
  s.start(t);
  s.stop(end + rel * 1.5);
}

/** Toca una nota. `dur` en segundos. */
export function playNote(ctx: Ctx, out: AudioNode, inst: Inst, n: number, t: number, dur: number, v: number) {
  const f = freq(n);
  switch (inst) {
    case 'drums': return drum(ctx, out, n, t, v);
    case 'piano': return sample(ctx, out, cached(ctx, 'piano', n), t, dur + 0.12, v * 0.85, 0.35);
    case 'guitar': return sample(ctx, out, cached(ctx, 'guitar', n), t, dur + 0.05, v * 0.6, 0.2);
    case 'bass': {
      sample(ctx, out, cached(ctx, 'bass', n), t, dur, v * 0.55, 0.12);
      osc(ctx, 'sine', f, t, t + dur + 0.2, env(ctx, out, t, 0.008, v * 0.5, dur, 0.14));
      return;
    }
    case 'accordion': {
      const g = env(ctx, out, t, 0.035, v * 0.2, dur, 0.1);
      const lp = filter(ctx, 'lowpass', Math.min(5200, f * 6), 0.7, g);
      const hp = filter(ctx, 'highpass', 220, 0.5, lp);
      const end = t + dur + 0.2;
      osc(ctx, 'sawtooth', f, t, end, hp, -9);
      osc(ctx, 'square', f, t, end, hp, 9);
      return;
    }
    case 'trumpet': {
      const g = env(ctx, out, t, 0.04, v * 0.3, dur, 0.09);
      const lp = filter(ctx, 'lowpass', 700, 1.1, g);
      lp.frequency.setValueAtTime(Math.max(500, f), t);
      lp.frequency.linearRampToValueAtTime(Math.min(8000, f * (3 + v * 4)), t + 0.07);
      lp.frequency.setTargetAtTime(Math.min(5500, f * 3.6), t + 0.09, 0.12);
      const end = t + dur + 0.2;
      const o = osc(ctx, 'sawtooth', f, t, end, lp);
      o.detune.setValueAtTime(-35, t); // el labio "encuentra" la nota
      o.detune.linearRampToValueAtTime(0, t + 0.05);
      if (dur > 0.35) {
        const vib = ctx.createGain();
        vib.gain.setValueAtTime(0, t + 0.2);
        vib.gain.linearRampToValueAtTime(13, t + 0.45);
        vib.connect(o.detune);
        osc(ctx, 'sine', 5.4, t, end, vib);
      }
      return;
    }
    case 'synth': {
      const pad = dur > 1;
      const g = env(ctx, out, t, pad ? 0.22 : 0.008, v * (pad ? 0.11 : 0.17), dur, pad ? 0.6 : 0.18);
      const lp = filter(ctx, 'lowpass', 900, pad ? 0.8 : 3, g);
      lp.frequency.setValueAtTime(pad ? 700 : 4200, t);
      if (pad) lp.frequency.linearRampToValueAtTime(2200, t + dur * 0.6);
      else lp.frequency.exponentialRampToValueAtTime(900, t + 0.25);
      const end = t + dur + (pad ? 0.9 : 0.3);
      osc(ctx, 'sawtooth', f, t, end, lp, -11);
      osc(ctx, 'sawtooth', f, t, end, lp, 11);
      if (pad) osc(ctx, 'triangle', f / 2, t, end, lp);
      return;
    }
  }
}
