import { signal, useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { engine, heard, playing } from '../audio/engine';
import { GENRES, composeTrack, generateSong } from '../music/generator';
import { BARS, DRUMS, INSTRUMENTS, INST_INFO, SECTION_IDS, emptyProject, sectionSteps, type Note, type ScaleId } from '../music/model';
import { NOTE_NAMES, SCALES, noteName, remap, scaleNotes } from '../music/theory';
import { adopt, canUndo, edit, inst, patch, project, section, undo } from '../store';
import { Icon, Seg, Sheet, Slider, useFrame } from '../ui';

const CELL = 30;
const len = signal(2);
const sheet = signal<'idea' | 'ajustes' | null>(null);
const seedNow = () => Math.floor(Math.random() * 2 ** 31);

function Grid() {
  const p = project.value, i = inst.value, sec = section.value, info = INST_INFO[i], drums = i === 'drums';
  const notes = p.sections[sec].tracks[i];
  const total = sectionSteps(p), H = drums ? 36 : 26;
  const rows = useMemo(() => {
    if (drums) return DRUMS.map((_, n) => n);
    // Notas de la escala, más cualquiera fuera de ella que ya esté escrita
    return [...new Set([...scaleNotes(p.root, p.scale, info.low, info.high), ...notes.map((n) => n.n)])].sort((a, b) => b - a);
  }, [i, p.root, p.scale, notes]);
  const box = useRef<HTMLDivElement>(null), head = useRef<HTMLDivElement>(null), touched = useRef(0);

  const LABEL = 74;
  useFrame(() => {
    const c = engine.tick(), el = head.current, b = box.current;
    if (!el || !b) return;
    const on = playing.value && c && c.sec === section.value;
    el.style.opacity = on ? '1' : '0';
    if (!on) return;
    const x = c.step * CELL;
    el.style.transform = `translateX(${x}px)`;
    if (performance.now() - touched.current > 2500 && (x < b.scrollLeft || x > b.scrollLeft + b.clientWidth - LABEL - CELL * 2)) b.scrollLeft = x;
  });
  // Al cambiar de instrumento, deja a la vista la altura donde hay notas
  useEffect(() => { box.current?.scrollTo({ left: 0 }); }, [i, sec]);

  const tap = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const s = Math.floor((e.clientX - r.left) / CELL), n = rows[Math.floor((e.clientY - r.top) / H)];
    if (s < 0 || s >= total || n === undefined) return;
    const hit = notes.find((x) => x.n === n && s >= x.s && s < x.s + x.l);
    edit((q) => {
      const tr = q.sections[sec].tracks;
      if (hit) tr[i] = tr[i].filter((x) => !(x.n === hit.n && x.s === hit.s));
      else tr[i].push({ s, n, l: drums ? 1 : Math.min(len.value, total - s), v: 0.8 });
    });
    if (!hit && !playing.value) engine.tap(i, n, 0.8, drums ? 0.1 : (len.value * 60) / p.bpm / 4);
  };
  return (
    <div class="grid-box" ref={box} onPointerDown={() => (touched.current = performance.now())} onWheel={() => (touched.current = performance.now())} style={{ '--c': info.color, '--cell': `${CELL}px`, '--h': `${H}px`, '--beat-w': `${CELL * 4}px`, '--bar-w': `${CELL * p.spb}px` }}>
      <div class="grid-labels" style={{ width: `${LABEL}px` }}>{rows.map((n) => <button key={n} class={!drums && n % 12 === p.root ? 'root' : ''} onPointerDown={() => engine.tap(i, n)}>{drums ? DRUMS[n] : noteName(n)}</button>)}</div>
      <div class="grid" role="application" aria-label={`Notas de ${info.name}, ${notes.length} puestas`} style={{ width: `${total * CELL}px`, height: `${rows.length * H}px` }} onClick={tap}>
        {!drums && rows.map((n, k) => n % 12 === p.root && <i key={n} class="rootline" style={{ top: `${k * H}px` }} />)}
        {notes.map((n: Note) => <b key={`${n.s}:${n.n}`} style={{ left: `${n.s * CELL + 1.5}px`, top: `${rows.indexOf(n.n) * H + 2}px`, width: `${Math.min(n.l, total - n.s) * CELL - 3}px`, height: `${H - 4}px`, opacity: String(0.45 + n.v * 0.55) }} />)}
        <div class="head" ref={head} />
      </div>
    </div>
  );
}

