import { signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { rpc, user } from '../cloud/supabase';
import { api, playlistTracks, playlists, recent, saved, search, type Playlist, type Track } from '../spotify/api';
import { authError, clientId, connected, login, logout, redirectUri, setClientId, validClientId } from '../spotify/auth';
import * as player from '../spotify/player';
import { say, silenceStudio } from '../store';
import { Icon, Seg, Sheet, clock, useFrame } from '../ui';

const SPOTIFY = 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z';
const Mark = ({ s = 20 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="Spotify"><path d={SPOTIFY} /></svg>;

const fail = (e: unknown) => say((e as Error).message);
const act = (f: () => Promise<unknown>) => { silenceStudio(); f().catch(fail); };

type Src = 'recientes' | 'guardadas' | 'listas' | 'buscar';
const src = signal<Src>('recientes');
const lists = signal<Playlist[] | null>(null);
const list = signal<Playlist | null>(null);
const tracks = signal<Track[] | null>(null);
const error = signal('');
const query = signal('');
const me = signal<{ id: string; name: string } | null>(null);
let ticket = 0;

async function show(s: Src, p: Playlist | null = null) {
  src.value = s;
  list.value = p;
  tracks.value = null;
  error.value = '';
  const mine = ++ticket;
  try {
    if (s === 'listas' && !p) {
      me.value ??= await api('/me').then((m) => ({ id: m.id, name: m.display_name ?? m.id }));
      const r = lists.value ?? (await playlists(me.value!.id));
      if (mine === ticket) lists.value = r;
      return;
    }
    const q = query.value.trim();
    if (s === 'buscar' && !q) { tracks.value = []; return; }
    const r = await (p ? (p.mine ? playlistTracks(p.id) : Promise.resolve([])) : s === 'recientes' ? recent() : s === 'guardadas' ? saved() : search(q));
    if (mine === ticket) tracks.value = r;
  } catch (e) { if (mine === ticket) error.value = (e as Error).message; }
}

function Setup() {
  const v = useSignal(clientId.value);
  const uri = redirectUri(), ok = validClientId(v.value.trim());
  const save = () => {
    const id = v.value.trim();
    setClientId(id);
    if (user.value) void rpc('musica_settings_save', { p_spotify_client_id: id }).catch(() => {});
    void login();
  };
  return (
    <div class="view setup">
      <header class="top"><h1>Conecta tu Spotify</h1></header>
      <p>Spotify pide que cada quien registre su propia app. Se hace una sola vez, toma unos minutos y necesitas cuenta Premium.</p>
      <ol class="steps">
        <li>Entra a <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">developer.spotify.com/dashboard</a> con tu cuenta de Spotify y toca <b>Create app</b>.</li>
        <li>Ponle el nombre que quieras. En <b>Redirect URIs</b> pega esta dirección, exactamente así:
          <button class="copy" onClick={() => navigator.clipboard.writeText(uri).then(() => say('Dirección copiada'), () => say('Mantén presionada la dirección para copiarla'))}><code>{uri}</code><Icon n="copy" s={18} /></button></li>
        <li>Marca <b>Web API</b> y <b>Web Playback SDK</b>, acepta y guarda.</li>
        <li>En <b>User Management</b> agrega el correo de tu cuenta de Spotify.</li>
        <li>Copia el <b>Client ID</b> y pégalo aquí:
          <input class="mono" value={v.value} placeholder="32 letras y números" autocapitalize="off" autocomplete="off" spellcheck={false} aria-label="Client ID" onInput={(e) => (v.value = e.currentTarget.value)} />
          {v.value.trim() && !ok && <small class="err">El Client ID tiene 32 caracteres, sólo números y letras de la "a" a la "f". Llevas {v.value.trim().length}.</small>}</li>
      </ol>
      <button class="btn main wide" disabled={!ok} onClick={save}><Mark />Conectar con Spotify</button>
      <p class="soft">El Client ID no es una contraseña. Tu contraseña la escribes sólo en la página de Spotify. El "Client secret" no hace falta: no lo pegues aquí.</p>
    </div>
  );
}

const devs = signal<player.Device[] | null>(null);
function Devices() {
  return (
    <Sheet title="Dónde escuchar" onClose={() => (devs.value = null)}>
      {devs.value!.length === 0 && <p>No hay dispositivos. Abre Spotify en tu teléfono, compu o bocina y vuelve a intentar.</p>}
      <div class="list">{devs.value!.map((d) => <button key={d.id} aria-pressed={d.active} onClick={() => { devs.value = null; act(() => player.transfer(d.id)); }}><strong>{d.name}</strong><span>{d.active ? 'Sonando aquí' : d.type}</span></button>)}</div>
    </Sheet>
  );
}

function NowBar() {
  const n = player.now.value, bar = useRef<HTMLInputElement>(null), el = useRef<HTMLSpanElement>(null), drag = useRef(false);
  useFrame(() => {
    if (!n?.track || drag.current) return;
    const ms = player.position(n);
    if (bar.current) { bar.current.value = String(ms); bar.current.style.setProperty('--p', `${(ms / n.track.ms) * 100}%`); }
    if (el.current) el.current.textContent = clock(ms / 1000);
  });
  if (!n?.track) return null;
  const t = n.track;
  return (
    <section class="now" aria-label="Sonando en Spotify">
      <div class="now-top">
        {t.art && <img src={t.art} alt="" width={64} height={64} />}
        <div><strong>{t.name}</strong><span>{t.artists}</span></div>
        {t.url && <a class="icon" href={t.url} target="_blank" rel="noopener" aria-label="Abrir en Spotify"><Mark s={24} /></a>}
      </div>
      <div class="now-seek"><span ref={el} /><input ref={bar} type="range" min={0} max={t.ms} step={1000} aria-label="Avance" onPointerDown={() => (drag.current = true)} onInput={(e) => { drag.current = true; e.currentTarget.style.setProperty('--p', `${(+e.currentTarget.value / t.ms) * 100}%`); }} onChange={(e) => { const v = +e.currentTarget.value; drag.current = false; act(() => player.seek(v)); }} /><span>{clock(t.ms / 1000)}</span></div>
      <div class="now-btns">
        <button class="icon" aria-label="Orden aleatorio" aria-pressed={n.shuffle} onClick={() => act(() => player.shuffle(!n.shuffle))}><Icon n="shuffle" /></button>
        <button class="icon" aria-label="Anterior" onClick={() => act(() => player.skip('previous'))}><Icon n="prev" s={26} /></button>
        <button class="play" aria-label={n.playing ? 'Pausar' : 'Reproducir'} onClick={() => act(player.toggle)}><Icon n={n.playing ? 'pause' : 'play'} s={28} /></button>
        <button class="icon" aria-label="Siguiente" onClick={() => act(() => player.skip('next'))}><Icon n="next" s={26} /></button>
        <button class="icon" aria-label="Elegir dispositivo" onClick={() => player.devices().then((d) => (devs.value = d), fail)}><Icon n="cast" /></button>
      </div>
    </section>
  );
}

function Tracks() {
  const l = tracks.value, ctx = list.value;
  if (error.value) return <div class="empty"><p>{error.value}</p><button class="btn" onClick={() => show(src.value, list.value)}>Reintentar</button></div>;
  if (!l) return <div class="skeleton" aria-label="Cargando">{Array.from({ length: 6 }, (_, k) => <i key={k} />)}</div>;
  if (!l.length) return <p class="empty">{ctx && !ctx.mine ? 'Spotify sólo muestra las canciones de tus propias listas, pero puedes reproducir ésta completa.' : src.value === 'buscar' ? (query.value.trim() ? 'No encontré nada con ese nombre.' : 'Escribe una canción o un artista.') : 'Aquí todavía no hay canciones.'}</p>;
  return (
    <div class="tracks">{l.map((t) => (
      <button key={t.uri} class={player.now.value?.track?.uri === t.uri ? 'on-air' : ''} onClick={() => act(() => player.play(ctx ? { context: ctx.uri, start: t.uri } : { uris: l.map((x) => x.uri), start: t.uri }))}>
        {t.art ? <img src={t.art} alt="" loading="lazy" width={48} height={48} /> : <i />}<div><strong>{t.name}</strong><span>{t.artists}</span></div><time>{clock(t.ms / 1000)}</time>
      </button>))}
    </div>
  );
}

export function Escuchar() {
  useEffect(() => {
    if (!connected.value) return;
    void player.startSdk();
    void player.refresh().catch(() => {});
    if (!tracks.value && !lists.value) void show(src.value);
    // Lo que suena en otro aparato no avisa: se pregunta de vez en cuando, sólo con la pestaña a la vista
    const id = setInterval(() => { if (!document.hidden && !player.now.value?.here) void player.refresh().catch(() => {}); }, 8000);
    return () => clearInterval(id);
  }, [connected.value]);
  const typing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const editing = useSignal(false);
  if (!connected.value) {
    if (!clientId.value || editing.value) return <Setup />;
    return (
      <div class="view setup">
        <header class="top"><h1>Escuchar</h1></header>
        {authError.value && <p class="err">{authError.value}</p>}
        <p>Entra con tu cuenta para ver tus listas, buscar música y reproducirla aquí.</p>
        <button class="btn main wide" onClick={() => void login()}><Mark />Conectar con Spotify</button>
        <button class="btn wide" onClick={() => (editing.value = true)}>Cambiar Client ID</button>
      </div>
    );
  }
  return (
    <div class="view escuchar">
      <header class="top"><h1>Escuchar</h1><button class="btn small" onClick={() => { player.stopSdk(); logout(); tracks.value = lists.value = list.value = me.value = null; }}>Desconectar</button></header>
      <NowBar />
      {player.sdk.value === 'loading' && <p class="soft">Preparando el reproductor…</p>}
      {player.sdkMessage.value && <p class="note">{player.sdkMessage.value}</p>}
      <label class="searchbox"><Icon n="search" /><input type="search" placeholder="Canción o artista" aria-label="Buscar en Spotify" value={query.value} onInput={(e) => { query.value = e.currentTarget.value; clearTimeout(typing.current); typing.current = setTimeout(() => void show('buscar'), 450); }} /></label>
      <Seg label="Qué ver" value={src.value} options={[['recientes', 'Recientes'], ['guardadas', 'Guardadas'], ['listas', 'Listas']]} onChange={(v) => void show(v)} />
      {src.value === 'listas' && !list.value ? (
        error.value ? <Tracks /> : lists.value ? <div class="cards">{lists.value.map((p) => <button key={p.id} onClick={() => void show('listas', p)}>{p.art ? <img src={p.art} alt="" loading="lazy" /> : <i />}<strong>{p.name}</strong><span>{p.owner}</span></button>)}</div> : <div class="skeleton">{Array.from({ length: 6 }, (_, k) => <i key={k} />)}</div>
      ) : (
        <>
          {list.value && <div class="row"><button class="btn small" onClick={() => void show('listas')}>Todas las listas</button><button class="btn small main" onClick={() => act(() => player.play({ context: list.value!.uri }))}><Icon n="play" s={16} />{list.value.name}</button></div>}
          <Tracks />
        </>
      )}
      <p class="soft credit"><Mark s={16} />Música y portadas de Spotify</p>
      {devs.value && <Devices />}
    </div>
  );
}
