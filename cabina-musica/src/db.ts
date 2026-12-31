// Guardado en el cel (IndexedDB). Funciona sin cuenta y sin internet.
let dbp: Promise<IDBDatabase> | null = null;
function open() {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('cabina', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('projects', { keyPath: 'id' });
      r.result.createObjectStore('files', { keyPath: 'id' });
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  }));
}
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, mode);
    const q = f(tx.objectStore(store));
    tx.oncomplete = () => res(q.result);
    tx.onerror = tx.onabort = () => rej(tx.error ?? q.error);
  });
}
export interface AudioFile { id: string; name: string; size: number; addedAt: number; blob: Blob }
export const db = {
  projects: () => run<unknown[]>('projects', 'readonly', (s) => s.getAll()),
  putProject: (p: object) => run('projects', 'readwrite', (s) => s.put(p)),
  delProject: (id: string) => run('projects', 'readwrite', (s) => s.delete(id)),
  files: () => run<AudioFile[]>('files', 'readonly', (s) => s.getAll()),
  putFile: (f: AudioFile) => run('files', 'readwrite', (s) => s.put(f)),
  delFile: (id: string) => run('files', 'readwrite', (s) => s.delete(id)),
  get: <T,>(k: string) => run<T | undefined>('kv', 'readonly', (s) => s.get(k)),
  set: (k: string, v: unknown) => run('kv', 'readwrite', (s) => s.put(v, k)),
};
