import { computed, signal } from '@preact/signals';
import { engine, playing } from './audio/engine';
import { decks } from './audio/decks';
import { db } from './db';
import { generateSong } from './music/generator';
import { sanitizeProject, type Channel, type Inst, type Project, type SectionId } from './music/model';
import { sync } from './cloud/sync';
import { pauseForStudio } from './spotify/player';

export type Tab = 'crear' | 'escenario' | 'mezclar' | 'escuchar' | 'canciones';
export const TABS: Tab[] = ['crear', 'escenario', 'mezclar', 'escuchar', 'canciones'];
const fromHash = (): Tab => (TABS.includes(location.hash.slice(1) as Tab) ? (location.hash.slice(1) as Tab) : 'crear');
export const tab = signal<Tab>(fromHash());
addEventListener('hashchange', () => { tab.value = fromHash(); });
export const go = (t: Tab) => { if (t !== tab.value) location.hash = t; };

export const project = signal<Project>(generateSong({ genre: 'cumbia', seed: 20, energy: 0.65 }));
export const section = signal<SectionId>('C');
/** El instrumento que lleva la melodía en el coro: es lo más interesante para ver primero. */
const leadOf = (p: Project): Inst => {
  const t = p.sections.C.tracks;
  return [...(['accordion', 'trumpet', 'synth', 'guitar', 'piano', 'bass'] as const)].find((i) => new Set(t[i].map((n) => n.n)).size > 4) ?? 'drums';
};
export const inst = signal<Inst>(leadOf(project.value));
export const library = signal<Project[]>([]);
const undoStack = signal<Project[]>([]);
export const canUndo = computed(() => undoStack.value.length > 0);

export const toast = signal<{ text: string; id: number; action?: { label: string; run: () => void } } | null>(null);
let toastTimer: ReturnType<typeof setTimeout>;
export function say(text: string, action?: { label: string; run: () => void }) {
  toast.value = { text, id: Date.now(), action };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), action ? 7000 : 3800);
}

let saveTimer: ReturnType<typeof setTimeout> | undefined, syncTimer: ReturnType<typeof setTimeout> | undefined;
async function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  const p = project.value;
  try {
    await db.putProject(p);
    await db.set('last', p.id);
    library.value = [p, ...library.value.filter((x) => x.id !== p.id)].sort((a, b) => b.updatedAt - a.updatedAt);
  } catch { say('No se pudo guardar en este dispositivo. Revisa el espacio libre.'); }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncAll, 4000);
}
function touch(p: Project) {
  project.value = { ...p, updatedAt: Date.now() };
  engine.syncMix();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 700);
}
document.addEventListener('visibilitychange', () => document.hidden && saveTimer && void saveNow());

/** Cambia la canción dejando un punto para deshacer. */
export function edit(f: (p: Project) => void) {
  undoStack.value = [...undoStack.value.slice(-39), project.value];
  const p = structuredClone(project.value);
  f(p);
  touch(p);
  engine.warm();
}
/** Cambio continuo (perillas): sin copiar todo ni llenar el historial. */
export const patch = (p: Partial<Project>) => touch({ ...project.value, ...p });
export const patchMix = (i: Inst, c: Partial<Channel>) => patch({ mix: { ...project.value.mix, [i]: { ...project.value.mix[i], ...c } } });
export function undo() {
  const last = undoStack.value.at(-1);
  if (!last) return;
  undoStack.value = undoStack.value.slice(0, -1);
  touch(last);
}

export async function openProject(p: Project, keepPlaying = false) {
  if (saveTimer) await saveNow();
  if (playing.value && !keepPlaying) engine.stop();
  undoStack.value = [];
  project.value = p;
  engine.syncMix();
  engine.warm();
  void db.set('last', p.id).catch(() => {});
}
/** Abre una canción recién creada y la guarda. */
export async function adopt(p: Project) {
  await openProject(p);
  touch(p);
  section.value = 'C';
  inst.value = leadOf(p);
}
export async function removeProject(p: Project) {
  await db.delProject(p.id);
  await db.set('deleted', [...((await db.get<string[]>('deleted')) ?? []), p.id]);
  library.value = library.value.filter((x) => x.id !== p.id);
  if (project.value.id === p.id) {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    await openProject(library.value[0] ?? generateSong({ genre: 'cumbia', seed: 20, energy: 0.65 }));
  }
  say(`Borraste "${p.name}"`, {
    label: 'Deshacer',
    run: async () => {
      await db.set('deleted', ((await db.get<string[]>('deleted')) ?? []).filter((x) => x !== p.id));
      const back = { ...p, updatedAt: Date.now() };
      await db.putProject(back);
      library.value = [back, ...library.value];
      syncAll();
    },
  });
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncAll, 7500);
}
export function syncAll() {
  return sync((p) => {
    library.value = [p, ...library.value.filter((x) => x.id !== p.id)].sort((a, b) => b.updatedAt - a.updatedAt);
    if (project.value.id === p.id && p.updatedAt > project.value.updatedAt) project.value = p;
  });
}

export async function boot() {
  engine.init(() => project.value, () => section.value);
  engine.beforeSound = pauseForStudio;
  try {
    const all = (await db.projects()).map(sanitizeProject).filter((p): p is Project => !!p).sort((a, b) => b.updatedAt - a.updatedAt);
    library.value = all;
    const last = await db.get<string>('last');
    const p = all.find((x) => x.id === last) ?? all[0];
    if (p) { project.value = p; inst.value = leadOf(p); }
  } catch { say('Este navegador no permite guardar. Tus cambios se perderán al cerrar.'); }
}
/** Calla la cabina antes de que suene Spotify. */
export function silenceStudio() {
  if (playing.value) engine.stop();
  for (const d of decks) d.pause();
}
