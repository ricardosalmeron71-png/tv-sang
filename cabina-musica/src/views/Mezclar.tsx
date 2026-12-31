import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { applyFade, crossfade, decks, recording, startRecording, stopRecording, type Deck } from '../audio/decks';
import { engine } from '../audio/engine';
import { level } from '../audio/graph';
import { LEAD_IN, renderSong } from '../audio/render';
import { db, type AudioFile } from '../db';
import { INSTRUMENTS, INST_INFO, defaultMix, type Inst, type Project } from '../music/model';
import { edit, library, patch, patchMix, project, say } from '../store';
import { Icon, Seg, Sheet, Slider, clock, useFrame } from '../ui';

export const mode = signal<'mesa' | 'discos'>('mesa');
export const files = signal<AudioFile[]>([]);
export const loadFiles = async () => { files.value = (await db.files().catch(() => [])).sort((a, b) => b.addedAt - a.addedAt); };
export async function addFiles(list: FileList | File[]) {
  const out: AudioFile[] = [];
  for (const f of list) {
    const x = { id: crypto.randomUUID(), name: f.name.replace(/\.[^.]+$/, ''), size: f.size, addedAt: Date.now(), blob: f as Blob };
    try { await db.putFile(x); } catch { say('No hay espacio para guardar el audio; quedará sólo mientras la app esté abierta.'); }
    out.push(x);
  }
  files.value = [...out, ...files.value];
  return out;
}
/** Una canción hecha aquí: su tempo ya se conoce, no hay que adivinarlo. */
export const loadSong = (d: Deck, p: Project) => loadDeck(d, p.name, () => renderSong(p, engine.ensure().sampleRate), { bpm: p.bpm, beat: LEAD_IN });
export async function loadDeck(d: Deck, name: string, get: () => Promise<AudioBuffer>, known?: { bpm: number; beat: number }) {
  engine.ensure();
  try { await d.load(name, get, known); } catch { say('Ese archivo no se pudo leer. Prueba con MP3, M4A o WAV.'); }
}

