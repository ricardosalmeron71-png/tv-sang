import '@fontsource/bungee/latin.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './styles.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { engine, playMode, playing } from './audio/engine';
import { hadSession, rpc, supa, user } from './cloud/supabase';
import { clientId, handleReturn, setClientId } from './spotify/auth';
import { TABS, boot, go, project, syncAll, tab, toast } from './store';
import { Icon, Seg, useFrame } from './ui';
import { Canciones } from './views/Canciones';
import { Crear } from './views/Crear';
import { Escenario } from './views/Escenario';
import { Escuchar } from './views/Escuchar';
import { Mezclar } from './views/Mezclar';

const NAMES = { crear: 'Crear', escenario: 'Escenario', mezclar: 'Mezclar', escuchar: 'Escuchar', canciones: 'Canciones' };
const VIEWS = { crear: Crear, escenario: Escenario, mezclar: Mezclar, escuchar: Escuchar, canciones: Canciones };

function Transport() {
  const lights = useRef<HTMLDivElement>(null);
  const beats = project.value.spb / 4;
  useFrame(() => {
    const c = playing.value ? engine.tick() : null, el = lights.current;
    if (!el) return;
    const bar = c ? Math.floor(c.step / project.value.spb) : -1, beat = c ? Math.floor((c.step % project.value.spb) / 4) : -1;
    [...el.children].forEach((x, i) => x.classList.toggle('on', c !== null && Math.floor(i / beats) === bar && i % beats <= beat));
  });
  return (
    <div class="transport">
      <button class="play" aria-label={playing.value ? 'Detener' : 'Reproducir'} onClick={() => engine.toggle()}><Icon n={playing.value ? 'stop' : 'play'} s={26} /></button>
      <div class="lights" ref={lights} aria-hidden="true" style={{ gridTemplateColumns: `repeat(${beats * 4}, 1fr)` }}>{Array.from({ length: beats * 4 }, (_, i) => <i key={i} class={i % beats ? '' : 'bar'} />)}</div>
      <Seg label="Qué reproducir" value={playMode.value} options={[['section', 'Sección'], ['song', 'Canción']]} onChange={(v) => { playMode.value = v; if (playing.value) engine.play(); }} />
    </div>
  );
}

function App() {
  const t = tab.value, View = VIEWS[t], main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [t]);
  const m = toast.value;
  return (
    <>
      <main ref={main} class={t}><View /></main>
      <div class="dock">
        {m && <div class="toast" role="status" key={m.id}><span>{m.text}</span>{m.action && <button onClick={() => { m.action!.run(); toast.value = null; }}>{m.action.label}</button>}</div>}
        {t !== 'escuchar' && <Transport />}
        <nav aria-label="Principal">{TABS.map((x) => <button key={x} aria-current={x === t ? 'page' : undefined} onClick={() => go(x)}><Icon n={x} s={24} />{NAMES[x]}</button>)}</nav>
      </div>
    </>
  );
}

addEventListener('keydown', (e) => {
  const el = e.target as HTMLElement;
  if (e.code === 'Space' && !el.closest('input,textarea,select,button,dialog,summary')) { e.preventDefault(); engine.toggle(); }
});

// Al entrar con la cuenta: trae las canciones y el Client ID de Spotify guardado
effect(() => {
  if (!user.value) return;
  void syncAll();
  void rpc<{ spotify_client_id: string | null } | null>('musica_settings_get').then((s) => {
    if (s?.spotify_client_id && !clientId.value) setClientId(s.spotify_client_id);
    else if (clientId.value && s?.spotify_client_id !== clientId.value) void rpc('musica_settings_save', { p_spotify_client_id: clientId.value }).catch(() => {});
  }).catch(() => {});
});
addEventListener('online', () => void syncAll());

void (async () => {
  const back = await handleReturn();
  await boot();
  if (back) tab.value = 'escuchar';
  render(<App />, document.getElementById('app')!);
  if (hadSession()) void supa().then((c) => c.auth.getSession());
  if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
})();
if (import.meta.env.DEV) Object.assign(window, { cabina: { engine, project } });