function IdeaSheet() {
  const pick = useSignal(project.value.genre || 'cumbia'), en = useSignal(0.65);
  const make = (play: boolean) => { sheet.value = null; void adopt(generateSong({ genre: pick.value, seed: seedNow(), energy: en.value })).then(() => play && engine.play()); };
  return (
    <Sheet title="Nueva canción" onClose={() => (sheet.value = null)}>
      <p class="soft">Elige un ritmo y la cabina compone batería, bajo, acordes y melodía. Después cambias lo que quieras.</p>
      <div class="genres">{GENRES.map((x) => <button key={x.id} aria-pressed={pick.value === x.id} onClick={() => (pick.value = x.id)}><strong>{x.name}</strong><span>{x.hint}</span></button>)}</div>
      <Slider label="Energía" value={en.value} min={0} max={1} step={0.05} show={en.value < 0.35 ? 'Tranquila' : en.value < 0.7 ? 'Media' : 'Alta'} onInput={(v) => (en.value = v)} />
      <button class="btn main wide" onClick={() => make(true)}><Icon n="spark" />Componer y escuchar</button>
      <button class="btn wide" onClick={() => { sheet.value = null; void adopt(emptyProject()); }}>Empezar en blanco</button>
    </Sheet>
  );
}

function SettingsSheet() {
  const p = project.value;
  const rekey = (root: number, scale: ScaleId) => edit((q) => {
    for (const s of SECTION_IDS) for (const i of INSTRUMENTS) if (i !== 'drums') for (const n of q.sections[s].tracks[i]) n.n = remap(n.n, p, { root, scale });
    q.root = root;
    q.scale = scale;
  });
  return (
    <Sheet title="Ajustes de la canción" onClose={() => (sheet.value = null)}>
      <label class="field">Nombre<input value={p.name} maxLength={120} onChange={(e) => patch({ name: e.currentTarget.value.trim() || 'Canción sin nombre' })} /></label>
      <Slider label="Tempo" value={p.bpm} min={50} max={200} step={1} show={`${p.bpm} BPM`} onInput={(bpm) => patch({ bpm })} />
      <Slider label="Swing" value={p.swing} min={0} max={1} step={0.05} show={`${Math.round(p.swing * 100)}%`} onInput={(swing) => patch({ swing })} reset={0} />
      <div class="two">
        <label class="field">Tono<select value={p.root} onChange={(e) => rekey(+e.currentTarget.value, p.scale)}>{NOTE_NAMES.map((n, k) => <option key={n} value={k}>{n}</option>)}</select></label>
        <label class="field">Escala<select value={p.scale} onChange={(e) => rekey(p.root, e.currentTarget.value as ScaleId)}>{Object.entries(SCALES).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}</select></label>
      </div>
      <p class="soft">Al cambiar el tono o la escala, toda la canción se mueve con ellos.</p>
    </Sheet>
  );
}

