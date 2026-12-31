// Cadena de mezcla. Se usa igual para tocar en vivo y para exportar.
import { INSTRUMENTS, type Channel, type Inst } from '../music/model';

export interface Strip { input: GainNode; low: BiquadFilterNode; mid: BiquadFilterNode; high: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; rev: GainNode; dly: GainNode; meter: AnalyserNode }
export interface Graph { master: GainNode; out: DynamicsCompressorNode; strips: Record<Inst, Strip>; delay: DelayNode; analyser: AnalyserNode }

function impulse(ctx: BaseAudioContext, secs: number) {
  const n = Math.floor(ctx.sampleRate * secs);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      lp += (1 - 0.75 * k) * (Math.random() * 2 - 1 - lp);
      d[i] = lp * (1 - k) ** 2.6;
    }
  }
  return b;
}

export function buildGraph(ctx: BaseAudioContext): Graph {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.connect(ctx.destination);
  const out = ctx.createDynamicsCompressor(); // limitador: evita que truene al subir todo
  out.threshold.value = -6;
  out.knee.value = 4;
  out.ratio.value = 14;
  out.attack.value = 0.003;
  out.release.value = 0.16;
  const ceiling = ctx.createGain();
  ceiling.gain.value = 0.92;
  out.connect(ceiling).connect(analyser);
  const master = ctx.createGain();
  master.connect(out);

  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, 1.9);
  const revOut = ctx.createGain();
  revOut.gain.value = 0.9;
  reverb.connect(revOut).connect(master);

  const delay = ctx.createDelay(2);
  const fb = ctx.createGain();
  fb.gain.value = 0.38;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 3200;
  delay.connect(tone).connect(fb).connect(delay);
  tone.connect(master);

  const strips = {} as Record<Inst, Strip>;
  for (const i of INSTRUMENTS) {
    const input = ctx.createGain();
    const eq = (type: BiquadFilterType, f: number) => {
      const x = ctx.createBiquadFilter();
      x.type = type;
      x.frequency.value = f;
      if (type === 'peaking') x.Q.value = 0.8;
      return x;
    };
    const low = eq('lowshelf', 180), mid = eq('peaking', 1100), high = eq('highshelf', 4500);
    const gain = ctx.createGain(), pan = ctx.createStereoPanner(), rev = ctx.createGain(), dly = ctx.createGain(), meter = ctx.createAnalyser();
    meter.fftSize = 512;
    input.connect(low).connect(mid).connect(high).connect(gain).connect(pan).connect(master);
    pan.connect(meter);
    pan.connect(rev).connect(reverb);
    pan.connect(dly).connect(delay);
    strips[i] = { input, low, mid, high, gain, pan, rev, dly, meter };
  }
  return { master, out, strips, delay, analyser };
}

export function applyMix(ctx: BaseAudioContext, g: Graph, mix: Record<Inst, Channel>, master: number, bpm: number, instant = false) {
  const t = ctx.currentTime;
  const set = (p: AudioParam, v: number) => (instant ? p.setValueAtTime(v, 0) : p.setTargetAtTime(v, t, 0.015));
  const anySolo = INSTRUMENTS.some((i) => mix[i].solo);
  for (const i of INSTRUMENTS) {
    const c = mix[i], s = g.strips[i];
    set(s.gain.gain, c.mute || (anySolo && !c.solo) ? 0 : c.vol);
    set(s.pan.pan, c.pan);
    set(s.low.gain, c.low);
    set(s.mid.gain, c.mid);
    set(s.high.gain, c.high);
    set(s.rev.gain, c.rev);
    set(s.dly.gain, c.dly);
  }
  set(g.master.gain, master);
  set(g.delay.delayTime, Math.min(1.9, (60 / bpm) * 0.75)); // eco a corchea con puntillo
}

/** Nivel 0..1 de un analizador. */
const scratch = new Float32Array(1024);
export function level(a: AnalyserNode) {
  const d = scratch.subarray(0, a.fftSize);
  a.getFloatTimeDomainData(d);
  let p = 0;
  for (const x of d) p = Math.max(p, Math.abs(x));
  return p;
}
