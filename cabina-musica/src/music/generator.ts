import { BARS, INSTRUMENTS, INST_INFO, SECTION_IDS, defaultMix, emptyProject, emptyTracks, type Inst, type Note, type Project, type ScaleId, type SectionId } from './model';
import { chordClasses, scaleNotes, voiceChord } from './theory';

/** Azar con semilla: la misma semilla siempre da la misma canción. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const pick = <T,>(r: Rand, a: readonly T[]): T => a[Math.floor(r() * a.length)];

// Patrones: X = golpe fuerte, x = normal, o = suave, . = silencio. Un compás por cadena.
// Piezas: 0 bombo, 1 tarola, 2 hi-hat, 3 hi-hat abierto, 4 palmas, 5 tom, 6 güira, 7 platillo
type DrumPattern = Partial<Record<number, string>>;
interface Comp { inst: Inst; pat: string; len: number; mode: 'acorde' | 'arpegio'; in: string; center: number; seventh?: boolean }
export interface Genre {
  id: string; name: string; hint: string;
  bpm: [number, number]; spb: 12 | 16; swing: number; scales: ScaleId[];
  progs: number[][]; // grados, uno por compás
  drums: DrumPattern[]; drumsIn: string;
  bass: { pat: string; notes: string; len: number }; // notes: r raíz, q quinta, o octava, t tercera
  comps: Comp[];
  lead: { insts: Inst[]; rhythms: string[]; in: string };
  song: string;
}

export const GENRES: Genre[] = [
  {
    id: 'norteno', name: 'Norteño', hint: 'Polka con acordeón y bajo sexto', bpm: [112, 126], spb: 16, swing: 0, scales: ['mayor'],
    progs: [[0, 0, 4, 0], [0, 3, 4, 0], [0, 4, 4, 0]],
    drums: [{ 0: 'X...x...X...x...', 1: '..x...x...x...x.', 2: '..o...o...o...o.' }], drumsIn: 'ABCD',
    bass: { pat: 'x...x...x...x...', notes: 'rqrq', len: 3 },
    comps: [{ inst: 'guitar', pat: '..x...x...x...x.', len: 1, mode: 'acorde', in: 'ABCD', center: 58 }],
    lead: { insts: ['accordion'], rhythms: ['x.x.x.x.x...x...', 'x...x.x.x.x.x...', 'x.xxx.x.x...x.x.'], in: 'AC' }, song: 'ABCABCDC',
  },
  {
    id: 'cumbia', name: 'Cumbia', hint: 'Güira, bajo saltado y acordeón', bpm: [88, 102], spb: 16, swing: 0, scales: ['menor'],
    progs: [[0, 0, 4, 0], [0, 3, 6, 2], [0, 6, 5, 4], [0, 5, 6, 0]],
    drums: [{ 0: 'X.......X.......', 6: 'X.ooX.ooX.ooX.oo', 5: '......x.......xx', 1: '....o.......o...' }], drumsIn: 'ABCD',
    bass: { pat: 'x.......x...x...', notes: 'rtq', len: 4 },
    comps: [
      { inst: 'piano', pat: '....x.......x...', len: 2, mode: 'acorde', in: 'BCD', center: 64 },
      { inst: 'guitar', pat: '..x...x...x...x.', len: 1, mode: 'acorde', in: 'C', center: 57 },
    ],
    lead: { insts: ['accordion', 'trumpet'], rhythms: ['x..x..x.x...x...', 'x.x.x..xx.......', '..x.x.x.x..x..x.'], in: 'ACD' }, song: 'ABCABCDCC',
  },
  {
    id: 'reggaeton', name: 'Reggaetón', hint: 'Dembow con sinte', bpm: [88, 98], spb: 16, swing: 0, scales: ['menor'],
    progs: [[0, 5, 2, 6], [0, 5, 6, 4], [0, 3, 5, 6]],
    drums: [{ 0: 'X...X...X...X...', 1: '...x..x....x..x.', 2: 'o.o.o.o.o.o.o.o.' }, { 0: 'X...X...X...X...', 4: '...x..x....x..x.', 2: '..o...o...o...o.' }], drumsIn: 'BC',
    bass: { pat: 'x..x..x.x..x..x.', notes: 'rrorrq', len: 2 },
    comps: [
      { inst: 'synth', pat: 'x...............', len: 15, mode: 'acorde', in: 'BCD', center: 60 },
      { inst: 'piano', pat: 'x..x..x.x..x..x.', len: 2, mode: 'arpegio', in: 'AC', center: 69 },
    ],
    lead: { insts: ['synth', 'trumpet'], rhythms: ['x..x..x...x.x...', 'x.xx..x.x.......', '..x..x..x..x..x.'], in: 'C' }, song: 'ABCBCDCC',
  },
  {
    id: 'tumbado', name: 'Corrido tumbado', hint: 'Requinto en 3/4 y metales', bpm: [124, 142], spb: 12, swing: 0, scales: ['menor'],
    progs: [[0, 6, 5, 4], [0, 0, 6, 5], [0, 3, 6, 2]],
    drums: [{ 0: 'x...........', 2: '....o...o...' }], drumsIn: 'C',
    bass: { pat: 'x...x...x...', notes: 'rqo', len: 3 },
    comps: [{ inst: 'guitar', pat: '..x.x.x.x.x.', len: 2, mode: 'arpegio', in: 'ABCD', center: 62 }],
    lead: { insts: ['trumpet', 'guitar'], rhythms: ['x...x.x.x...', 'x.....x.x.x.', 'x.x.x.x.....'], in: 'AC' }, song: 'ABBCABCDC',
  },
  {
    id: 'balada', name: 'Balada', hint: 'Piano lento y sentimental', bpm: [66, 80], spb: 16, swing: 0, scales: ['mayor', 'menor'],
    progs: [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4]],
    drums: [{ 0: 'X......xX.......', 1: '....x.......x...', 2: 'x.o.x.o.x.o.x.o.' }], drumsIn: 'BC',
    bass: { pat: 'x.......x.......', notes: 'rr', len: 7 },
    comps: [
      { inst: 'piano', pat: 'x.x.x.x.x.x.x.x.', len: 4, mode: 'arpegio', in: 'ABCD', center: 62 },
      { inst: 'synth', pat: 'x...............', len: 16, mode: 'acorde', in: 'CD', center: 60 },
    ],
    lead: { insts: ['piano', 'trumpet'], rhythms: ['x...x.x.x.......', 'x.....x.x...x...', '....x.x.x...x.x.'], in: 'C' }, song: 'ABBCBCDCA',
  },
  {
    id: 'rock', name: 'Rock', hint: 'Guitarras y batería de frente', bpm: [116, 142], spb: 16, swing: 0, scales: ['menor', 'mixolidio'],
    progs: [[0, 5, 2, 6], [0, 6, 3, 0], [0, 3, 5, 4]],
    drums: [{ 0: 'X.....x.X.......', 1: '....X.......X...', 2: 'x.x.x.x.x.x.x.x.' }, { 0: 'X..x....X.x.....', 1: '....X.......X...', 2: 'x.x.x.x.x.x.x.x.' }], drumsIn: 'ABC',
    bass: { pat: 'x.x.x.x.x.x.x.x.', notes: 'rrrrrrro', len: 2 },
    comps: [
      { inst: 'guitar', pat: 'x..x..x.x.x.x.x.', len: 2, mode: 'acorde', in: 'ABC', center: 52 },
      { inst: 'guitar', pat: 'x.x.x.x.x.x.x.x.', len: 3, mode: 'arpegio', in: 'D', center: 60 },
    ],
    lead: { insts: ['guitar', 'synth'], rhythms: ['x...x.x.x.x.....', 'x.x.x...x.x.x...', 'x..x..x.x.......'], in: 'CD' }, song: 'ABBCBCDCC',
  },
  {
    id: 'lofi', name: 'Lo-fi', hint: 'Tranquilo, para trabajar', bpm: [72, 86], spb: 16, swing: 0.55, scales: ['dorico', 'menor'],
    progs: [[0, 3, 0, 3], [1, 4, 0, 5], [3, 4, 0, 0]],
    drums: [{ 0: 'X......x..x.....', 1: '....x.......x...', 2: 'x.o.x.o.x.o.x.oo' }], drumsIn: 'ABC',
    bass: { pat: 'x.....x...x.....', notes: 'rqr', len: 5 },
    comps: [{ inst: 'piano', pat: 'x.........x.....', len: 7, mode: 'acorde', in: 'ABCD', center: 62, seventh: true }],
    lead: { insts: ['guitar', 'synth'], rhythms: ['..x.x...x.......', 'x...x..x........', '......x.x.x.....'], in: 'BC' }, song: 'ABABCDBC',
  },
  {
    id: 'house', name: 'House', hint: 'Cuatro por cuatro para bailar', bpm: [120, 128], spb: 16, swing: 0.12, scales: ['menor', 'dorico'],
    progs: [[0, 5, 3, 4], [0, 0, 5, 6], [0, 2, 6, 3]],
    drums: [{ 0: 'X...X...X...X...', 4: '....x.......x...', 3: '..x...x...x...x.', 2: 'o.o.o.o.o.o.o.oo' }], drumsIn: 'BC',
    bass: { pat: '..x...x...x...x.', notes: 'rror', len: 2 },
    comps: [
      { inst: 'piano', pat: 'x..x..x...x..x..', len: 2, mode: 'acorde', in: 'BC', center: 64, seventh: true },
      { inst: 'synth', pat: 'x...............', len: 16, mode: 'acorde', in: 'AD', center: 60 },
    ],
    lead: { insts: ['synth'], rhythms: ['x..x..x.....x...', '..x.x...x.x.....', 'x.x...x.x...x...'], in: 'CD' }, song: 'ABCCDBCCA',
  },
  {
    id: 'trap', name: 'Trap', hint: '808 pesado y hi-hats rápidos', bpm: [130, 146], spb: 16, swing: 0, scales: ['menor'],
    progs: [[0, 0, 5, 4], [0, 5, 0, 6], [0, 3, 5, 0]],
    drums: [{ 0: 'X.....x...x.....', 1: '........X.......', 2: 'x.x.x.xxx.x.xxxx' }, { 0: 'X..x......x..x..', 4: '........X.......', 2: 'x.xxx.x.x.x.xxx.' }], drumsIn: 'BC',
    bass: { pat: 'x.....x...x.....', notes: 'rrq', len: 5 },
    comps: [
      { inst: 'piano', pat: 'x...x...x...x...', len: 4, mode: 'arpegio', in: 'ABC', center: 72 },
      { inst: 'synth', pat: 'x...............', len: 16, mode: 'acorde', in: 'CD', center: 57 },
    ],
    lead: { insts: ['synth', 'trumpet'], rhythms: ['x.....x.x.......', '....x...x.x.....', 'x...x.......x...'], in: 'C' }, song: 'ABCBCDC',
  },
];

const VEL: Record<string, number> = { X: 1, x: 0.8, o: 0.45 };
interface Ctx { g: Genre; root: number; scale: ScaleId; spb: number; energy: number }

function genDrums(c: Ctx, sec: SectionId, r: Rand): Note[] {
  const { g, spb } = c;
  const out: Note[] = [];
  const active = g.drumsIn.includes(sec);
  const pat = pick(r, g.drums);
  for (let b = 0; b < BARS; b++) {
    for (const [piece, str] of Object.entries(pat)) {
      const n = +piece;
      // Fuera de sus secciones la batería sólo marca con hi-hat o güira
      if (!active && !((n === 2 || n === 6) && (sec === 'A' || sec === 'D') && c.energy > 0.25)) continue;
      for (let s = 0; s < spb; s++) {
        const ch = str![s];
        if (ch === '.') continue;
        if (ch === 'o' && c.energy < 0.35 && r() < 0.6) continue;
        out.push({ s: b * spb + s, n, l: 1, v: Math.min(1, VEL[ch] * (0.9 + r() * 0.15)) });
      }
      // Notas fantasma cuando hay mucha energía
      if (active && n === 0 && c.energy > 0.7 && r() < 0.5) out.push({ s: b * spb + spb - 2, n: 0, l: 1, v: 0.55 });
    }
  }
  if (active) {
    // Remate al final del cuarto compás
    if (c.energy > 0.3) {
      const start = BARS * spb - 4;
      const keep = out.filter((x) => x.s < start || (x.n !== 1 && x.n !== 4 && x.n !== 5));
      out.length = 0;
      out.push(...keep);
      [1, 1, 5, 5].forEach((n, i) => r() < 0.55 + c.energy * 0.4 && out.push({ s: start + i, n, l: 1, v: 0.6 + i * 0.12 }));
    }
    if (sec === 'C') out.push({ s: 0, n: 7, l: 1, v: 0.8 });
  }
  return dedupe(out);
}

function genBass(c: Ctx, sec: SectionId, prog: number[]): Note[] {
  if (sec === 'A' && c.energy < 0.5) return [];
  const { g, root, scale, spb } = c;
  const out: Note[] = [];
  prog.forEach((deg, b) => {
    const [r0, t0, q0] = chordClasses(root, scale, deg);
    const r1 = r0 + 24 < 28 ? r0 + 36 : r0 + 24;
    const up = (cls: number) => { let m = r1; while (m % 12 !== cls) m++; return m; };
    const base = r1 > 38 ? r1 - 12 < 28 ? r1 : r1 - 12 : r1;
    const map: Record<string, number> = { r: base, q: up(q0) - (r1 - base), t: up(t0) - (r1 - base), o: base + 12 };
    let k = 0;
    for (let s = 0; s < spb; s++) {
      if (g.bass.pat[s] !== 'x') continue;
      if (sec === 'D' && s > 0) break; // en el puente sólo la nota larga
      out.push({ s: b * spb + s, n: map[g.bass.notes[k++ % g.bass.notes.length]], l: sec === 'D' ? spb - 1 : g.bass.len, v: s === 0 ? 0.95 : 0.8 });
    }
  });
  return out;
}

function genComp(c: Ctx, inst: Inst, sec: SectionId, prog: number[], r: Rand): Note[] {
  const out: Note[] = [];
  for (const cp of c.g.comps) {
    if (cp.inst !== inst || !cp.in.includes(sec)) continue;
    const shape = pick(r, [[0, 1, 2, 1], [0, 2, 1, 2], [2, 1, 0, 1], [0, 1, 2, 3]]);
    prog.forEach((deg, b) => {
      const ch = voiceChord(chordClasses(c.root, c.scale, deg, cp.seventh), cp.center);
      const arp = [...ch, ch[0] + 12];
      let k = 0;
      for (let s = 0; s < c.spb; s++) {
        if (cp.pat[s] !== 'x') continue;
        const at = b * c.spb + s;
        if (cp.mode === 'acorde') for (const n of ch) out.push({ s: at, n, l: cp.len, v: 0.55 + (s === 0 ? 0.1 : 0) + r() * 0.06 });
        else out.push({ s: at, n: arp[shape[k++ % shape.length] % arp.length], l: cp.len, v: 0.6 + r() * 0.12 });
      }
    });
  }
  return out;
}

/** Melodía por motivos: el compás 3 repite la idea del 1 sobre otro acorde y el 4 descansa en la tónica del acorde. */
function genLead(c: Ctx, inst: Inst, sec: SectionId, prog: number[], r: Rand): Note[] {
  const info = INST_INFO[inst];
  const lift = sec === 'C' ? 2 : 0;
  const center = Math.round((info.low + info.high) / 2) + lift;
  const pool = scaleNotes(c.root, c.scale, center - 9, center + 10);
  const near = (arr: number[], m: number) => arr.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
  const rh = [pick(r, c.g.lead.rhythms), pick(r, c.g.lead.rhythms)];
  const moves = Array.from({ length: 2 }, () => Array.from({ length: c.spb }, () => pick(r, [-2, -1, -1, 0, 1, 1, 2])));
  const out: Note[] = [];
  let idx = Math.floor(pool.length / 2);
  prog.forEach((deg, b) => {
    const cls = chordClasses(c.root, c.scale, deg);
    const tones = pool.filter((n) => cls.includes(n % 12));
    const which = b === 1 ? 1 : 0;
    let pat = rh[which];
    if (b === BARS - 1) pat = pat.slice(0, c.spb / 2).padEnd(c.spb, '.');
    const on = [...pat].flatMap((ch, s) => (ch === 'x' ? [s] : []));
    if (b === 0 || b === 2) idx = pool.indexOf(near(tones, center));
    on.forEach((s, k) => {
      if (k) idx += moves[which][k];
      if (idx < 0) idx = 1;
      if (idx >= pool.length) idx = pool.length - 2;
      let n = pool[idx];
      const last = b === BARS - 1 && k === on.length - 1;
      if (last) n = near(pool.filter((m) => m % 12 === cls[0]), n);
      else if (s % 4 === 0) n = near(tones, n);
      idx = pool.indexOf(n);
      const next = on[k + 1] ?? c.spb;
      out.push({ s: b * c.spb + s, n, l: Math.max(1, last ? c.spb - s : Math.min(6, next - s)), v: s % 4 === 0 ? 0.85 : 0.7 });
    });
  });
  return out;
}

