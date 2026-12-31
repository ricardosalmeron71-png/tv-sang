import { signal } from '@preact/signals';
import { detectBpm } from './bpm';
import { engine } from './engine';

export interface DeckState {
  name: string; playing: boolean; loading: boolean; duration: number;
  bpm: number | null; rate: number; vol: number; low: number; mid: number; high: number; filter: number; loop: number;
}
const initial = (): DeckState => ({ name: '', playing: false, loading: false, duration: 0, bpm: null, rate: 1, vol: 0.9, low: 0, mid: 0, high: 0, filter: 0, loop: 0 });

export class Deck {
  state = signal<DeckState>(initial());
  peaks: Float32Array | null = null;
  private buffer: AudioBuffer | null = null;
  private src: AudioBufferSourceNode | null = null;
  private n: { low: BiquadFilterNode; mid: BiquadFilterNode; high: BiquadFilterNode; flt: BiquadFilterNode; gain: GainNode; fade: GainNode; meter: AnalyserNode } | null = null;
  private offset = 0;
  private at = 0;
  private loopStart = 0;
  beat = 0;

  private nodes() {
    const ctx = engine.ensure();
    if (!this.n) {
      const f = (type: BiquadFilterType, freq: number, q = 0.7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = freq; x.Q.value = q; return x; };
      const low = f('lowshelf', 200), mid = f('peaking', 1100), high = f('highshelf', 4000), flt = f('lowpass', 20000, 1);
      const gain = ctx.createGain(), fade = ctx.createGain(), meter = ctx.createAnalyser();
      meter.fftSize = 1024;
      low.connect(mid).connect(high).connect(flt).connect(gain).connect(fade).connect(engine.graph.out);
      fade.connect(meter);
      this.n = { low, mid, high, flt, gain, fade, meter };
      this.apply();
      applyFade();
    }
    return this.n;
  }
  get meter() { return this.n?.meter ?? null; }
  get loaded() { return !!this.buffer; }

  patch(p: Partial<DeckState>) { this.state.value = { ...this.state.value, ...p }; }

