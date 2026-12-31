import type { ScaleId } from './model';

export const NOTE_NAMES = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
export const SCALES: Record<ScaleId, { name: string; steps: number[] }> = {
  mayor: { name: 'Mayor', steps: [0, 2, 4, 5, 7, 9, 11] },
  menor: { name: 'Menor', steps: [0, 2, 3, 5, 7, 8, 10] },
  dorico: { name: 'Dórico', steps: [0, 2, 3, 5, 7, 9, 10] },
  mixolidio: { name: 'Mixolidio', steps: [0, 2, 4, 5, 7, 9, 10] },
};

export const noteName = (midi: number) => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Grado de la escala (0 = tónica, puede pasar de 7 o ser negativo) a nota MIDI. */
export function degreeToMidi(root: number, scale: ScaleId, degree: number, octave = 4): number {
  const st = SCALES[scale].steps;
  const o = Math.floor(degree / 7);
  return 12 * (octave + 1 + o) + root + st[degree - o * 7];
}

export function inScale(root: number, scale: ScaleId, midi: number) {
  return SCALES[scale].steps.includes((((midi - root) % 12) + 12) % 12);
}

/** Notas de la escala entre dos notas MIDI, de grave a agudo. */
export function scaleNotes(root: number, scale: ScaleId, low: number, high: number): number[] {
  const out: number[] = [];
  for (let m = low; m <= high; m++) if (inScale(root, scale, m)) out.push(m);
  return out;
}

/** Clases de altura (0..11) del acorde construido por terceras sobre un grado. */
export function chordClasses(root: number, scale: ScaleId, degree: number, seventh = false): number[] {
  return (seventh ? [0, 2, 4, 6] : [0, 2, 4]).map((d) => degreeToMidi(root, scale, degree + d) % 12);
}

/** Acomoda el acorde lo más cerca posible de `center`, para que los cambios suenen suaves. */
export function voiceChord(classes: number[], center: number): number[] {
  return classes
    .map((c) => {
      let m = c + 12 * Math.round((center - c) / 12);
      while (m < center - 6) m += 12;
      while (m > center + 6) m -= 12;
      return m;
    })
    .sort((a, b) => a - b);
}

/** Mueve la nota a la más cercana de la nueva escala, conservando el grado cuando se puede. */
export function remap(midi: number, from: { root: number; scale: ScaleId }, to: { root: number; scale: ScaleId }): number {
  let shift = to.root - from.root;
  if (shift > 6) shift -= 12;
  if (shift < -6) shift += 12;
  const rel = (((midi - from.root) % 12) + 12) % 12;
  const deg = SCALES[from.scale].steps.indexOf(rel);
  const adjust = deg >= 0 ? SCALES[to.scale].steps[deg] - rel : 0;
  return midi + shift + adjust;
}
