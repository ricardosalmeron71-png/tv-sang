import type { Project } from '../music/model';
import { applyMix, buildGraph } from './graph';
import { flatten } from './timeline';
import { playNote } from './voices';

/** Silencio antes de la primera nota, para que el ataque no se corte. */
export const LEAD_IN = 0.02;

/** Calcula la canción completa (más rápido que en tiempo real). */
export async function renderSong(p: Project, sampleRate = 44100): Promise<AudioBuffer> {
  const { notes, seconds } = flatten(p);
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds + 2) * sampleRate), sampleRate);
  const g = buildGraph(ctx);
  applyMix(ctx, g, p.mix, p.master, p.bpm, true);
  const put = (x: (typeof notes)[number]) => playNote(ctx, g.strips[x.inst].input, x.inst, x.note.n, x.t + LEAD_IN, x.d, x.note.v);
  // Programar todo de golpe es lento (el navegador revisa cada nota en cada instante). Donde se puede,
  // el cálculo se detiene cada segundo para agregar sólo lo que sigue; Safari y Firefox no lo permiten.
  let k = 0;
  const upTo = (t: number) => { while (k < notes.length && notes[k].t < t) put(notes[k++]); };
  if (typeof ctx.suspend === 'function') {
    upTo(1.5);
    for (let t = 1; t < seconds; t++) void ctx.suspend(t).then(() => { upTo(t + 1.5); return ctx.resume(); });
  } else upTo(Infinity);
  return ctx.startRendering();
}
