import { INSTRUMENTS, sectionSteps, type Inst, type Note, type Project, type SectionId } from '../music/model';

export const stepSeconds = (bpm: number) => 60 / bpm / 4;
/** El swing retrasa las semicorcheas pares: es lo que hace que un ritmo "camine". */
export const swingDelay = (p: Pick<Project, 'swing' | 'bpm'>, step: number) => (step % 2 ? p.swing * 0.33 * stepSeconds(p.bpm) : 0);

export interface Timed { inst: Inst; note: Note; t: number; d: number }

export function notesAt(p: Project, sec: SectionId, step: number): Omit<Timed, 't'>[] {
  const out: Omit<Timed, 't'>[] = [];
  const ss = stepSeconds(p.bpm);
  for (const inst of INSTRUMENTS) for (const note of p.sections[sec].tracks[inst]) if (note.s === step) out.push({ inst, note, d: note.l * ss * 0.96 });
  return out;
}

/** Todas las notas de la canción con su tiempo en segundos (para exportar). */
export function flatten(p: Project, order: SectionId[] = p.song): { notes: Timed[]; seconds: number } {
  const ss = stepSeconds(p.bpm), len = sectionSteps(p);
  const notes: Timed[] = [];
  order.forEach((sec, k) => {
    for (const inst of INSTRUMENTS) for (const note of p.sections[sec].tracks[inst]) notes.push({ inst, note, t: (k * len + note.s) * ss + swingDelay(p, note.s), d: note.l * ss * 0.96 });
  });
  return { notes: notes.sort((a, b) => a.t - b.t), seconds: order.length * len * ss };
}
