import { signal } from '@preact/signals';
import { db } from '../db';
import { sanitizeProject, type Project } from '../music/model';
import { rpc, user } from './supabase';

export type SyncState = 'off' | 'busy' | 'ok' | 'error';
export const syncState = signal<SyncState>('off');

interface Meta { id: string; updated_at: number }
/** Qué hacer con cada proyecto al comparar el cel con la nube: gana la versión más reciente. */
export function plan(local: Meta[], remote: Meta[], deleted: string[]) {
  const R = new Map(remote.map((r) => [r.id, r.updated_at])), L = new Map(local.map((l) => [l.id, l.updated_at]));
  const del = new Set(deleted);
  return {
    up: local.filter((l) => !del.has(l.id) && l.updated_at > (R.get(l.id) ?? 0)).map((l) => l.id),
    down: remote.filter((r) => !del.has(r.id) && r.updated_at > (L.get(r.id) ?? 0)).map((r) => r.id),
    remove: deleted.filter((id) => R.has(id)),
  };
}

const upload = (p: Project) => rpc('musica_project_save', { p_id: p.id, p_name: p.name, p_genre: p.genre, p_data: p, p_updated: p.updatedAt });

let running: Promise<void> | null = null, again = false;
export function sync(onDownload: (p: Project) => void): Promise<void> {
  if (!user.value) { syncState.value = 'off'; return Promise.resolve(); }
  if (running) { again = true; return running; }
  running = (async () => {
    syncState.value = 'busy';
    try {
      do {
        again = false;
        const uid = user.value!.id;
        // Si otra persona usó este cel con su cuenta, sus canciones no se suben a la mía
        const owners = (await db.get<Record<string, string>>('owners')) ?? {};
        const all = (await db.projects()).map(sanitizeProject).filter((p): p is Project => !!p && (owners[p.id] ?? uid) === uid);
        const deleted = (await db.get<string[]>('deleted')) ?? [];
        const remote = await rpc<Meta[]>('musica_projects_list');
        const todo = plan(all.map((p) => ({ id: p.id, updated_at: p.updatedAt })), remote, deleted);
        for (const id of todo.remove) await rpc('musica_project_delete', { p_id: id });
        for (const id of todo.up) await upload(all.find((p) => p.id === id)!);
        for (const id of todo.down) {
          const p = sanitizeProject(await rpc('musica_project_get', { p_id: id }));
          if (p && user.value?.id === uid) { await db.putProject(p); onDownload(p); }
        }
        for (const id of [...all.map((p) => p.id), ...todo.down]) owners[id] = uid;
        await db.set('owners', owners);
        const still = (await db.get<string[]>('deleted')) ?? [];
        await db.set('deleted', still.filter((id) => !deleted.includes(id)));
      } while (again);
      syncState.value = 'ok';
    } catch (e) {
      console.warn('sync', e);
      syncState.value = 'error';
    } finally {
      running = null;
    }
  })();
  return running;
}
