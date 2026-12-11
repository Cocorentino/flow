import { Buffer } from 'node:buffer';

const publicNames = new Set(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_APP_BASE']);

/** This only checks configuration shape; real Auth, RLS and device tests remain necessary. */
export function validateDeploymentConfig(
  env: Record<string, string | undefined>,
  { requireCloud = false, allowLoopback = false } = {},
) {
  // Never include values in errors: a mistakenly supplied value may be a secret.
  if (Object.keys(env).some((name) => name.startsWith('VITE_') && !publicNames.has(name)))
    throw new Error(
      'Variable publique VITE_ non prévue. Seules l’URL Supabase et sa clé publique sont autorisées.',
    );

  const rawUrl = env.VITE_SUPABASE_URL ?? '';
  const key = env.VITE_SUPABASE_ANON_KEY ?? '';
  const base = env.VITE_APP_BASE ?? '/';
  if (base !== '/' && !/^\/[A-Za-z0-9._~!$&'()*+,;=:@/-]*\/$/.test(base))
    throw new Error('Le chemin public doit commencer et finir par une barre oblique.');
  if (!rawUrl && !key) {
    if (requireCloud)
      throw new Error(
        'Synchronisation non configurée : renseigner l’URL et la clé publique Supabase avant la mise en ligne.',
      );
    return { mode: 'local' as const };
  }
  if (!rawUrl || !key)
    throw new Error(
      'Configuration Supabase incomplète : l’URL et la clé publique sont nécessaires ensemble.',
    );
  if (rawUrl.trim() !== rawUrl || key.trim() !== key)
    throw new Error('La configuration Supabase contient des espaces en début ou en fin.');

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('L’URL Supabase n’est pas une adresse valide.');
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const localDevelopment = allowLoopback && loopback && ['http:', 'https:'].includes(url.protocol);
  if (
    (!localDevelopment && (url.protocol !== 'https:' || loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw new Error('Utiliser l’adresse HTTPS du projet Supabase, sans identifiants, chemin ni paramètres.');

  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    let role: unknown;
    try {
      const parts = key.split('.');
      if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error();
      role = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))?.role;
    } catch {
      // A secret key, access token or malformed key must never reach the bundle.
    }
    if (role !== 'anon')
      throw new Error(
        'Clé refusée : utiliser une clé publique publishable ou anon, jamais une clé secrète, service_role ou de session.',
      );
  }
  return { mode: 'cloud' as const, origin: url.origin };
}
