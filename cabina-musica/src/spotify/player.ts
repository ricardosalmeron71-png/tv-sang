import { signal } from '@preact/signals';
import { accessToken } from './auth';
import { api, toTrack, type Track } from './api';

export interface Now { track: Track | null; playing: boolean; ms: number; at: number; here: boolean; shuffle: boolean }
export const now = signal<Now | null>(null);
export const sdk = signal<'off' | 'loading' | 'ready' | 'failed'>('off');
export const sdkMessage = signal('');
let device = '', player: any = null, starting: Promise<void> | null = null;

/** Convierte este cel en un reproductor de Spotify (Web Playback SDK, requiere Premium). */
export function startSdk(): Promise<void> {
  if (sdk.value === 'ready') return Promise.resolve();
  return (starting ??= new Promise<void>((res) => {
    sdk.value = 'loading';
    const fail = (m: string) => { sdk.value = 'failed'; sdkMessage.value = m; starting = null; res(); };
    const timer = setTimeout(() => fail('El reproductor de Spotify tardó demasiado. Puedes controlar otro dispositivo.'), 15000);
    const w = window as any;
    const boot = () => {
      player = new w.Spotify.Player({ name: 'Cabina', volume: 0.8, getOAuthToken: (cb: (t: string) => void) => accessToken().then(cb, () => {}) });
      player.addListener('ready', (e: any) => { clearTimeout(timer); device = e.device_id; sdk.value = 'ready'; sdkMessage.value = ''; res(); });
      player.addListener('not_ready', () => { sdk.value = 'off'; starting = null; });
      player.addListener('initialization_error', () => { clearTimeout(timer); fail('Este navegador no puede reproducir Spotify aquí. Puedes controlar otro dispositivo.'); });
      player.addListener('authentication_error', () => { clearTimeout(timer); fail('Spotify no reconoció la sesión. Desconecta y vuelve a conectar.'); });
      player.addListener('account_error', () => { clearTimeout(timer); fail('Para reproducir aquí, Spotify pide una cuenta Premium.'); });
      player.addListener('autoplay_failed', () => { sdkMessage.value = 'Toca reproducir una vez más para que el navegador deje sonar la música.'; });
      player.addListener('player_state_changed', (s: any) => {
        if (!s) { void refresh(); return; }
        sdkMessage.value = '';
        const t = s.track_window?.current_track;
        const id = t?.linked_from?.id ?? t?.id;
        now.value = { track: t ? { ...toTrack(t)!, url: id ? `https://open.spotify.com/track/${id}` : '' } : null, playing: !s.paused, ms: s.position, at: Date.now(), here: true, shuffle: !!s.shuffle };
      });
      player.connect();
    };
    if (w.Spotify) return boot();
    w.onSpotifyWebPlaybackSDKReady = boot;
    const el = document.createElement('script');
    el.src = 'https://sdk.scdn.co/spotify-player.js';
    el.onerror = () => { clearTimeout(timer); el.remove(); fail('No se pudo cargar el reproductor de Spotify. Revisa tu conexión.'); };
    document.head.append(el);
  }));
}

/** iOS exige que el sonido nazca de un toque; hay que llamarlo dentro del evento. */
export const activate = () => { try { player?.activateElement?.(); } catch { /* navegadores que no lo necesitan */ } };

export async function refresh() {
  const s = await api('/me/player');
  // Tras un rato en pausa Spotify contesta "nada activo", pero este cel sigue teniendo la canción lista
  if (!s && now.value?.here && sdk.value === 'ready') return;
  now.value = s ? { track: toTrack(s.item), playing: s.is_playing, ms: s.progress_ms ?? 0, at: Date.now(), here: s.device?.id === device, shuffle: !!s.shuffle_state } : null;
}

/** Dónde mandar la orden: este cel si está listo y, si no, el dispositivo que ya esté sonando. */
const target = () => (sdk.value === 'ready' && (now.value?.here || !now.value?.playing) ? `?device_id=${device}` : '');
const later = () => setTimeout(() => { if (!now.value?.here) void refresh().catch(() => {}); }, 700);

export async function play(what: { context?: string; uris?: string[]; start?: string }) {
  activate();
  const body = what.context ? { context_uri: what.context, ...(what.start ? { offset: { uri: what.start } } : {}) } : { uris: what.uris, ...(what.start ? { offset: { uri: what.start } } : {}) };
  await api(`/me/player/play${target()}`, { method: 'PUT', body });
  later();
}
export async function toggle() {
  activate();
  const n = now.value;
  if (n?.here && player) { await player.togglePlay(); return; }
  await api(n?.playing ? '/me/player/pause' : `/me/player/play${target()}`, { method: 'PUT' });
  if (n) now.value = { ...n, playing: !n.playing, ms: position(n), at: Date.now() };
  later();
}
export async function skip(dir: 'next' | 'previous') { activate(); await api(`/me/player/${dir}`, { method: 'POST' }); later(); }
export async function seek(ms: number) {
  const n = now.value;
  if (n) now.value = { ...n, ms, at: Date.now() };
  if (n?.here && player) await player.seek(ms);
  else await api(`/me/player/seek?position_ms=${Math.round(ms)}`, { method: 'PUT' });
}
export async function shuffle(on: boolean) {
  await api(`/me/player/shuffle?state=${on}`, { method: 'PUT' });
  if (now.value) now.value = { ...now.value, shuffle: on };
}
export interface Device { id: string; name: string; type: string; active: boolean; here: boolean }
export async function devices(): Promise<Device[]> {
  return ((await api('/me/player/devices')).devices ?? []).filter((d: any) => d.id && !d.is_restricted).map((d: any) => ({ id: d.id, name: d.id === device ? 'Este dispositivo' : d.name, type: d.type, active: d.is_active, here: d.id === device }));
}
export async function transfer(id: string) { activate(); await api('/me/player', { method: 'PUT', body: { device_ids: [id], play: true } }); setTimeout(() => void refresh().catch(() => {}), 700); }

export const position = (n: Now) => Math.min(n.track?.ms || Infinity, n.ms + (n.playing ? Date.now() - n.at : 0));

/** Pausa Spotify antes de que suene la cabina: sus reglas no permiten encimarlo con otro audio. */
export function pauseForStudio() {
  const n = now.value;
  if (!n?.playing) return;
  now.value = { ...n, playing: false, ms: position(n), at: Date.now() };
  if (n.here && player) void player.pause();
  else void api('/me/player/pause', { method: 'PUT' }).catch(() => {});
}
export function stopSdk() { player?.disconnect(); player = null; device = ''; starting = null; sdk.value = 'off'; now.value = null; }