  /** `known`: tempo y primer golpe cuando ya se saben (canciones hechas aquí). */
  async load(name: string, get: () => Promise<AudioBuffer>, known?: { bpm: number; beat: number }) {
    this.pause();
    this.patch({ loading: true });
    try {
      const b = await get();
      const mono = new Float32Array(b.length);
      for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / b.numberOfChannels; }
      const W = 1200, peaks = new Float32Array(W), size = b.length / W;
      for (let i = 0; i < W; i++) { let m = 0; for (let j = Math.floor(i * size); j < (i + 1) * size; j += 8) m = Math.max(m, Math.abs(mono[j] ?? 0)); peaks[i] = m; }
      this.peaks = peaks;
      this.buffer = b;
      this.offset = 0;
      const d = known ?? detectBpm(mono, b.sampleRate);
      this.beat = d?.beat ?? 0;
      this.patch({ ...initial(), vol: this.state.value.vol, name, duration: b.duration, bpm: d?.bpm ?? null });
      this.nodes();
      this.apply();
    } finally {
      this.patch({ loading: false });
    }
  }

  apply() {
    if (!this.n || !engine.ctx) return;
    const s = this.state.value, t = engine.ctx.currentTime;
    const set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.015);
    set(this.n.gain.gain, s.vol);
    set(this.n.low.gain, s.low);
    set(this.n.mid.gain, s.mid);
    set(this.n.high.gain, s.high);
    // Un solo control: a la izquierda quita agudos, a la derecha quita graves
    const type = s.filter > 0.02 ? 'highpass' : 'lowpass';
    if (this.n.flt.type !== type) this.n.flt.type = type;
    set(this.n.flt.frequency, s.filter > 0.02 ? 20 * 300 ** s.filter : 20000 / 120 ** Math.max(0, -s.filter));
  }
  set(p: Partial<DeckState>) { this.patch(p); this.apply(); }

  position(): number {
    if (!this.src || !engine.ctx) return this.offset;
    const s = this.state.value;
    const pos = this.offset + (engine.ctx.currentTime - this.at) * s.rate;
    const len = this.loopLen();
    return len && pos > this.loopStart + len ? this.loopStart + ((pos - this.loopStart) % len) : pos;
  }
  private loopLen() { const s = this.state.value; return s.loop && s.bpm ? (60 / s.bpm) * s.loop : 0; }

  play() {
    if (!this.buffer || this.src) return;
    engine.beforeSound();
    const { low } = this.nodes();
    const ctx = engine.ctx!;
    if (this.offset >= this.buffer.duration - 0.05) this.offset = 0;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = this.state.value.rate;
    const len = this.loopLen();
    if (len) { src.loop = true; src.loopStart = this.loopStart; src.loopEnd = Math.min(this.buffer.duration, this.loopStart + len); }
    src.connect(low);
    src.start(0, this.offset);
    src.onended = () => { if (this.src === src) { this.src = null; this.offset = 0; this.patch({ playing: false, loop: 0 }); } };
    this.at = ctx.currentTime;
    this.src = src;
    this.patch({ playing: true });
  }
  pause() {
    if (!this.src) return;
    this.offset = this.position();
    const s = this.src;
    this.src = null;
    s.stop();
    this.patch({ playing: false });
  }
  toggle() { this.state.value.playing ? this.pause() : this.play(); }
  seek(sec: number) {
    const was = !!this.src;
    if (this.state.value.loop) this.patch({ loop: 0 });
    this.pause();
    this.offset = Math.max(0, Math.min(sec, (this.buffer?.duration ?? 0) - 0.05));
    if (was) this.play();
  }
  setRate(rate: number) {
    this.offset = this.position();
    if (engine.ctx) this.at = engine.ctx.currentTime;
    this.patch({ rate });
    if (this.src) this.src.playbackRate.value = rate;
  }
  setLoop(beats: number) {
    const s = this.state.value;
    const pos = this.position();
    if (!s.bpm) return;
    const was = !!this.src;
    this.pause();
    this.offset = pos;
    if (s.loop === beats || !beats) this.patch({ loop: 0 });
    else {
      const b = 60 / s.bpm;
      this.loopStart = Math.max(0, this.beat + Math.floor((pos - this.beat) / b) * b);
      this.patch({ loop: beats });
    }
    if (was) this.play();
  }
  /** Iguala tempo y pulso con la otra tornamesa. */
  sync(other: Deck) {
    const a = this.state.value, b = other.state.value;
    if (!a.bpm || !b.bpm) return false;
    let r = (b.bpm * b.rate) / a.bpm;
    while (r > 1.42) r /= 2;
    while (r < 0.71) r *= 2;
    this.setRate(r);
    if (b.playing) {
      const pb = 60 / b.bpm, pa = 60 / a.bpm;
      const phase = (((other.position() - other.beat) / pb) % 1 + 1) % 1;
      const mine = (((this.position() - this.beat) / pa) % 1 + 1) % 1;
      let d = phase - mine;
      if (d > 0.5) d -= 1;
      if (d < -0.5) d += 1;
      let to = this.position() + d * pa;
      if (to < 0) to += pa; // recién empezada no hay hacia dónde atrasar: espera al siguiente tiempo
      this.seek(to);
    }
    return true;
  }
  private taps: number[] = [];
  /** Corrige el tempo a mano: se toca el botón al ritmo de la música. */
  tapTempo(): number {
    const now = performance.now();
    if (now - (this.taps.at(-1) ?? 0) > 2000) this.taps = [];
    this.taps.push(now);
    const n = this.taps.length;
    if (n >= 4) {
      const rate = this.state.value.rate;
      this.patch({ bpm: Math.round((60000 * (n - 1)) / (now - this.taps[0]) / rate * 10) / 10 });
      this.beat = this.position() % (60 / this.state.value.bpm!);
    }
    return n;
  }
  fadeTo(v: number) { if (this.n && engine.ctx) this.n.fade.gain.setTargetAtTime(v, engine.ctx.currentTime, 0.012); }
}

export const decks = [new Deck(), new Deck()] as const;
export const crossfade = signal(0); // -1 = A, 1 = B
export function applyFade() {
  const x = (crossfade.value + 1) / 2;
  decks[0].fadeTo(Math.cos((x * Math.PI) / 2)); // potencia constante: no se hunde el volumen a la mitad
  decks[1].fadeTo(Math.sin((x * Math.PI) / 2));
}
engine.playingAny = () => decks.some((d) => d.state.value.playing) || engine.current !== null;

/** Graba todo lo que suena en la cabina (instrumentos y tornamesas). */
let rec: MediaRecorder | null = null, tap: MediaStreamAudioDestinationNode | null = null;
export const recording = signal(0); // hora de inicio, 0 = no graba
export function startRecording(done: (b: Blob, ext: string) => void) {
  const ctx = engine.ensure();
  if (!tap) { tap = ctx.createMediaStreamDestination(); engine.graph.out.connect(tap); }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const parts: Blob[] = [];
  rec = new MediaRecorder(tap.stream, { mimeType: type, audioBitsPerSecond: 192000 });
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.onstop = () => { recording.value = 0; done(new Blob(parts, { type: type?.split(';')[0] }), type?.includes('mp4') ? 'm4a' : 'webm'); };
  rec.start(1000);
  recording.value = Date.now();
}
export function stopRecording() { rec?.stop(); rec = null; }