const open = signal<Inst | null>(null);
const db1 = (v: number) => `${v > 0 ? '+' : ''}${v} dB`;
function Channel({ i }: { i: Inst }) {
  const c = project.value.mix[i], info = INST_INFO[i], bar = useRef<HTMLDivElement>(null), hold = useRef(0);
  useFrame((dt) => {
    const v = engine.ctx ? level(engine.graph.strips[i].meter) : 0;
    hold.current = Math.max(v, hold.current - dt * 1.6);
    if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, hold.current * 1.3)})`;
  });
  const set = (p: Partial<typeof c>) => patchMix(i, p), isOpen = open.value === i;
  return (
    <div class={`channel ${c.mute ? 'off' : ''}`} style={{ '--c': info.color }}>
      <div class="ch-main">
        <button class="ch-name" aria-expanded={isOpen} onClick={() => (open.value = isOpen ? null : i)}>{info.name}<Icon n="down" s={16} /></button>
        <div class="ch-fader"><div class="vu"><div ref={bar} /></div>
          <input type="range" min={0} max={1.25} step={0.01} value={c.vol} aria-label={`Volumen de ${info.name}`} style={{ '--p': `${c.vol / 1.25 * 100}%` }} onInput={(e) => set({ vol: +e.currentTarget.value })} /></div>
        <button class="ms" aria-pressed={c.mute} aria-label={`Silenciar ${info.name}`} onClick={() => set({ mute: !c.mute })}>M</button>
        <button class="ms solo" aria-pressed={c.solo} aria-label={`Sólo ${info.name}`} onClick={() => set({ solo: !c.solo })}>S</button>
      </div>
      {isOpen && <div class="ch-more">
        <Slider label="Graves" value={c.low} min={-18} max={12} step={1} show={db1(c.low)} reset={0} onInput={(low) => set({ low })} />
        <Slider label="Medios" value={c.mid} min={-18} max={12} step={1} show={db1(c.mid)} reset={0} onInput={(mid) => set({ mid })} />
        <Slider label="Agudos" value={c.high} min={-18} max={12} step={1} show={db1(c.high)} reset={0} onInput={(high) => set({ high })} />
        <Slider label="Lado" value={c.pan} min={-1} max={1} step={0.05} show={Math.abs(c.pan) < 0.03 ? 'Centro' : `${Math.round(Math.abs(c.pan) * 100)} ${c.pan < 0 ? 'izq.' : 'der.'}`} reset={0} onInput={(pan) => set({ pan })} />
        <Slider label="Reverberación" value={c.rev} min={0} max={1} show={`${Math.round(c.rev * 100)}%`} onInput={(rev) => set({ rev })} />
        <Slider label="Eco" value={c.dly} min={0} max={1} show={`${Math.round(c.dly * 100)}%`} onInput={(dly) => set({ dly })} />
      </div>}
    </div>
  );
}

const picking = signal<Deck | null>(null);
function Picker({ d }: { d: Deck }) {
  const close = () => (picking.value = null);
  const file = (f: AudioFile) => { close(); void loadDeck(d, f.name, async () => engine.ctx!.decodeAudioData(await f.blob.arrayBuffer())); };
  return (
    <Sheet title="Poner una pista" onClose={close}>
      <label class="btn main wide file"><Icon n="plus" />Subir audio del teléfono<input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" onChange={async (e) => { const l = e.currentTarget.files; if (l?.length) { const [f] = await addFiles(l); file(f); } }} /></label>
      {library.value.length > 0 && <h3>Tus canciones</h3>}
      <div class="list">{(library.value.length ? library.value : [project.value]).map((p) => <button key={p.id} onClick={() => { close(); void loadSong(d, p); }}><strong>{p.name}</strong><span>{p.bpm} BPM</span></button>)}</div>
      {files.value.length > 0 && <><h3>Tus audios</h3><div class="list">{files.value.map((f) => <button key={f.id} onClick={() => file(f)}><strong>{f.name}</strong><span>{(f.size / 1048576).toFixed(1)} MB</span></button>)}</div></>}
    </Sheet>
  );
}

function DeckView({ d, other, name, color }: { d: Deck; other: Deck; name: string; color: string }) {
  const s = d.state.value;
  const cv = useRef<HTMLCanvasElement>(null), disc = useRef<HTMLButtonElement>(null), time = useRef<HTMLSpanElement>(null);
  useFrame(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const pos = d.position(), k = s.duration ? pos / s.duration : 0;
    if (d.peaks) for (let x = 0; x < w; x += 3) {
      const v = d.peaks[Math.floor((x / w) * d.peaks.length)] * (h - 6) + 2;
      g.fillStyle = x / w < k ? color : '#4B6F72';
      g.fillRect(x, (h - v) / 2, 2, v);
    }
    if (s.duration) { g.fillStyle = '#F7F1DC'; g.fillRect(k * w - 1, 0, 2, h); }
    if (disc.current) disc.current.style.setProperty('--a', `${(pos * 200) % 360}deg`);
    if (time.current) time.current.textContent = s.duration ? `${clock(pos)} / ${clock(s.duration)}` : '';
  });
  return (
    <section class="deck" style={{ '--c': color }} aria-label={`Tornamesa ${name}`}>
      <div class="deck-top">
        <button class={`disc ${s.playing ? 'spin' : ''}`} ref={disc} disabled={!d.loaded || s.loading} aria-label={s.playing ? `Pausar ${name}` : `Reproducir ${name}`} onClick={() => d.toggle()}><span><Icon n={s.playing ? 'pause' : 'play'} s={26} /></span></button>
        <div class="deck-info">
          <button class="load" onClick={() => { engine.ensure(); void loadFiles(); picking.value = d; }}><b>{name}</b><strong>{s.loading ? 'Preparando la pista…' : s.name || 'Poner una pista'}</strong></button>
          <div class="deck-num"><span ref={time} />{s.bpm && <span>{(s.bpm * s.rate).toFixed(1)} BPM</span>}</div>
          <canvas ref={cv} aria-hidden="true" onClick={(e) => s.duration && d.seek((e.offsetX / e.currentTarget.clientWidth) * s.duration)} />
        </div>
      </div>
      <div class="deck-btns">
        <button class="btn small" disabled={!d.loaded} onClick={() => d.seek(d.beat)}>Inicio</button>
        <button class="btn small" disabled={!d.loaded} onClick={() => { if (!d.sync(other)) say('Para igualar hacen falta dos pistas con tempo detectado.'); }}>Igualar</button>
        {[1, 4, 8].map((b) => <button key={b} class="btn small" disabled={!s.bpm} aria-pressed={s.loop === b} aria-label={`Repetir ${b} tiempos`} onClick={() => d.setLoop(b)}>↻ {b}</button>)}
      </div>
      <Slider label="Velocidad" value={s.rate} min={0.8} max={1.25} step={0.001} show={`${((s.rate - 1) * 100).toFixed(1)}%`} reset={1} onInput={(r) => d.setRate(Math.abs(r - 1) < 0.004 ? 1 : r)} />
      <Slider label="Filtro" value={s.filter} min={-1} max={1} step={0.01} show={Math.abs(s.filter) < 0.03 ? 'Apagado' : s.filter < 0 ? 'Quita agudos' : 'Quita graves'} reset={0} onInput={(v) => d.set({ filter: Math.abs(v) < 0.03 ? 0 : v })} />
      <details><summary>Volumen, ecualizador y tempo</summary>
        <Slider label="Volumen" value={s.vol} min={0} max={1.2} show={`${Math.round(s.vol * 100)}%`} onInput={(vol) => d.set({ vol })} />
        <Slider label="Graves" value={s.low} min={-30} max={9} step={1} show={db1(s.low)} reset={0} onInput={(low) => d.set({ low })} />
        <Slider label="Medios" value={s.mid} min={-30} max={9} step={1} show={db1(s.mid)} reset={0} onInput={(mid) => d.set({ mid })} />
        <Slider label="Agudos" value={s.high} min={-30} max={9} step={1} show={db1(s.high)} reset={0} onInput={(high) => d.set({ high })} />
        <button class="btn wide" disabled={!s.playing} onClick={() => { const n = d.tapTempo(); if (n < 4) say(`Sigue tocando al ritmo: faltan ${4 - n}`); }}>Marcar tempo con toques</button>
      </details>
    </section>
  );
}

function RecButton() {
  const label = useRef<HTMLSpanElement>(null);
  useFrame(() => { if (recording.value && label.current) label.current.textContent = `Grabando ${clock((Date.now() - recording.value) / 1000)}`; });
  if (typeof MediaRecorder === 'undefined') return null;
  return recording.value
    ? <button class="btn rec" onClick={stopRecording}><Icon n="stop" s={18} /><span ref={label}>Grabando</span></button>
    : <button class="btn" onClick={() => startRecording(async (b) => {
        const name = `Mezcla ${new Date().toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
        await addFiles([new File([b], `${name}.x`, { type: b.type })]);
        say('Mezcla guardada en Canciones, en "Tus audios".');
      })}><Icon n="rec" s={18} />Grabar mezcla</button>;
}