const dedupe = (a: Note[]) => {
  const seen = new Set<string>();
  return a.filter((x) => { const k = `${x.s}:${x.n}`; return seen.has(k) ? false : (seen.add(k), true); });
};

function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export interface GenOptions { genre: string; seed: number; energy: number; root?: number; bpm?: number }

/** Compone las notas de un instrumento en una sección. */
export function composeTrack(g: Genre, inst: Inst, sec: SectionId, o: { root: number; scale: ScaleId; energy: number; seed: number; variation?: number }): Note[] {
  // Acordes e instrumento melódico dependen sólo de la semilla, para que todos los instrumentos coincidan
  const base = rng(o.seed);
  const verse = pick(base, g.progs), chorus = pick(base, g.progs);
  const leadInst = pick(base, g.lead.insts);
  const prog = sec === 'C' || sec === 'A' ? chorus : sec === 'D' ? [...verse].reverse() : verse;
  const r = rng(hash(`${o.seed}:${inst}:${sec === 'A' && inst === leadInst ? 'C' : sec}:${o.variation ?? 0}`));
  const c: Ctx = { g, root: o.root, scale: o.scale, spb: g.spb, energy: o.energy };
  if (inst === 'drums') return genDrums(c, sec, r);
  if (inst === 'bass') return genBass(c, sec, prog);
  const notes = genComp(c, inst, sec, prog, r);
  // "Otra idea" también puede poner a cantar a un instrumento que estaba callado
  const sings = inst === leadInst ? g.lead.in.includes(sec) : (o.variation ?? 0) > 0 && !notes.length;
  if (sings) notes.push(...genLead(c, inst, sec, prog, r));
  return dedupe(notes);
}

