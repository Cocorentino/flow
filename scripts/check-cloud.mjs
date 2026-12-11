import { loadEnv } from 'vite';
import { validateDeploymentConfig } from './deployment-config.ts';

const env = loadEnv('production', process.cwd(), 'VITE_');
const { origin } = validateDeploymentConfig(env, { requireCloud: true });
const headers = { apikey: env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' };
const results = [];
async function denied(label, path, body) {
  const response = await fetch(origin + path, {
    method: body ? 'POST' : 'GET', headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const ok = [401, 403].includes(response.status);
  results.push({ label, status: response.status, ok });
  if (!ok) process.exitCode = 1;
}
await Promise.all([
  denied('Données privées inaccessibles sans compte', '/rest/v1/flow_records?select=id&limit=1'),
  denied('Invitations inaccessibles sans compte', '/rest/v1/family_grants?select=id&limit=1'),
  denied('Synchronisation réservée aux comptes', '/rest/v1/rpc/sync_push', {
    p_op: '00000000-0000-4000-8000-000000000001', p_id: 'probe-read-only', p_kind: 'task',
    p_data: {}, p_deleted: false, p_base: 0,
  }),
  denied('API appareil réservée au serveur', '/rest/v1/rpc/device_request', {
    p_token: 'invalid', p_action: 'dashboard', p_payload: {}, p_op: null,
  }),
]);
const auth = await fetch(origin + '/auth/v1/settings', { headers, signal: AbortSignal.timeout(15000) });
const settings = await auth.json();
results.push({ label: 'Service de connexion disponible', status: auth.status, ok: auth.ok });
if (!auth.ok) process.exitCode = 1;
console.log(JSON.stringify({
  project: origin,
  results,
  emailLoginEnabled: settings.external?.email,
  signupDisabled: settings.disable_signup,
  emailConfirmationRequired: settings.mailer_autoconfirm === false,
  scope: 'Contrôles HTTP sans compte ; aucune inscription et aucun e-mail envoyés. Ne valide pas une session authentifiée.',
}, null, 2));
