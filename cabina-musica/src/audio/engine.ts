import { signal } from '@preact/signals';
import { INSTRUMENTS, sectionSteps, type Inst, type Project, type SectionId } from '../music/model';
import { applyMix, buildGraph, type Graph } from './graph';
import { notesAt, stepSeconds, swingDelay } from './timeline';
import { playNote, prewarm } from './voices';

/** Golpe visual: el escenario anima el instrumento cuando el reloj de audio llega a `t`. */
export interface Hit { t: number; inst: Inst; n: number; v: number; d: number }
export interface Pos { t: number; step: number; sec: SectionId; idx: number }

export type PlayMode = 'section' | 'song';
export const playing = signal(false);
export const playMode = signal<PlayMode>('section');
/** Posición que se está oyendo; se actualiza al cambiar de sección. */
export const heard = signal<{ sec: SectionId; idx: number } | null>(null);

class Engine {
  ctx: AudioContext | null = null;
  graph!: Graph;
  private project!: () => Project;
  private section!: () => SectionId;
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private step = 0;
  private idx = 0;
  hits: Hit[] = [];
  /** Entradas propias de cada reproducción: al detener se desconectan y con ellas todo lo ya programado. */
  private bus: Partial<Record<Inst, GainNode>> = {};
  private marks: Pos[] = [];
  current: Pos | null = null;
  /** Se llama antes de sonar, para callar a Spotify: sus reglas no permiten encimar su audio con otro. */
  beforeSound: () => void = () => {};

  init(project: () => Project, section: () => SectionId) {
    this.project = project;
    this.section = section;
  }

  /** Hay que llamarlo desde un toque del usuario: los navegadores no dejan sonar antes. */
  ensure(): AudioContext {
    if (!this.ctx) {
      // En iPhone, sin esto el interruptor de silencio también calla la app
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.graph = buildGraph(this.ctx);
      this.syncMix();
      this.warm();
      document.addEventListener('visibilitychange', () => !document.hidden && this.playingAny() && this.ctx?.resume());
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    return this.ctx;
  }
  playingAny: () => boolean = () => playing.value;

  warm() {
    if (!this.ctx) return;
    const p = this.project();
    const used: [Inst, number][] = [];
    for (const s of Object.values(p.sections)) for (const i of ['piano', 'guitar', 'bass'] as const) for (const n of s.tracks[i]) used.push([i, n.n]);
    prewarm(this.ctx, used);
  }

  syncMix() {
    if (!this.ctx) return;
    const p = this.project();
    applyMix(this.ctx, this.graph, p.mix, p.master, p.bpm);
  }

  play(fromIdx = 0) {
    this.beforeSound();
    const ctx = this.ensure();
    this.stopTimer();
    this.cutBus();
    for (const i of INSTRUMENTS) {
      const g = (this.bus[i] = ctx.createGain());
      g.connect(this.graph.strips[i].input);
    }
    this.step = 0;
    this.idx = fromIdx;
    this.hits = [];
    this.marks = [];
    this.next = ctx.currentTime + 0.12;
    playing.value = true;
    this.pump();
    this.timer = setInterval(() => this.pump(), 25);
  }

  stop() {
    this.stopTimer();
    playing.value = false;
    heard.value = null;
    this.current = null;
    this.marks = [];
    this.hits = [];
    this.cutBus();
  }
  private cutBus() {
    if (!this.ctx) return;
    const old = Object.values(this.bus), t = this.ctx.currentTime;
    this.bus = {};
    for (const g of old) g.gain.setTargetAtTime(0, t, 0.02);
    setTimeout(() => old.forEach((g) => g.disconnect()), 150);
  }
  toggle() { playing.value ? this.stop() : this.play(); }
  private stopTimer() { clearInterval(this.timer); this.timer = undefined; }

  private secAt(): SectionId {
    const p = this.project();
    if (playMode.value === 'section') return this.section();
    if (this.idx >= p.song.length) this.idx = 0;
    return p.song[this.idx];
  }

  private pump() {
    const ctx = this.ctx!;
    // Con la pantalla apagada el navegador sólo nos despierta cada segundo: se programa más por adelantado
    const ahead = document.hidden ? 2.2 : 0.14;
    if (this.next < ctx.currentTime - 0.3) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + ahead) {
      const p = this.project();
      const sec = this.secAt();
      if (this.step >= sectionSteps(p)) this.step = 0;
      const t = this.next + swingDelay(p, this.step);
      this.marks.push({ t: this.next, step: this.step, sec, idx: this.idx });
      for (const x of notesAt(p, sec, this.step)) {
        const at = Math.max(ctx.currentTime, t);
        playNote(ctx, this.bus[x.inst]!, x.inst, x.note.n, at, x.d, x.note.v);
        if (this.audible(p, x.inst)) this.hits.push({ t: at, inst: x.inst, n: x.note.n, v: x.note.v, d: x.d });
      }
      this.next += stepSeconds(p.bpm);
      if (++this.step >= sectionSteps(p)) {
        this.step = 0;
        if (playMode.value === 'song' && ++this.idx >= p.song.length) this.idx = 0;
      }
    }
    this.tick();
  }

  private audible(p: Project, i: Inst) {
    const solo = Object.values(p.mix).some((c) => c.solo);
    return !p.mix[i].mute && (!solo || p.mix[i].solo);
  }

  /** Hora de lo que se está oyendo en este instante (descuenta el retraso de la bocina). */
  now() {
    if (!this.ctx) return 0;
    return this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
  }

  /** Avanza la posición audible. */
  tick(): Pos | null {
    const t = this.now();
    while (this.marks.length && this.marks[0].t <= t) this.current = this.marks.shift()!;
    const c = this.current;
    if (c && playing.value && (heard.value?.sec !== c.sec || heard.value?.idx !== c.idx)) heard.value = { sec: c.sec, idx: c.idx };
    if (this.hits.length > 400) this.hits.splice(0, this.hits.length - 400);
    return c;
  }

  /** Saca los golpes que ya se oyeron. */
  drainHits(): Hit[] {
    const t = this.now() + 0.012, out: Hit[] = [];
    this.hits = this.hits.filter((h) => (h.t <= t ? (t - h.t < 0.3 && out.push(h), false) : true));
    return out;
  }

  /** Toca una nota al momento (al tocar un instrumento en pantalla). */
  tap(inst: Inst, n: number, v = 0.85, d = 0.4) {
    if (!playing.value) this.beforeSound();
    const ctx = this.ensure();
    playNote(ctx, this.graph.strips[inst].input, inst, n, ctx.currentTime + 0.002, d, v);
    this.hits.push({ t: this.now(), inst, n, v, d });
  }

  /** Paso más cercano a lo que se está oyendo, para grabar lo que toca el usuario. */
  nearestStep(): { step: number; sec: SectionId } | null {
    const c = this.tick();
    if (!c || !playing.value) return null;
    const p = this.project();
    const late = (this.now() - c.t) / stepSeconds(p.bpm);
    return { step: (c.step + (late > 0.5 ? 1 : 0)) % sectionSteps(p), sec: c.sec };
  }
}
export const engine = new Engine();
