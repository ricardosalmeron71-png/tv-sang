import { describe, expect, it } from 'vitest';
import { GENRES, generateSong } from '../src/music/generator';
import { DRUMS, INSTRUMENTS, SECTION_IDS, sanitizeProject, sectionSteps } from '../src/music/model';
import { degreeToMidi, inScale, remap, voiceChord } from '../src/music/theory';

describe('teoría', () => {
  it('convierte grados a notas', () => {
    expect(degreeToMidi(0, 'mayor', 0)).toBe(60);
    expect(degreeToMidi(0, 'mayor', 7)).toBe(72);
    expect(degreeToMidi(9, 'menor', -1, 4)).toBe(67);
  });
  it('acomoda acordes cerca del centro', () => {
    for (const n of voiceChord([0, 4, 7], 60)) expect(Math.abs(n - 60)).toBeLessThanOrEqual(6);
  });
  it('cambia de tono conservando el grado', () => {
    expect(remap(64, { root: 0, scale: 'mayor' }, { root: 2, scale: 'menor' })).toBe(65); // 3.ª mayor de Do → 3.ª menor de Re
  });
});

describe('generador', () => {
  it('todos los géneros producen canciones válidas, en tono y dentro del compás', () => {
    for (const g of GENRES) {
      for (const str of [...g.drums.flatMap((d) => Object.values(d)), g.bass.pat, ...g.comps.map((c) => c.pat), ...g.lead.rhythms]) expect(str, g.id).toHaveLength(g.spb);
      for (let seed = 1; seed <= 40; seed++) {
        const p = generateSong({ genre: g.id, seed, energy: (seed % 5) / 4 });
        for (const id of SECTION_IDS) for (const i of INSTRUMENTS) for (const n of p.sections[id].tracks[i]) {
          expect(n.s).toBeGreaterThanOrEqual(0);
          expect(n.s).toBeLessThan(sectionSteps(p));
          expect(n.l).toBeGreaterThan(0);
          expect(n.v).toBeLessThanOrEqual(1);
          if (i === 'drums') expect(n.n).toBeLessThan(DRUMS.length);
          else expect(inScale(p.root, p.scale, n.n), `${g.id} ${i} ${n.n}`).toBe(true);
          if (i === 'bass') { expect(n.n).toBeGreaterThanOrEqual(26); expect(n.n).toBeLessThanOrEqual(56); }
        }
        expect(p.sections.C.tracks.bass.length).toBeGreaterThan(0);
        expect(sanitizeProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
      }
    }
  });
  it('la misma semilla da la misma música', () => {
    const a = generateSong({ genre: 'cumbia', seed: 7, energy: 0.6 }), b = generateSong({ genre: 'cumbia', seed: 7, energy: 0.6 });
    expect(a.sections).toEqual(b.sections);
  });
  it('rechaza datos que no son un proyecto y repara los dañados', () => {
    expect(sanitizeProject(null)).toBeNull();
    expect(sanitizeProject({ v: 2 })).toBeNull();
    const p = sanitizeProject({ v: 1, id: 'x', bpm: 9999, song: ['Z'], sections: { A: { tracks: { bass: [{ s: 500, n: 40 }, { s: 1, n: 40 }] } } } })!;
    expect(p.bpm).toBe(200);
    expect(p.song).toEqual(['A']);
    expect(p.sections.A.tracks.bass).toHaveLength(1);
  });
});
