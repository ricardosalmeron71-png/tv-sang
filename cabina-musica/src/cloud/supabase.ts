import type { SupabaseClient, User } from '@supabase/supabase-js';
import { signal } from '@preact/signals';

// Llave pública (va dentro de cualquier app web). Los datos los protege la seguridad por fila de la base.
const URL_ = import.meta.env.VITE_SUPABASE_URL ?? 'https://bwdkfahrgvqfqxryjfll.supabase.co';
const KEY = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_p68umFTv9fGsdIrymJRO2Q_l-wYd1_p';

export const user = signal<User | null>(null);
let client: Promise<SupabaseClient> | null = null;

export function supa() {
  return (client ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const c = createClient(URL_, KEY, {
      // Sesión con nombre propio: en github.io todas tus apps comparten almacenamiento y ésta no debe tocar la de Gastos
      auth: { storageKey: 'cabina-auth', detectSessionInUrl: false },
    });
    c.auth.onAuthStateChange((_e, s) => { if (user.value?.id !== s?.user?.id) user.value = s?.user ?? null; });
    return c;
  }));
}
export const hadSession = () => { try { return !!localStorage.getItem('cabina-auth'); } catch { return false; } };

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (await supa()).rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

function friendly(m: string) {
  if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta (por ejemplo, la de Gastos). Entra con esa misma contraseña.';
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(m)) return 'Falta confirmar tu correo. Revisa tu bandeja de entrada.';
  if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera unos minutos.';
  if (/fetch/i.test(m)) return 'No hay conexión a internet.';
  return m;
}
export async function signIn(email: string, password: string) {
  const { error } = await (await supa()).auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(friendly(error.message));
}
/** Devuelve false si falta confirmar el correo. */
export async function signUp(email: string, password: string) {
  const { data, error } = await (await supa()).auth.signUp({ email: email.trim(), password });
  if (error) throw new Error(friendly(error.message));
  return !!data.session;
}
/** Cierra sólo esta app en este aparato; no cierra Gastos ni otros teléfonos. */
export async function signOut() { await (await supa()).auth.signOut({ scope: 'local' }); }
