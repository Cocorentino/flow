import { useSyncExternalStore } from 'react';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { cloud } from './cloud';

type Recovery = 'none' | 'checking' | 'ready' | 'invalid';
type AuthState = { user: User | null; ready: boolean; recovery: Recovery };
const markerKey = 'flow-password-recovery';
const params = new URLSearchParams(location.hash.slice(1));
const callbackError = params.has('error') || params.has('error_code');
let requested =
  new URLSearchParams(location.search).has('reset-password') || params.get('type') === 'recovery';
const listeners = new Set<() => void>();
let state: AuthState = {
  user: null,
  ready: !cloud,
  recovery: requested ? (cloud ? 'checking' : 'invalid') : 'none',
};

function marker(user: User | null): boolean {
  try {
    const saved = JSON.parse(sessionStorage.getItem(markerKey) ?? 'null');
    return !!user && saved?.user === user.id && saved.until > Date.now();
  } catch {
    return false;
  }
}
function publish(next: AuthState) {
  state = next;
  for (const listener of listeners) listener();
}
function receive(event: AuthChangeEvent, session: Session | null) {
  const user = session?.user ?? null;
  let recovery = state.recovery;
  if (event === 'PASSWORD_RECOVERY' && user && !callbackError) {
    // This event is emitted after the SDK validates the session from the link.
    // The marker only retains the UI across reloads; it grants no authorization.
    requested = true;
    recovery = 'ready';
    try {
      sessionStorage.setItem(markerKey, JSON.stringify({ user: user.id, until: Date.now() + 2 * 3600000 }));
    } catch {}
  } else if (event === 'SIGNED_OUT') {
    try {
      sessionStorage.removeItem(markerKey);
    } catch {}
    recovery = requested ? 'invalid' : 'none';
  } else if (event === 'INITIAL_SESSION' && recovery !== 'ready') {
    recovery = !callbackError && marker(user) ? 'ready' : requested ? 'invalid' : 'none';
  }
  publish({ user, ready: true, recovery });
}

// Subscribe at module initialization: a recovery callback may arrive before React mounts.
// No asynchronous Supabase call is made inside this callback (Auth holds its session lock).
if (cloud) {
  cloud.auth.onAuthStateChange(receive);
  void cloud.auth
    .getSession()
    .then(({ data, error }) => {
      const user = data.session?.user ?? null;
      const recovery =
        state.recovery === 'ready'
          ? 'ready'
          : !error && !callbackError && marker(user)
            ? 'ready'
            : requested
              ? 'invalid'
              : 'none';
      publish({ user, ready: true, recovery });
      if (requested && callbackError) history.replaceState(null, '', location.pathname + location.search);
    })
    .catch(() => publish({ user: null, ready: true, recovery: requested ? 'invalid' : 'none' }));
}

export const useAuth = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );

export function finishRecovery() {
  requested = false;
  try {
    sessionStorage.removeItem(markerKey);
  } catch {}
  const url = new URL(location.href);
  url.searchParams.delete('reset-password');
  url.hash = '';
  history.replaceState(null, '', url.pathname + url.search);
  publish({ ...state, recovery: 'none' });
}

export async function sendRecovery(email: string) {
  if (!cloud) throw new Error('La connexion au compte n’est pas encore configurée.');
  const redirect = new URL(location.pathname, location.origin);
  redirect.searchParams.set('reset-password', '1');
  const { error } = await cloud.auth.resetPasswordForEmail(email, { redirectTo: redirect.href });
  if (error)
    throw new Error(
      error.status === 429
        ? 'Quelques instants de patience avant de demander un nouveau lien.'
        : 'La demande n’a pas pu aboutir. Vérifiez votre connexion et réessayez.',
    );
}
