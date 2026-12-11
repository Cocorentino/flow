import { z } from 'zod';
export const commandSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('routine.set'),
    id: z.string().max(100),
    revision: z.number().int().positive(),
    checkRevision: z.number().int().nonnegative(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    done: z.boolean(),
    opId: z.uuid(),
  }),
  z.object({
    action: z.literal('shopping.set'),
    id: z.string().max(100),
    revision: z.number().int().positive(),
    done: z.boolean(),
    opId: z.uuid(),
  }),
  z.object({
    action: z.literal('meal.select'),
    id: z.string().max(100),
    revision: z.number().int().positive(),
    opId: z.uuid(),
  }),
  z.object({
    action: z.literal('task.complete'),
    id: z.string().max(100),
    revision: z.number().int().positive(),
    opId: z.uuid(),
  }),
  z.object({ action: z.literal('task.create'), title: z.string().trim().min(1).max(160), opId: z.uuid() }),
  z.object({ action: z.literal('suggestion.read'), id: z.uuid(), opId: z.uuid() }),
]);
export interface DeviceDeps {
  request(
    token: string,
    action: string,
    payload: Record<string, unknown>,
    op: string | null,
  ): Promise<unknown>;
  weather(): Promise<unknown>;
}
export function deviceHandler(deps: DeviceDeps) {
  return async (req: Request): Promise<Response> => {
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    if (!['GET', 'POST'].includes(req.method)) return json({ error: 'Méthode refusée' }, 405);
    const bearer = req.headers.get('authorization')?.match(/^Bearer (mf_[a-f0-9-]{72})$/)?.[1];
    if (!bearer) return json({ error: 'Authentification requise' }, 401);
    const url = new URL(req.url);
    const route = url.pathname.split('/').filter(Boolean).at(-1);
    try {
      if (req.method === 'GET' && route === 'dashboard')
        return json(await deps.request(bearer, 'dashboard', {}, null));
      if (req.method === 'GET' && route === 'weather') {
        await deps.request(bearer, 'dashboard', {}, null);
        return json(await deps.weather());
      }
      if (req.method === 'POST' && route === 'actions') {
        if (!req.headers.get('content-type')?.startsWith('application/json'))
          return json({ error: 'JSON requis' }, 415);
        if (Number(req.headers.get('content-length')) > 4096)
          return json({ error: 'Requête trop grande' }, 413);
        // Bound the streamed body, including chunked requests without a Content-Length header.
        const reader = req.body?.getReader();
        let bytes = 0;
        const chunks: Uint8Array[] = [];
        if (reader)
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.length;
            if (bytes > 4096) {
              await reader.cancel();
              return json({ error: 'Requête trop grande' }, 413);
            }
            chunks.push(value);
          }
        const body = new Uint8Array(bytes);
        let offset = 0;
        for (const chunk of chunks) {
          body.set(chunk, offset);
          offset += chunk.length;
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(new TextDecoder().decode(body));
        } catch {
          return json({ error: 'JSON invalide' }, 400);
        }
        const data = commandSchema.safeParse(parsed);
        if (!data.success) return json({ error: 'Action invalide' }, 400);
        const { action, opId, ...payload } = data.data;
        const result = (await deps.request(bearer, action, payload, opId)) as { conflict?: boolean };
        return json(result, result.conflict ? 409 : 200);
      }
      return json({ error: 'Route inconnue' }, 404);
    } catch (e) {
      const err = e as { code?: string };
      if (err.code === '42501') return json({ error: 'Accès révoqué ou expiré' }, 403);
      if (err.code === 'P0429') return json({ error: 'Trop de requêtes' }, 429);
      if (['22023', 'P0001', '22P02'].includes(err.code ?? ''))
        return json({ error: 'Opération refusée. Actualisez les données.' }, 400);
      return json({ error: 'Service temporairement indisponible' }, 503);
    }
  };
}
