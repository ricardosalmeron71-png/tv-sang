import { accessToken } from './auth';

export class SpotifyError extends Error { constructor(msg: string, public status: number, public reason = '') { super(msg); } }

const wait: { until: number } = { until: 0 };
export async function api<T = any>(path: string, opt: { method?: string; body?: unknown; retry?: boolean } = {}): Promise<T> {
  if (Date.now() < wait.until) throw new SpotifyError(`Spotify pidió una pausa. Intenta en ${Math.ceil((wait.until - Date.now()) / 1000)} s.`, 429);
  const token = await accessToken(opt.retry);
  let r: Response;
  try {
    r = await fetch(`https://api.spotify.com/v1${path}`, {
      method: opt.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opt.body ? JSON.stringify(opt.body) : undefined,
    });
  } catch { throw new SpotifyError('No hay conexión con Spotify.', 0); }
  if (r.status === 401 && !opt.retry) return api(path, { ...opt, retry: true });
  const text = await r.text();
  let j: any = null;
  try { j = text ? JSON.parse(text) : null; } catch { /* algunas órdenes responden texto suelto */ }
  if (r.ok) return j as T;
  if (r.status === 429) {
    const s = Number(r.headers.get('Retry-After')) || 5;
    wait.until = Date.now() + s * 1000;
    throw new SpotifyError(s > 120 ? 'Llegaste al límite de Spotify por ahora. Intenta más tarde.' : `Spotify pidió una pausa. Intenta en ${s} s.`, 429, j?.error?.reason);
  }
  const reason = j?.error?.reason ?? '';
  const msg = reason === 'PREMIUM_REQUIRED' ? 'Para reproducir aquí, Spotify pide una cuenta Premium.'
    : reason === 'NO_ACTIVE_DEVICE' ? 'No hay dónde reproducir. Elige un dispositivo.'
    : r.status === 403 ? 'Spotify no dio permiso. Revisa que tu correo esté en "User Management" de tu app de Spotify y que la cuenta sea Premium.'
    : j?.error?.message ?? `Spotify respondió con un error (${r.status}).`;
  throw new SpotifyError(msg, r.status, reason);
}

export interface Track { uri: string; name: string; artists: string; album: string; art: string; url: string; ms: number }
export interface Playlist { id: string; uri: string; name: string; art: string; owner: string; mine: boolean }

const smallest = (im: { url: string; width?: number }[] | null | undefined, min = 120) => {
  const a = [...(im ?? [])].sort((x, y) => (x.width ?? 0) - (y.width ?? 0));
  return (a.find((x) => (x.width ?? 0) >= min) ?? a.at(-1))?.url ?? '';
};
export function toTrack(t: any): Track | null {
  if (!t?.uri || t.is_local) return null;
  return {
    uri: t.uri, name: t.name, ms: t.duration_ms ?? 0, url: t.external_urls?.spotify ?? '',
    artists: (t.artists ?? []).map((a: any) => a.name).join(', ') || t.show?.name || '',
    album: t.album?.name ?? '', art: smallest(t.album?.images ?? t.images),
  };
}
const list = (items: any[] | undefined, get: (x: any) => any) => (items ?? []).map((x) => toTrack(get(x))).filter((t): t is Track => !!t);

export const search = async (q: string) => list((await api(`/search?${new URLSearchParams({ q, type: 'track', limit: '10' })}`)).tracks?.items, (x) => x);
export const saved = async (offset = 0) => list((await api(`/me/tracks?limit=50&offset=${offset}`)).items, (x) => x.track ?? x.item);
export const recent = async () => {
  const seen = new Set<string>();
  return list((await api('/me/player/recently-played?limit=50')).items, (x) => x.track).filter((t) => !seen.has(t.uri) && seen.add(t.uri));
};
export async function playlists(me: string): Promise<Playlist[]> {
  const r = await api('/me/playlists?limit=50');
  return (r.items ?? []).filter(Boolean).map((p: any) => ({ id: p.id, uri: p.uri, name: p.name, art: smallest(p.images), owner: p.owner?.display_name ?? '', mine: p.owner?.id === me || !!p.collaborative }));
}
/** Spotify sólo entrega el contenido de las listas propias; las demás se reproducen completas. */
export const playlistTracks = async (id: string) => list((await api(`/playlists/${id}/items?limit=50`)).items, (x) => x.item ?? x.track);
