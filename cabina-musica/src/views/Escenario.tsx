import { signal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { decks } from '../audio/decks';
import { engine, playing, type Hit } from '../audio/engine';
import { DRUMS, INSTRUMENTS, INST_INFO, type Inst } from '../music/model';
import { inScale, noteName, scaleNotes } from '../music/theory';
import { RIGS, type Rig } from '../stage/rigs';
import { edit, inst, project, say } from '../store';
import { Icon, useFrame } from '../ui';

const focus = signal<Inst | null>(null);
const armed = signal(false);
const octave = signal(0);

function Instrument({ i, rigs, onTap }: { i: Inst; rigs: Map<Inst, Rig>; onTap?: () => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const def = RIGS[i];
  useEffect(() => {
    const el = ref.current!;
    el.innerHTML = def.svg;
    rigs.set(i, def.mount(el));
    return () => { rigs.delete(i); };
  }, [i]);
  const svg = <svg ref={ref} viewBox={`0 0 ${def.box[0]} ${def.box[1]}`} aria-hidden="true" onPointerDown={onTap ? undefined : (e) => direct(i, e, ref.current!)} />;
  return onTap ? <button class={`rig rig-${i}`} aria-label={`Tocar ${INST_INFO[i].name}`} onClick={onTap}>{svg}</button> : <div class="rig solo">{svg}</div>;
}

/** Tocar directamente sobre el dibujo: parches, teclas, botones o cuerdas (según el traste). */
function direct(i: Inst, e: PointerEvent, svg: SVGSVGElement) {
  const h = (e.target as Element).closest<SVGElement>('[data-hit]')?.dataset.hit;
  if (!h) return;
  e.preventDefault();
  if (h[0] === 'b') return strike(i, INST_INFO.accordion.low + +h.slice(1));
  if (h[0] === 's') {
    const x = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()).x;
    const [nut, bridge, tuning, frets] = i === 'bass' ? [76, 366, [28, 33, 38, 43], 14] as const : [76, 338, [40, 45, 50, 55, 59, 64], 12] as const;
    const f = Math.ceil(-12 * Math.log2(1 - Math.min(0.99, Math.max(0, (x - nut) / (bridge - nut)))));
    return strike(i, tuning[+h.slice(1)] + (f > frets ? 0 : f)); // pasando los trastes es donde se rasguea: cuerda al aire
  }
  strike(i, +h);
}

function strike(i: Inst, n: number) {
  const d = i === 'accordion' || i === 'trumpet' || i === 'synth' ? 0.35 : i === 'drums' ? 0.1 : 0.9;
  engine.tap(i, n, 0.85, d);
  if (!armed.value) return;
  const at = engine.nearestStep();
  if (!at) return;
  const l = i === 'drums' ? 1 : 2;
  edit((p) => {
    const tr = p.sections[at.sec].tracks[i];
    if (!tr.some((x) => x.s === at.step && x.n === n)) tr.push({ s: at.step, n, l, v: 0.8 });
  });
}

function Pads({ i }: { i: Inst }) {
  const p = project.value;
  if (i === 'drums') return <div class="pads drums">{DRUMS.map((d, n) => <button key={n} onPointerDown={(e) => { e.preventDefault(); strike(i, n); }}>{d}</button>)}</div>;
  const info = INST_INFO[i];
  const notes = scaleNotes(p.root, p.scale, info.low, info.high);
  const max = Math.max(0, Math.ceil((notes.length - 14) / 7));
  const o = Math.min(octave.value, max);
  const from = Math.max(0, Math.min(o * 7, notes.length - 14));
  const show = notes.slice(from, from + 14);
  return (
    <>
      <div class="pads" style={{ '--c': info.color }}>
        {show.map((n) => <button key={n} class={n % 12 === p.root ? 'root' : ''} onPointerDown={(e) => { e.preventDefault(); strike(i, n); }}>{noteName(n)}</button>)}
      </div>
      {max > 0 && <div class="row center"><button class="btn small" disabled={o === 0} onClick={() => (octave.value = o - 1)}>Más grave</button><button class="btn small" disabled={o === max} onClick={() => (octave.value = o + 1)}>Más agudo</button></div>}
    </>
  );
}

/** Cuando suena un archivo no hay notas que seguir: la banda reacciona a los ataques en graves, medios y agudos. */
function listener() {
  const freqs = new Uint8Array(512), avg = [0, 0, 0, 0], prev = [0, 0, 0, 0], cool = [0, 0, 0, 0];
  const bands = [[1, 3], [6, 45], [70, 160], [190, 380]];
  return (dt: number, emit: (h: Omit<Hit, 't'>) => void) => {
    for (const d of decks) {
      if (!d.state.value.playing || !d.meter || !engine.ctx) continue;
      d.meter.getByteFrequencyData(freqs);
      bands.forEach(([a, b], k) => {
        let s = 0, top = a;
        for (let i = a; i <= b; i++) { s += freqs[i]; if (freqs[i] > freqs[top]) top = i; }
        s /= (b - a + 1) * 255;
        const rise = s - prev[k];
        prev[k] = s;
        avg[k] += (s - avg[k]) * Math.min(1, dt * 2);
        cool[k] -= dt;
        if (rise < 0.035 || s < avg[k] * 1.06 || cool[k] > 0) return;
        cool[k] = 0.11;
        const p = project.value, midi = Math.round(69 + 12 * Math.log2((top * engine.ctx!.sampleRate) / 1024 / 440));
        const v = Math.min(1, 0.55 + rise * 3);
        if (k === 0) { emit({ inst: 'drums', n: 0, v, d: 0.1 }); emit({ inst: 'bass', n: 28 + (((midi - 28) % 12) + 12) % 12, v, d: 0.3 }); }
        if (k === 1) { const i = (['accordion', 'piano', 'guitar', 'trumpet', 'synth'] as Inst[])[Math.floor(Math.random() * 5)]; let n = midi; while (!inScale(p.root, p.scale, n)) n++; emit({ inst: i, n, v, d: 0.35 }); }
        if (k === 2) emit({ inst: 'drums', n: 1, v, d: 0.1 });
        if (k === 3) emit({ inst: 'drums', n: 2, v: v * 0.8, d: 0.1 });
      });
    }
  };
}

export function Escenario() {
  const rigs = useMemo(() => new Map<Inst, Rig>(), []);
  const hear = useMemo(listener, []);
  const root = useRef<HTMLDivElement>(null);
  const wave = useMemo(() => new Float32Array(512), []);
  const beat = useRef(0);
  const f = focus.value;
  useFrame((dt, t) => {
    engine.tick();
    const go = (h: Omit<Hit, 't'>) => {
      rigs.get(h.inst)?.hit(h.n, h.v, h.d);
      if (h.inst === 'drums' && h.n === 0) beat.current = 1;
    };
    engine.drainHits().forEach(go);
    if (!playing.value) hear(dt, go);
    let w: Float32Array<ArrayBuffer> | null = null;
    if (engine.ctx) { w = wave; engine.graph.strips.synth.meter.getFloatTimeDomainData(w); }
    rigs.forEach((r) => r.frame(dt, t, w));
    beat.current *= Math.exp(-dt * 7);
    root.current?.style.setProperty('--beat', beat.current.toFixed(3));
  });
  const p = project.value;
  return (
    <div class={`stage ${f ? 'focus' : ''}`} ref={root}>
      <div class="rays" aria-hidden="true" />
      {f ? (
        <div class="solo-wrap">
          <header class="solo-head">
            <button class="btn ink" onClick={() => (focus.value = null)}>Ver la banda</button>
            <button class={`btn ink ${armed.value ? 'rec' : ''}`} aria-pressed={armed.value} onClick={() => {
              armed.value = !armed.value;
              if (armed.value) { if (!playing.value) engine.play(); say('Grabando: lo que toques se guarda en la sección que suena.'); }
            }}><Icon n="rec" s={18} />{armed.value ? 'Grabando' : 'Grabar lo que toco'}</button>
          </header>
          <h1 class="poster">{INST_INFO[f].name}</h1>
          <Instrument key={f} i={f} rigs={rigs} />
          <Pads i={f} />
        </div>
      ) : (
        <>
          <h1 class="poster marquee">{p.name}</h1>
          <div class="band">{INSTRUMENTS.map((i) => <Instrument key={i} i={i} rigs={rigs} onTap={() => { inst.value = i; octave.value = i === 'drums' ? 0 : 1; focus.value = i; engine.ensure(); }} />)}</div>
          <p class="stage-hint">Toca un instrumento para tocarlo tú</p>
        </>
      )}
    </div>
  );
}