const WORDS_A = ['Noche', 'Camino', 'Luna', 'Fuego', 'Calle', 'Viento', 'Lluvia', 'Frontera', 'Madrugada', 'Espejo', 'Domingo', 'Mar'];
const WORDS_B = ['de cobre', 'sin prisa', 'del norte', 'y regreso', 'en vela', 'de neón', 'prestada', 'a dos voces', 'de enero', 'al revés', 'en la sierra', 'contigo'];

export function generateSong(o: GenOptions): Project {
  const g = GENRES.find((x) => x.id === o.genre) ?? GENRES[0];
  const r = rng(o.seed ^ 0x9e3779b9);
  const p = emptyProject();
  p.genre = g.id;
  p.spb = g.spb;
  p.swing = g.swing;
  p.scale = pick(r, g.scales);
  p.root = o.root ?? pick(r, [0, 2, 4, 5, 7, 9]);
  p.bpm = o.bpm ?? Math.round(g.bpm[0] + (g.bpm[1] - g.bpm[0]) * (0.25 + 0.5 * o.energy + 0.25 * r()));
  p.name = `${pick(r, WORDS_A)} ${pick(r, WORDS_B)}`;
  p.song = [...g.song] as SectionId[];
  p.mix = defaultMix();
  for (const id of SECTION_IDS) {
    p.sections[id].tracks = emptyTracks();
    for (const i of INSTRUMENTS) p.sections[id].tracks[i] = composeTrack(g, i, id, { root: p.root, scale: p.scale, energy: o.energy, seed: o.seed });
  }
  return p;
}

