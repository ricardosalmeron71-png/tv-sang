import { signal, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { decks } from '../audio/decks';
import { engine, playMode } from '../audio/engine';
import { renderSong } from '../audio/render';
import { encodeWav } from '../audio/wav';
import { signIn, signOut, signUp, user } from '../cloud/supabase';
import { syncState } from '../cloud/sync';
import { db, type AudioFile } from '../db';
import { GENRES } from '../music/generator';
import { sectionSteps, type Project } from '../music/model';
import { stepSeconds } from '../audio/timeline';
import { go, library, openProject, project, removeProject, say, syncAll, adopt } from '../store';
import { Icon, Seg, Sheet, clock, shareFile } from '../ui';
import { addFiles, files, loadDeck, loadFiles, loadSong, mode } from './Mezclar';

export const installEvent = signal<(Event & { prompt: () => Promise<void> }) | null>(null);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent.value = e as typeof installEvent.value; });
addEventListener('appinstalled', () => (installEvent.value = null));
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const auth = signal(false), menu = signal<Project | null>(null), audioMenu = signal<AudioFile | null>(null), busy = signal('');

function AuthSheet() {
  const f = useSignal<{ up: boolean; email: string; pass: string; err: string; wait: boolean }>({ up: false, email: '', pass: '', err: '', wait: false });
  const set = (p: Partial<typeof f.value>) => (f.value = { ...f.value, ...p });
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!f.value.email.includes('@') || f.value.pass.length < 6) return set({ err: 'Escribe un correo válido y una contraseña de al menos 6 caracteres.' });
    set({ wait: true, err: '' });
    try {
      if (f.value.up) { if (!(await signUp(f.value.email, f.value.pass))) say('Te enviamos un correo para confirmar tu cuenta.'); }
      else await signIn(f.value.email, f.value.pass);
      auth.value = false;
    } catch (x) { set({ err: (x as Error).message }); } finally { set({ wait: false }); }
  };
  return (
    <Sheet title="Guardar en la nube" onClose={() => (auth.value = false)}>
      <p class="soft">Usa el mismo correo y contraseña de tu app de Gastos. Los datos de música se guardan aparte.</p>
      <Seg label="Tipo de acceso" value={f.value.up ? 'up' : 'in'} options={[['in', 'Entrar'], ['up', 'Crear cuenta']]} onChange={(v) => set({ up: v === 'up', err: '' })} />
      <form onSubmit={submit}>
        <label class="field">Correo<input type="email" autocomplete="email" value={f.value.email} onInput={(e) => set({ email: e.currentTarget.value })} /></label>
        <label class="field">Contraseña<input type="password" autocomplete={f.value.up ? 'new-password' : 'current-password'} value={f.value.pass} onInput={(e) => set({ pass: e.currentTarget.value })} /></label>
        {f.value.err && <p class="err" role="alert">{f.value.err}</p>}
        <button class="btn main wide" disabled={f.value.wait}>{f.value.wait ? 'Un momento…' : f.value.up ? 'Crear cuenta' : 'Entrar'}</button>
      </form>
    </Sheet>
  );
}

const seconds = (p: Project) => p.song.length * sectionSteps(p) * stepSeconds(p.bpm);
async function exportWav(p: Project) {
  busy.value = `Creando el audio de "${p.name}"…`;
  try {
    const b = await renderSong(p);
    const wav = encodeWav([b.getChannelData(0), b.getChannelData(1)], b.sampleRate);
    busy.value = '';
    await shareFile(wav, `${p.name}.wav`);
  } catch { say('No se pudo crear el audio. Cierra otras apps y vuelve a intentar.'); } finally { busy.value = ''; }
}