export function Mezclar() {
  useEffect(() => { void loadFiles(); }, []);
  const p = project.value;
  return (
    <div class="view mezclar">
      <header class="top"><Seg label="Vista de mezcla" value={mode.value} options={[['mesa', 'Instrumentos'], ['discos', 'Tornamesas']]} onChange={(v) => (mode.value = v)} /><RecButton /></header>
      {mode.value === 'mesa' ? (
        <>
          {INSTRUMENTS.map((i) => <Channel key={i} i={i} />)}
          <Slider label="Volumen general" value={p.master} min={0} max={1.25} show={`${Math.round(p.master * 100)}%`} onInput={(master) => patch({ master })} />
          <button class="btn" onClick={() => edit((q) => { q.mix = defaultMix(); q.master = 0.9; })}><Icon n="undo" s={18} />Mezcla original</button>
        </>
      ) : (
        <>
          <div class="decks"><DeckView d={decks[0]} other={decks[1]} name="A" color="#FFC81F" /><DeckView d={decks[1]} other={decks[0]} name="B" color="#FF4F9A" /></div>
          <div class="xfade"><span>A</span><input type="range" min={-1} max={1} step={0.01} value={crossfade.value} aria-label="Cruce entre A y B" onDblClick={() => { crossfade.value = 0; applyFade(); }} onInput={(e) => { crossfade.value = +e.currentTarget.value; applyFade(); }} /><span>B</span></div>
        </>
      )}
      {picking.value && <Picker d={picking.value} />}
    </div>
  );
}
