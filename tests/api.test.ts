import { it, expect } from 'vitest';
import { deviceHandler, type DeviceDeps } from '../api/device';
const token = 'mf_' + crypto.randomUUID() + crypto.randomUUID();
const deps: DeviceDeps = {
  async request() {
    return { ok: true };
  },
  async weather() {
    return { temperature: 10 };
  },
};
function req(body: unknown, tokenValue = token) {
  return new Request('https://example.com/functions/v1/device/actions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + tokenValue, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
it('exige un jeton sur toutes les routes', async () => {
  const handler = deviceHandler(deps);
  expect((await handler(new Request('https://example.com/device/dashboard'))).status).toBe(401);
  expect((await handler(new Request('https://example.com/device/weather'))).status).toBe(401);
});
it('valide action, tailles et identifiant d’idempotence', async () => {
  const handler = deviceHandler(deps);
  expect(
    (await handler(req({ action: 'task.create', title: 'Ranger', opId: crypto.randomUUID() }))).status,
  ).toBe(200);
  expect((await handler(req({ action: 'task.create', title: 'Ranger' }))).status).toBe(400);
  expect((await handler(req({ action: 'health.read' }))).status).toBe(400);
  expect((await handler(req({ title: 'x'.repeat(5000) }))).status).toBe(413);
});
it('retourne des erreurs sans exposer les détails internes', async () => {
  const handler = deviceHandler({
    ...deps,
    async request() {
      throw { code: '42501', message: 'secret' };
    },
  });
  const response = await handler(req({ action: 'task.create', title: 'A', opId: crypto.randomUUID() }));
  expect(response.status).toBe(403);
  expect(await response.text()).not.toContain('secret');
});
it('signale les conflits et la limitation de fréquence', async () => {
  const conflict = deviceHandler({
    ...deps,
    async request() {
      return { conflict: true };
    },
  });
  expect((await conflict(req({ action: 'task.create', title: 'A', opId: crypto.randomUUID() }))).status).toBe(
    409,
  );
  const limited = deviceHandler({
    ...deps,
    async request() {
      throw { code: 'P0429' };
    },
  });
  expect((await limited(req({ action: 'task.create', title: 'A', opId: crypto.randomUUID() }))).status).toBe(
    429,
  );
});
