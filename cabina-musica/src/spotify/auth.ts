import { signal } from '@preact/signals';

// Entrada con PKCE: no hay contraseña ni secreto en la app; Spotify pregunta en su propia página.
const K = { client: 'cabina:spotify-client', token: 'cabina:spotify-token', pending: 'cabina:spotify-pending' };
const SCOPES = 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state user-read-currently-playing user-read-recently-played user-library-read user-library-modify playlist-read-private playlist-read-collaborative';
interface Token { access: string; refresh: string; exp: number; client: string }

const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)));

export const clientId = signal<string>(read<string>(K.client) ?? import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? '');
export const connected = signal<boolean>(!!read(K.token));
export const authError = signal('');
export const redirectUri = () => location.origin + import.meta.env.BASE_URL;

export const validClientId = (s: string) => /^[0-9a-f]{32}$/.test(s);
export function setClientId(id: string) { clientId.value = id; write(K.client, id || null); }

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function login() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const state = b64(crypto.getRandomValues(new Uint8Array(12)));
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  // En localStorage y no en sessionStorage: en iPhone el regreso puede llegar en otra ventana
  write(K.pending, { verifier, state, client: clientId.value });
  location.assign('https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: clientId.value, response_type: 'code', redirect_uri: redirectUri(), scope: SCOPES,
    code_challenge_method: 'S256', code_challenge: challenge, state,
  }));
}

async function exchange(body: Record<string, string>, client: string, oldRefresh = ''): Promise<Token> {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...body, client_id: client }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error_description ?? 'Spotify no aceptó la conexión'), { code: j.error });
  const t = { access: j.access_token, refresh: j.refresh_token ?? oldRefresh, exp: Date.now() + (j.expires_in - 60) * 1000, client };
  write(K.token, t);
  connected.value = true;
  return t;
}

/** Termina la entrada si venimos de regreso de Spotify. Devuelve true si la dirección traía una respuesta suya. */
export async function handleReturn(): Promise<boolean> {
  const q = new URLSearchParams(location.search);
  const pending = read<{ verifier: string; state: string; client: string }>(K.pending);
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return false;
  history.replaceState(null, '', import.meta.env.BASE_URL + '#escuchar');
  if (!pending || pending.state !== q.get('state')) { authError.value = 'La conexión con Spotify caducó. Inténtalo otra vez.'; return true; }
  write(K.pending, null);
  if (q.has('error')) { authError.value = q.get('error') === 'access_denied' ? 'Cancelaste la conexión con Spotify.' : `Spotify respondió: ${q.get('error')}`; return true; }
  try {
    await exchange({ grant_type: 'authorization_code', code: q.get('code')!, redirect_uri: redirectUri(), code_verifier: pending.verifier }, pending.client);
    authError.value = '';
  } catch (e) { authError.value = (e as Error).message; }
  return true;
}

let refreshing: Promise<Token> | null = null;
export async function accessToken(force = false): Promise<string> {
  const t = read<Token>(K.token);
  if (!t) throw new Error('Conecta tu cuenta de Spotify.');
  if (!force && t.exp > Date.now()) return t.access;
  refreshing ??= exchange({ grant_type: 'refresh_token', refresh_token: t.refresh }, t.client, t.refresh)
    .catch((e) => {
      // Sólo se olvida la cuenta si Spotify revocó el permiso; sin internet se conserva
      if (e.code === 'invalid_grant') { logout(); throw new Error('Spotify pidió entrar de nuevo.'); }
      throw e;
    })
    .finally(() => { refreshing = null; });
  return (await refreshing).access;
}
export function logout() { write(K.token, null); connected.value = false; }