export function Canciones() {
  useEffect(() => { void loadFiles(); }, []);
  const m = menu.value, a = audioMenu.value;
  const u = user.value;
  return (
    <div class="view canciones">
      <header class="top"><h1>Canciones</h1></header>
      <section class="account">
        {u ? <><div><strong>{u.email}</strong><span>{{ off: 'Sin sincronizar', busy: 'Sincronizando…', ok: 'Todo guardado en la nube', error: 'No se pudo sincronizar' }[syncState.value]}</span></div><button class="btn small" onClick={() => syncAll()}>Sincronizar</button><button class="btn small" onClick={() => void signOut()}>Salir</button></>
          : <><div><strong>Sólo en este teléfono</strong><span>Entra para tener tus canciones en todos lados</span></div><button class="btn small main" onClick={() => (auth.value = true)}>Entrar</button></>}
      </section>
      {library.value.length === 0 ? <p class="empty">Tus canciones se guardan solas en cuanto cambias algo. <button class="link" onClick={() => go('crear')}>Crear la primera</button></p>
        : <div class="songs">{library.value.map((p) => <div key={p.id} class={p.id === project.value.id ? 'cur' : ''}>
          <button class="song" onClick={() => { void openProject(p).then(() => go('crear')); }}><strong>{p.name}</strong><span>{[GENRES.find((g) => g.id === p.genre)?.name, `${p.bpm} BPM`, clock(seconds(p))].filter(Boolean).join(', ')}</span></button>
          <button class="icon" aria-label={`Escuchar ${p.name}`} onClick={() => { void openProject(p).then(() => { playMode.value = 'song'; engine.play(); go('escenario'); }); engine.ensure(); }}><Icon n="play" /></button>
          <button class="icon" aria-label={`Opciones de ${p.name}`} onClick={() => (menu.value = p)}><Icon n="down" /></button></div>)}</div>}

      <h2>Tus audios</h2>
      {files.value.length === 0 && <p class="soft">Sube música de tu teléfono para mezclarla en las tornamesas. Se queda en este dispositivo, no se manda a ningún lado.</p>}
      <div class="songs">{files.value.map((f) => <div key={f.id}><button class="song" onClick={() => (audioMenu.value = f)}><strong>{f.name}</strong><span>{(f.size / 1048576).toFixed(1)} MB</span></button><button class="icon" aria-label={`Opciones de ${f.name}`} onClick={() => (audioMenu.value = f)}><Icon n="down" /></button></div>)}</div>
      <label class="btn file"><Icon n="plus" s={18} />Subir audio<input type="file" multiple accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" onChange={(e) => { const l = e.currentTarget.files; if (l?.length) void addFiles(l); }} /></label>

      {!installed() && (installEvent.value || isIOS) && <section class="install"><h2>Instala la Cabina</h2>{installEvent.value
        ? <><p>Queda como una app más y abre sin internet.</p><button class="btn ink" onClick={() => void installEvent.value?.prompt()}>Instalar</button></>
        : <p>En Safari toca Compartir y luego "Agregar a pantalla de inicio".</p>}</section>}

      {auth.value && <AuthSheet />}
      {m && <Sheet title={m.name} onClose={() => (menu.value = null)}><div class="list">
        <button onClick={() => { menu.value = null; void exportWav(m); }}><strong>Descargar o compartir</strong><span>Audio WAV</span></button>
        <button onClick={() => { menu.value = null; const now = Date.now(); void adopt({ ...structuredClone(m), id: crypto.randomUUID(), name: `${m.name} (copia)`.slice(0, 120), createdAt: now, updatedAt: now }); say('Copia creada'); }}><strong>Hacer una copia</strong></button>
        <button onClick={() => { menu.value = null; mode.value = 'discos'; go('mezclar'); void loadSong(decks[0], m); }}><strong>Poner en la tornamesa A</strong></button>
        <button class="danger" onClick={() => { menu.value = null; void removeProject(m); }}><strong>Borrar</strong></button></div></Sheet>}
      {a && <Sheet title={a.name} onClose={() => (audioMenu.value = null)}><div class="list">
        {decks.map((d, k) => <button key={k} onClick={() => { audioMenu.value = null; mode.value = 'discos'; go('mezclar'); void loadDeck(d, a.name, async () => engine.ensure().decodeAudioData(await a.blob.arrayBuffer())); }}><strong>Poner en la tornamesa {'AB'[k]}</strong></button>)}
        <button onClick={() => { audioMenu.value = null; void shareFile(a.blob, `${a.name}.${a.blob.type.includes('mp4') ? 'm4a' : a.blob.type.includes('webm') ? 'webm' : a.blob.type.includes('wav') ? 'wav' : 'mp3'}`); }}><strong>Descargar o compartir</strong></button>
        <button class="danger" onClick={() => { audioMenu.value = null; void db.delFile(a.id).then(loadFiles); say(`Borraste "${a.name}"`, { label: 'Deshacer', run: () => void db.putFile(a).then(loadFiles) }); }}><strong>Borrar</strong></button></div></Sheet>}
      {busy.value && <div class="busy" role="status"><span />{busy.value}</div>}
    </div>
  );
}
