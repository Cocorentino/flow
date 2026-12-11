/** Local contract tests only. Authentication tokens below are fixture tokens,
 * not a replacement for Supabase Auth. No real account or email is used.
 * The browser runs the real Supabase SDK against a loopback adapter; all data
 * operations execute the production SQL migrations with PostgreSQL roles/RLS.
 */
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createServer as httpServer, type Server } from 'node:http';
import { createServer as viteServer, type ViteDevServer } from 'vite';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { initialRecords } from '../../src/domain/logic';

const owner = '11111111-1111-4111-8111-111111111111';
const mother = '22222222-2222-4222-8222-222222222222';
const recoveryUser = '44444444-4444-4444-8444-444444444444';
const origin = 'http://127.0.0.1:54330';
let database: PGlite, api: Server, web: ViteDevServer;
let serial = Promise.resolve();
const emails: Record<string, string> = {
  [owner]: 'owner@example.test',
  [mother]: 'mother@example.test',
  [recoveryUser]: 'recovery@example.test',
};
const passwords = new Map(Object.keys(emails).map((id) => [id, 'Test-password-123!']));
const recoveryRequests: { email: string; redirect: string | null }[] = [];
let passwordUpdates = 0;
const user = (id: string) => ({
  id,
  email: emails[id],
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: new Date().toISOString(),
});
function token(id: string) {
  const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: id, email: emails[id], aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.fixture-only`;
}
const tokens = new Map(Object.keys(emails).map((id) => [token(id), id]));
test.describe('Cloud local : interface réelle et contrats PostgreSQL', () => {
  test.beforeAll(async () => {
    database = new PGlite();
    await database.exec(
      "create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;",
    );
    for (const id of Object.keys(emails)) await database.query('insert into auth.users(id) values($1)', [id]);
    for (const file of (await readdir('supabase/migrations')).filter((f) => f.endsWith('.sql')).sort())
      await database.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    const functions = await database.query<{ proname: string; proargnames: string[] }>(
      "select proname,proargnames from pg_proc where pronamespace='public'::regnamespace",
    );
    const args = new Map(functions.rows.map((f) => [f.proname, f.proargnames ?? []]));
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
    for (const r of initialRecords())
      await database.query('select sync_push($1,$2,$3,$4,$5,$6)', [
        crypto.randomUUID(),
        r.id,
        r.kind,
        r.data,
        false,
        0,
      ]);
    api = httpServer((req, res) => {
      const handle = async () => {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader(
          'Access-Control-Allow-Headers',
          req.headers['access-control-request-headers'] ||
            'authorization,apikey,content-type,x-client-info,x-supabase-api-version,accept-profile,content-profile',
        );
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
        const json = (data: unknown, status = 200) => {
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(data));
        };
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          res.end();
          return;
        }
        const url = new URL(req.url ?? '/', 'http://127.0.0.1:54329');
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const body = raw ? JSON.parse(raw) : {};
        const id = tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''));
        if (url.pathname === '/auth/v1/token') {
          const account = Object.entries(emails).find(([, email]) => email === body.email)?.[0];
          if (!account || body.password !== passwords.get(account)) {
            json({ error: 'invalid_grant', error_description: 'Fixture credentials only' }, 400);
            return;
          }
          const access = [...tokens].find(([, v]) => v === account)![0];
          json({
            access_token: access,
            refresh_token: 'fixture-refresh-' + account,
            token_type: 'bearer',
            expires_in: 3600,
            user: user(account),
          });
          return;
        }
        if (url.pathname === '/auth/v1/recover') {
          recoveryRequests.push({ email: body.email, redirect: url.searchParams.get('redirect_to') });
          json({});
          return;
        }
        if (!id) {
          json({ message: 'Unauthorized test fixture' }, 401);
          return;
        }
        if (url.pathname === '/auth/v1/user') {
          if (req.method === 'PUT') {
            passwords.set(id, body.password);
            passwordUpdates++;
          }
          json(user(id));
          return;
        }
        if (url.pathname === '/auth/v1/logout') {
          res.writeHead(204);
          res.end();
          return;
        }
        await database.exec('reset role;set role authenticated');
        await database.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
        try {
          if (url.pathname.startsWith('/rest/v1/rpc/')) {
            const fn = url.pathname.split('/').at(-1)!;
            const names = args.get(fn);
            if (!names) {
              json({ message: 'Unknown function' }, 404);
              return;
            }
            const result = await database.query<{ result: unknown }>(
              `select ${fn}(${names.map((_, i) => '$' + (i + 1)).join(',')}) as result`,
              names.map((n) => body[n] ?? null),
            );
            json(result.rows[0].result);
            return;
          }
          if (url.pathname === '/rest/v1/flow_records') {
            const after = (url.searchParams.get('id') ?? 'gt.').slice(3);
            const result = await database.query(
              'select * from flow_records where id>$1 order by id limit 500',
              [after],
            );
            json(result.rows);
            return;
          }
          json({ message: 'Not found' }, 404);
        } catch (error) {
          const e = error as { message: string; code: string };
          json({ message: e.message, code: e.code }, 400);
        } finally {
          await database.exec('reset role');
        }
      };
      serial = serial.then(handle).catch((e) => {
        if (!res.headersSent) res.writeHead(500);
        if (!res.writableEnded) res.end(JSON.stringify({ error: String(e) }));
      });
    });
    await new Promise<void>((resolve) => api.listen(54329, '127.0.0.1', resolve));
    web = await viteServer({
      server: { host: '127.0.0.1', port: 54330, strictPort: true },
      define: {
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:54329'),
        'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('fixture-public-key'),
      },
    });
    await web.listen();
  });
  test.afterAll(async () => {
    await web?.close();
    if (api) await new Promise<void>((r) => api.close(() => r()));
    await database?.close();
  });
  async function nav(page: Page, label: string) {
    if ((page.viewportSize()?.width ?? 1440) < 800)
      await page.getByRole('button', { name: 'Ouvrir la navigation', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('button', { name: label, exact: true })
      .click();
  }
  async function login(page: Page, email: string) {
    await page.goto(origin);
    await nav(page, 'Réglages');
    await page.getByLabel('Adresse e-mail', { exact: true }).fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill('Test-password-123!');
    await page.getByRole('button', { name: 'Me connecter', exact: true }).click();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await expect(page.getByText('À jour', { exact: true })).toBeVisible();
  }
  test('un proche propose une tâche, le propriétaire accepte puis révoque l’accès', async ({ browser }) => {
    const c1 = await browser.newContext(),
      c2 = await browser.newContext();
    const a = await c1.newPage(),
      b = await c2.newPage();
    try {
      await login(a, emails[owner]);
      await login(b, emails[mother]);
      await nav(a, 'Famille');
      await a.getByRole('button', { name: 'Inviter un proche', exact: true }).click();
      await a.getByLabel('Nom du proche', { exact: true }).fill('Maman');
      await a.getByLabel('Proposer des tâches', { exact: true }).check();
      await a.getByRole('button', { name: 'Créer une invitation privée' }).click();
      const invite = await a.getByLabel('Code d’invitation', { exact: true }).inputValue();
      await a.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).click();
      await nav(b, 'Famille');
      await b.getByRole('button', { name: 'Je suis un proche', exact: true }).click();
      await b.getByLabel('Code d’invitation reçu en privé').fill(invite);
      await b.getByRole('button', { name: 'Accepter l’invitation' }).click();
      await b.getByRole('button', { name: 'Proposer', exact: true }).click();
      await b.getByRole('combobox', { name: 'Type', exact: true }).selectOption('tasks');
      await b.getByLabel('Titre', { exact: true }).fill('Une petite lessive');
      await b.getByRole('button', { name: 'Partager dans cet espace' }).click();
      await a.getByRole('button', { name: 'Actualiser la famille' }).click();
      await expect(a.getByRole('heading', { name: 'Une petite lessive' })).toBeVisible();
      await a.getByRole('button', { name: 'Ajouter à mon espace' }).click();
      await nav(a, 'Mes tâches');
      await expect(a.getByText('Une petite lessive', { exact: true })).toBeVisible();
      await nav(a, 'Famille');
      await a.getByRole('button', { name: 'Révoquer', exact: true }).click();
      await expect(a.getByText('Accès révoqué', { exact: true })).toBeVisible();
      await b.reload();
      await expect(b.getByRole('heading', { name: 'Une petite lessive' })).toHaveCount(0);
    } finally {
      await c1.close();
      await c2.close();
    }
  });
  test('deux appareils retrouvent un conflit après une modification hors ligne', async ({ browser }) => {
    const c1 = await browser.newContext(),
      c2 = await browser.newContext();
    const a = await c1.newPage(),
      b = await c2.newPage();
    try {
      await login(a, emails[owner]);
      await login(b, emails[owner]);
      await nav(a, 'Mes routines');
      await nav(b, 'Mes routines');
      await c1.setOffline(true);
      await a.getByRole('checkbox', { name: /^Dents du matin ·/ }).click();
      await b.getByRole('checkbox', { name: /^Dents du matin ·/ }).click();
      await nav(b, 'Réglages');
      await b.getByRole('button', { name: 'Synchroniser', exact: true }).click();
      await expect(b.getByText('0 modification(s) en attente.', { exact: true })).toBeVisible();
      await c1.setOffline(false);
      await nav(a, 'Réglages');
      await a.getByRole('button', { name: 'Synchroniser', exact: true }).click();
      await expect(a.getByRole('heading', { name: 'Deux versions à départager' })).toBeVisible();
      await a.getByRole('button', { name: 'Garder le cloud', exact: true }).click();
      await expect(a.getByRole('heading', { name: 'Deux versions à départager' })).toHaveCount(0);
    } finally {
      await c1.close();
      await c2.close();
    }
  });
  test('demande un lien sans révéler l’existence du compte et refuse un lien expiré', async ({ page }) => {
    await page.goto(origin);
    await nav(page, 'Réglages');
    await page.getByRole('button', { name: 'Mot de passe oublié ?', exact: true }).click();
    await page.getByLabel('Adresse e-mail', { exact: true }).fill('unknown@example.test');
    await page.getByRole('button', { name: 'Recevoir un lien', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Si un compte correspond');
    expect(recoveryRequests.at(-1)).toEqual({
      email: 'unknown@example.test',
      redirect: origin + '/?reset-password=1',
    });
    await page.getByRole('button', { name: 'Revenir à la connexion' }).click();
    await login(page, emails[owner]);
    await page.goto(
      origin + '/?reset-password=1#error=access_denied&error_code=otp_expired&error_description=Expired',
    );
    await expect(page.getByRole('alert')).toContainText('Ce lien n’est plus valide');
    await expect(page.getByLabel('Nouveau mot de passe', { exact: true })).toHaveCount(0);
    expect(page.url()).not.toContain('error_description');
  });
  test('un proche propose une recette et un repas, relus puis ajoutés sans doublon', async ({ browser }) => {
    const ca = await browser.newContext(),
      cb = await browser.newContext();
    const a = await ca.newPage(),
      b = await cb.newPage();
    try {
      await b.setViewportSize({ width: 430, height: 932 });
      await login(a, emails[owner]);
      await login(b, emails[mother]);
      await nav(a, 'Famille');
      await a.getByRole('button', { name: 'Inviter un proche' }).click();
      await a.getByLabel('Nom du proche').fill('Cuisine en famille');
      await a.getByLabel('Proposer des recettes', { exact: true }).check();
      await a.getByLabel('Proposer des repas', { exact: true }).check();
      await a.getByRole('button', { name: 'Créer une invitation privée' }).click();
      const code = await a.getByLabel('Code d’invitation', { exact: true }).inputValue();
      await a.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).click();
      await nav(b, 'Famille');
      await b.getByRole('button', { name: 'Je suis un proche' }).click();
      await b.getByLabel('Code d’invitation reçu en privé').fill(code);
      await b.getByRole('button', { name: 'Accepter l’invitation', exact: true }).click();
      await b.getByRole('button', { name: 'Proposer', exact: true }).click();
      await b.getByLabel('Type', { exact: true }).selectOption('recipes');
      await b.getByLabel('Nom de la recette').fill('Riz du dimanche');
      await b.getByLabel('Cuisson', { exact: true }).selectOption('Casserole');
      await b.getByLabel('Ingrédient 1', { exact: true }).fill('Riz');
      await b.getByLabel('Quantité 1', { exact: true }).fill('90');
      await b.getByLabel('Unité 1', { exact: true }).selectOption('g');
      await b.getByLabel('Catégorie 1', { exact: true }).selectOption('Épicerie');
      await b
        .getByLabel('Étapes simples', { exact: true })
        .fill('Faire cuire le riz.\nServir tranquillement.');
      await expect(b.getByRole('dialog')).toBeVisible();
      expect(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await b.screenshot({ path: 'docs/screenshots/famille-recette-mobile.png', fullPage: true });
      await b.getByRole('button', { name: 'Partager dans cet espace' }).click();
      await a.getByRole('button', { name: 'Actualiser la famille' }).click();
      const recipeItem = a
        .locator('.family-item')
        .filter({ has: a.getByRole('heading', { name: 'Riz du dimanche', exact: true }) });
      await recipeItem.getByRole('button', { name: 'Marquer lu', exact: true }).click();
      await recipeItem.getByRole('button', { name: 'Relire et garder la recette' }).click();
      await expect(a.getByLabel('Ingrédient 1', { exact: true })).toHaveValue('Riz');
      await a.getByLabel('Nom de la recette').fill('Mon riz du dimanche');
      // Simulate a connection failure after the personal copy has been committed.
      await a.route('**/rest/v1/rpc/set_family_status', (route) => route.abort());
      await a.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await expect(a.getByRole('dialog').getByRole('alert')).toBeVisible();
      await a.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).click();
      await a.unroute('**/rest/v1/rpc/set_family_status');
      await recipeItem.getByRole('button', { name: 'Relire et garder la recette' }).click();
      await a.getByRole('button', { name: 'Enregistrer', exact: true }).click();
      await nav(a, 'Mes repas');
      await expect(a.locator('.recipe-card').filter({ hasText: 'Mon riz du dimanche' })).toHaveCount(1);
      await expect(a.getByRole('button', { name: 'Riz du dimanche', exact: true })).toHaveCount(0);
      await b.getByRole('button', { name: 'Proposer', exact: true }).click();
      await b.getByLabel('Type', { exact: true }).selectOption('meals');
      await b.getByLabel('Titre', { exact: true }).fill('Un dîner au riz');
      await b.getByRole('button', { name: 'Partager dans cet espace' }).click();
      await nav(a, 'Famille');
      await a.getByRole('button', { name: 'Actualiser la famille' }).click();
      await a
        .locator('.family-item')
        .filter({ hasText: 'Un dîner au riz' })
        .getByRole('button', { name: 'Ajouter au menu' })
        .click();
      await a
        .getByLabel('Recette de mon carnet (facultatif)', { exact: true })
        .selectOption({ label: 'Mon riz du dimanche' });
      await a.getByRole('button', { name: 'Ajouter à mon menu' }).click();
      await nav(a, 'Mes repas');
      await expect(a.locator('.plan-item').filter({ hasText: 'Un dîner au riz' })).toHaveCount(1);
      await nav(a, 'Mes courses');
      await a.getByRole('button', { name: /Générer/ }).click();
      await expect(a.locator('.shopping-row').filter({ hasText: 'Riz' })).toContainText('90 g');
    } finally {
      await ca.close();
      await cb.close();
    }
  });
  test('valide un lien de récupération, conserve le parcours au rechargement et modifie le mot de passe', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 430, height: 932 });
    const access = [...tokens].find(([, id]) => id === recoveryUser)![0];
    await page.goto(
      origin +
        '/?reset-password=1#' +
        new URLSearchParams({
          access_token: access,
          refresh_token: 'fixture-refresh-' + recoveryUser,
          expires_in: '3600',
          token_type: 'bearer',
          type: 'recovery',
        }),
    );
    await expect(page.getByLabel('Nouveau mot de passe', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(accessibility.violations.map((v) => v.id)).toEqual([]);
    await page.screenshot({ path: 'docs/screenshots/recuperation-acces-mobile.png', fullPage: true });
    expect(page.url()).not.toContain('access_token');
    await page.reload();
    await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(' nouveau-password-123! ');
    await page.getByLabel('Confirmer le mot de passe', { exact: true }).fill('autre-password-123!');
    await page.getByRole('button', { name: 'Enregistrer mon nouveau mot de passe' }).click();
    await expect(page.getByRole('alert')).toContainText('ne sont pas identiques');
    expect(passwordUpdates).toBe(0);
    await page.getByLabel('Confirmer le mot de passe', { exact: true }).fill(' nouveau-password-123! ');
    await page.getByRole('button', { name: 'Enregistrer mon nouveau mot de passe' }).click();
    await expect(page.getByRole('status')).toHaveText('Votre mot de passe a été modifié.');
    expect(passwords.get(recoveryUser)).toBe(' nouveau-password-123! ');
    await page.getByRole('button', { name: 'Revenir à mon espace' }).click();
    await nav(page, 'Réglages');
    await page.getByRole('button', { name: 'Déconnexion', exact: true }).click();
    await page.getByLabel('Adresse e-mail', { exact: true }).fill(emails[recoveryUser]);
    await page.getByLabel('Mot de passe', { exact: true }).fill(' nouveau-password-123! ');
    await page.getByRole('button', { name: 'Me connecter', exact: true }).click();
    await expect(page.getByText(emails[recoveryUser], { exact: true })).toBeVisible();
  });
});