export function Crear() {
  const p = project.value, i = inst.value, sec = section.value;
  const genre = GENRES.find((g) => g.id === p.genre);
  const notes = p.sections[sec].tracks[i];
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = chips.current, c = b?.querySelector<HTMLElement>('[aria-pressed=true]'); if (b && c) b.scrollLeft = c.offsetLeft - (b.clientWidth - c.offsetWidth) / 2; }, [i]);
  const reroll = () => {
    const g = genre && genre.spb === p.spb ? genre : GENRES.find((x) => x.spb === p.spb)!;
    const seed = seedNow();
    // La armonía sale de la semilla; se toma del bajo actual para que la idea nueva combine con lo que ya hay
    const bassNow = p.sections[sec].tracks.bass.filter((n) => n.s % p.spb === 0).map((n) => n.n % 12).join();
    let best = seed;
    if (bassNow && i !== 'bass' && i !== 'drums') for (let k = 0; k < 60; k++) {
      const b = composeTrack(g, 'bass', sec, { root: p.root, scale: p.scale, energy: 0.7, seed: seed + k }).filter((n) => n.s % p.spb === 0).map((n) => n.n % 12).join();
      if (b === bassNow) { best = seed + k; break; }
    }
    edit((q) => { q.sections[sec].tracks[i] = composeTrack(g, i, sec, { root: p.root, scale: p.scale, energy: 0.35 + Math.random() * 0.6, seed: best, variation: 1 + (seed % 9999) }); });
  };
  return (
    <div class="view crear">
      <header class="top">
        <button class="title" onClick={() => (sheet.value = 'ajustes')}>
          <h1>{p.name}</h1>
          <span>{[genre?.name, `${NOTE_NAMES[p.root]} ${SCALES[p.scale].name.toLowerCase()}`, `${p.bpm} BPM`].filter(Boolean).join(', ')}<Icon n="down" s={14} /></span>
        </button>
        <button class="icon" aria-label="Deshacer" disabled={!canUndo.value} onClick={undo}><Icon n="undo" /></button>
        <button class="btn main" onClick={() => (sheet.value = 'idea')}><Icon n="spark" s={18} />Nueva</button>
      </header>

      <div class="sections" role="group" aria-label="Secciones">
        {SECTION_IDS.map((s) => <button key={s} aria-pressed={s === sec} class={heard.value?.sec === s ? 'on-air' : ''} onClick={() => (section.value = s)}>{p.sections[s].name}</button>)}
      </div>

      <div class="insts" role="group" aria-label="Instrumentos" ref={chips}>
        {INSTRUMENTS.map((k) => <button key={k} aria-pressed={k === i} class={p.mix[k].mute ? 'muted' : ''} style={{ '--c': INST_INFO[k].color }} onClick={() => (inst.value = k)}><i class={p.sections[sec].tracks[k].length ? 'has' : ''} />{INST_INFO[k].name}</button>)}
      </div>

      <Grid />

      <div class="tools">
        {i !== 'drums' && <div class="len"><span>Duración</span><Seg label="Duración de la nota" value={len.value} options={[[1, '1/16'], [2, '1/8'], [4, '1/4'], [8, '1/2']]} onChange={(v) => (len.value = v)} /></div>}
        <button class="btn" onClick={reroll}><Icon n="spark" s={18} />Otra idea</button>
        <button class="btn" disabled={!notes.length} onClick={() => edit((q) => { q.sections[sec].tracks[i] = []; })}><Icon n="trash" s={18} />Vaciar</button>
      </div>

      <section class="order">
        <h2>Orden de la canción</h2>
        <div class="chips">
          {p.song.map((s, k) => <button key={k} class={heard.value?.idx === k && heard.value?.sec === s ? 'on-air' : ''} aria-label={`Quitar ${p.sections[s].name}, lugar ${k + 1}`} disabled={p.song.length === 1} onClick={() => edit((q) => { q.song.splice(k, 1); })}>{p.sections[s].name}<Icon n="close" s={13} /></button>)}
        </div>
        <div class="chips add"><span>Agregar</span>{SECTION_IDS.map((s) => <button key={s} disabled={p.song.length >= 64} onClick={() => edit((q) => { q.song.push(s); })}><Icon n="plus" s={13} />{p.sections[s].name}</button>)}</div>
        <p class="soft">Cada sección dura {BARS} compases.</p>
      </section>
      {sheet.value === 'idea' && <IdeaSheet />}
      {sheet.value === 'ajustes' && <SettingsSheet />}
    </div>
  );
}
