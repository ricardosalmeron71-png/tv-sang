// Modelo de una canción. Todo lo que se guarda (en el cel y en la nube) tiene esta forma.
export const INSTRUMENTS = ['drums', 'bass', 'guitar', 'piano', 'accordion', 'trumpet', 'synth'] as const;
export type Inst = (typeof INSTRUMENTS)[number];

export const INST_INFO: Record<Inst, { name: string; color: string; low: number; high: number }> = {
  drums: { name: 'Batería', color: '#FFC81F', low: 0, high: 7 },
  bass: { name: 'Bajo', color: '#4FB3FF', low: 28, high: 52 },
  guitar: { name: 'Guitarra', color: '#FF8A3D', low: 45, high: 72 },
  piano: { name: 'Piano', color: '#F7F1DC', low: 48, high: 79 },
  accordion: { name: 'Acordeón', color: '#FF4F9A', low: 60, high: 88 },
  trumpet: { name: 'Trompeta', color: '#B9E34B', low: 58, high: 82 },
  synth: { name: 'Sinte', color: '#B3A6FF', low: 48, high: 84 },
};

/** Piezas de la batería: el valor `n` de una nota de batería es el índice de esta lista. */
export const DRUMS = ['Bombo', 'Tarola', 'Hi-hat', 'Hi-hat abierto', 'Palmas', 'Tom', 'Güira', 'Platillo'] as const;

export interface Note {
  s: number; // paso (semicorchea) dentro de la sección
  n: number; // nota MIDI, o pieza de batería
  l: number; // duración en pasos
  v: number; // fuerza 0..1
}
export const SECTION_IDS = ['A', 'B', 'C', 'D'] as const;
export type SectionId = (typeof SECTION_IDS)[number];
export interface Section {
  name: string;
  tracks: Record<Inst, Note[]>;
}
export interface Channel {
  vol: number; // 0..1.25
  pan: number; // -1..1
  mute: boolean;
  solo: boolean;
  low: number; // dB
  mid: number;
  high: number;
  rev: number; // 0..1
  dly: number;
}
export type ScaleId = 'mayor' | 'menor' | 'dorico' | 'mixolidio';
export interface Project {
  v: 1;
  id: string;
  name: string;
  genre: string;
  bpm: number;
  swing: number; // 0..1
  root: number; // 0 = Do
  scale: ScaleId;
  spb: 12 | 16; // pasos por compás (12 = 3/4, 16 = 4/4)
  sections: Record<SectionId, Section>;
  song: SectionId[];
  mix: Record<Inst, Channel>;
  master: number;
  createdAt: number;
  updatedAt: number;
}

export const BARS = 4;
export const sectionSteps = (p: Pick<Project, 'spb'>) => p.spb * BARS;

const each = <T,>(f: (i: Inst) => T) => Object.fromEntries(INSTRUMENTS.map((i) => [i, f(i)])) as Record<Inst, T>;
export const emptyTracks = (): Record<Inst, Note[]> => each(() => []);

export const defaultMix = (): Record<Inst, Channel> => {
  const vol: Record<Inst, number> = { drums: 0.9, bass: 0.85, guitar: 0.7, piano: 0.7, accordion: 0.62, trumpet: 0.6, synth: 0.5 };
  const pan: Record<Inst, number> = { drums: 0, bass: 0, guitar: -0.35, piano: 0.3, accordion: 0.15, trumpet: -0.15, synth: 0 };
  const rev: Record<Inst, number> = { drums: 0.08, bass: 0, guitar: 0.18, piano: 0.22, accordion: 0.2, trumpet: 0.32, synth: 0.3 };
  return each((i) => ({ vol: vol[i], pan: pan[i], mute: false, solo: false, low: 0, mid: 0, high: 0, rev: rev[i], dly: i === 'synth' ? 0.2 : 0 }));
};

export function emptyProject(): Project {
  const now = Date.now();
  return {
    v: 1, id: crypto.randomUUID(), name: 'Canción sin nombre', genre: '', bpm: 100, swing: 0, root: 0, scale: 'menor', spb: 16,
    sections: {
      A: { name: 'Entrada', tracks: emptyTracks() },
      B: { name: 'Verso', tracks: emptyTracks() },
      C: { name: 'Coro', tracks: emptyTracks() },
      D: { name: 'Puente', tracks: emptyTracks() },
    },
    song: ['A', 'B', 'C'], mix: defaultMix(), master: 0.9, createdAt: now, updatedAt: now,
  };
}

const num = (x: unknown, lo: number, hi: number, def: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : def;

/** Convierte cualquier cosa leída del disco o de la nube en un proyecto válido (o null si no se puede). */
export function sanitizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  if (r.v !== 1 || typeof r.id !== 'string') return null;
  const base = emptyProject();
  const spb = r.spb === 12 ? 12 : 16;
  const steps = spb * BARS;
  const p: Project = {
    ...base, id: r.id, spb,
    name: String(r.name ?? base.name).slice(0, 120) || base.name,
    genre: String(r.genre ?? '').slice(0, 40),
    bpm: num(r.bpm, 50, 200, 100), swing: num(r.swing, 0, 1, 0), root: Math.round(num(r.root, 0, 11, 0)),
    scale: ['mayor', 'menor', 'dorico', 'mixolidio'].includes(r.scale) ? r.scale : 'menor',
    master: num(r.master, 0, 1.25, 0.9),
    createdAt: num(r.createdAt, 0, 1e14, base.createdAt), updatedAt: num(r.updatedAt, 0, 1e14, base.updatedAt),
  };
  for (const id of SECTION_IDS) {
    const sec = r.sections?.[id];
    if (!sec) continue;
    p.sections[id].name = String(sec.name ?? p.sections[id].name).slice(0, 30);
    for (const i of INSTRUMENTS) {
      const list = Array.isArray(sec.tracks?.[i]) ? sec.tracks[i] : [];
      p.sections[id].tracks[i] = list.slice(0, 2000).flatMap((x: any) => {
        const s = Math.round(num(x?.s, -1, 9999, -1));
        if (s < 0 || s >= steps) return [];
        const n = Math.round(num(x.n, 0, i === 'drums' ? DRUMS.length - 1 : 127, 60));
        return [{ s, n, l: Math.round(num(x.l, 1, steps, 1)), v: num(x.v, 0.05, 1, 0.8) }];
      });
    }
  }
  if (Array.isArray(r.song)) p.song = r.song.filter((x: any) => SECTION_IDS.includes(x)).slice(0, 64);
  if (!p.song.length) p.song = ['A'];
  for (const i of INSTRUMENTS) {
    const c = r.mix?.[i], d = p.mix[i];
    if (!c) continue;
    p.mix[i] = {
      vol: num(c.vol, 0, 1.25, d.vol), pan: num(c.pan, -1, 1, d.pan), mute: !!c.mute, solo: !!c.solo,
      low: num(c.low, -18, 12, 0), mid: num(c.mid, -18, 12, 0), high: num(c.high, -18, 12, 0),
      rev: num(c.rev, 0, 1, d.rev), dly: num(c.dly, 0, 1, d.dly),
    };
  }
  return p;
}
