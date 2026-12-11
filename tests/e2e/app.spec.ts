import { test, expect, type Page } from '@playwright/test';
async function nav(page: Page, label: string) {
  if ((page.viewportSize()?.width ?? 1440) < 800)
    await page.getByRole('button', { name: 'Ouvrir la navigation', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Navigation principale', exact: true })
    .getByRole('button', { name: label, exact: true })
    .click();
}
async function start(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'On y va doucement.' })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await expect(page.getByRole('heading', { name: 'On y va doucement.' })).toBeVisible();
}
test('routines : cocher, recharger, créer, modifier et retirer', async ({ page }) => {
  await start(page);
  await nav(page, 'Mes routines');
  const check = page.getByRole('checkbox', { name: /^Dents du matin ·/ });
  await check.click();
  await expect(check).toBeChecked();
  await page.reload();
  await expect(check).toBeChecked();
  await page.getByRole('button', { name: 'Une habitude', exact: true }).click();
  await page.getByLabel('Habitude', { exact: true }).fill('Ouvrir les volets');
  await page.getByLabel('Le tout premier geste').fill('Aller à la fenêtre');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Ouvrir les volets', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Modifier Ouvrir les volets', exact: true }).click();
  await page.getByLabel('Habitude', { exact: true }).fill('Ouvrir la fenêtre');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByRole('button', { name: 'Modifier Ouvrir la fenêtre', exact: true }).click();
  await page.getByRole('button', { name: 'Supprimer Ouvrir la fenêtre', exact: true }).click();
  await page.getByRole('button', { name: 'Retirer', exact: true }).click();
  await expect(page.getByText('Ouvrir la fenêtre', { exact: true })).toHaveCount(0);
});
test('tâches : création, sous-tâches, fin et historique', async ({ page }) => {
  await start(page);
  await nav(page, 'Mes tâches');
  await page.getByRole('button', { name: 'Une tâche', exact: true }).click();
  await page.getByLabel('Une chose à faire').fill('Lancer une machine');
  await page.getByLabel('Petites étapes (facultatif)').fill('Trier le linge\nAjouter la lessive');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByLabel('Trier le linge', { exact: true }).check();
  await page.getByRole('checkbox', { name: 'Terminer Lancer une machine' }).click();
  await page.getByRole('button', { name: 'Historique', exact: true }).click();
  await expect(page.getByText('Lancer une machine', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Terminer Lancer une machine' })).toBeChecked();
});
test('les étapes récurrentes restent indépendantes chaque jour, même après réorganisation', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-02T10:00:00Z'));
  await start(page);
  await nav(page, 'Mes tâches');
  await page.getByRole('button', { name: 'Une tâche', exact: true }).click();
  await page.getByLabel('Une chose à faire').fill('Cuisine quotidienne');
  await page.getByLabel('Répétition', { exact: true }).selectOption('daily');
  await page.getByLabel('Petites étapes (facultatif)').fill('Ranger le plan\nRincer le bol');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByLabel('Ranger le plan', { exact: true }).check();
  await page.getByRole('checkbox', { name: 'Terminer Cuisine quotidienne' }).click();
  await page.clock.setFixedTime(new Date('2026-11-03T10:00:00Z'));
  await page.reload();
  await expect(page.getByLabel('Ranger le plan', { exact: true })).not.toBeChecked();
  await expect(page.getByLabel('Rincer le bol', { exact: true })).not.toBeChecked();
  await page.getByLabel('Rincer le bol', { exact: true }).check();
  await page.getByRole('button', { name: 'Modifier Cuisine quotidienne' }).click();
  await page.getByLabel('Petites étapes (facultatif)').fill('Rincer le bol\nRanger le plan');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByLabel('Rincer le bol', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Ranger le plan', { exact: true })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Terminer Cuisine quotidienne' }).click();
  await page.getByRole('button', { name: 'Historique', exact: true }).click();
  const monday = page
    .locator('.task-group')
    .filter({ has: page.getByRole('heading', { name: /lundi 2 novembre/ }) });
  const tuesday = page
    .locator('.task-group')
    .filter({ has: page.getByRole('heading', { name: /mardi 3 novembre/ }) });
  await expect(monday.getByLabel('Ranger le plan', { exact: true })).toBeChecked();
  await expect(monday.getByLabel('Rincer le bol', { exact: true })).not.toBeChecked();
  await expect(tuesday.getByLabel('Ranger le plan', { exact: true })).not.toBeChecked();
  await expect(tuesday.getByLabel('Rincer le bol', { exact: true })).toBeChecked();
});
test('menu flexible, regroupement des courses, achat et inventaire', async ({ page }) => {
  await start(page);
  await nav(page, 'Mes repas');
  await page
    .locator('.recipe-card')
    .filter({ hasText: 'Wrap poulet & fromage' })
    .getByRole('button', { name: 'Au menu', exact: true })
    .click();
  await page
    .locator('.recipe-card')
    .filter({ hasText: 'Gnocchis dorés à la tomate' })
    .getByRole('button', { name: 'Au menu', exact: true })
    .click();
  await nav(page, 'Mes courses');
  await page.getByRole('button', { name: 'Générer ma liste', exact: true }).click();
  await expect(page.locator('.shopping-row').filter({ hasText: 'Fromage' })).toContainText('60 g');
  await expect(page.locator('.shopping-row').filter({ hasText: 'Tomates' })).toContainText('3 pièce');
  const before = await page.locator('.shopping-row').count();
  await page.getByRole('button', { name: 'Générer ma liste', exact: true }).click();
  await expect(page.locator('.shopping-row')).toHaveCount(before);
  await page.getByRole('button', { name: 'Acheter et ranger Poulet', exact: true }).click();
  await page.getByRole('button', { name: 'Mon placard', exact: true }).click();
  await expect(page.locator('.shopping-row').filter({ hasText: 'Poulet' })).toContainText('150 g');
  await page.getByRole('button', { name: 'Achats effectués', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Acheté : Poulet', exact: true })).toBeChecked();
});
test('recette personnelle et favoris', async ({ page }) => {
  await start(page);
  await nav(page, 'Mes repas');
  await page.getByRole('button', { name: 'Ma recette', exact: true }).click();
  await page.getByLabel('Nom de la recette').fill('Mon riz express');
  await page.getByLabel('Ingrédient 1', { exact: true }).fill('Riz');
  await page.getByLabel('Quantité 1', { exact: true }).fill('80');
  await page.getByLabel('Unité 1', { exact: true }).selectOption('g');
  await page.getByLabel('Étapes simples').fill('Faire cuire le riz.\nServir.');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Rechercher une recette').fill('Mon riz express');
  await expect(page.locator('.recipe-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Ajouter aux favoris : Mon riz express' }).click();
  await page.getByRole('button', { name: 'Favoris', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mon riz express', exact: true })).toBeVisible();
});
test('bien-être et traitement sont facultatifs et persistants', async ({ page }) => {
  await start(page);
  await nav(page, 'Pour moi');
  await page.getByRole('button', { name: 'Ouvrir mon carnet', exact: true }).click();
  await page.getByRole('button', { name: 'Plutôt bien', exact: false }).click();
  await page.getByRole('button', { name: 'Basket', exact: true }).click();
  await page.getByLabel('Une petite fierté').fill('Je suis allé au basket');
  await page.getByRole('button', { name: 'Garder ce moment', exact: true }).click();
  await page.getByRole('button', { name: 'Activer le suivi privé', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Prise du traitement notée aujourd’hui' }).click();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Prise du traitement notée aujourd’hui' })).toBeChecked();
  await expect(page.getByText('Je suis allé au basket', { exact: true })).toBeVisible();
  await nav(page, 'Famille');
  await expect(page.getByText('Je suis allé au basket', { exact: true })).toHaveCount(0);
});
test('export JSON exclut les données privées par défaut et import valide', async ({ page }) => {
  await start(page);
  await nav(page, 'Réglages');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter', exact: true }).click();
  const d = await download;
  const stream = await d.createReadStream();
  const chunks: Buffer[] = [];
  for await (const c of stream!) chunks.push(c);
  const archive = JSON.parse(Buffer.concat(chunks).toString());
  expect(archive.version).toBe(1);
  expect(archive.records).toHaveLength(14);
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('status')).toContainText('Sauvegarde invalide');
  archive.records.find((r: { kind: string }) => r.kind === 'habit').data.title = 'Routine importée';
  await page.locator('input[type=file]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(archive)),
  });
  await page.getByRole('button', { name: 'Sauvegarder puis importer', exact: true }).click();
  await nav(page, 'Mes routines');
  await expect(page.getByText('Routine importée', { exact: true })).toBeVisible();
});
test('PWA : manifeste, cache et modification après rechargement hors ligne', async ({ page, context }) => {
  await start(page);
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByText('Hors ligne. Vos modifications sont conservées sur cet appareil.'),
  ).toBeVisible();
  await nav(page, 'Mes routines');
  await page.getByRole('checkbox', { name: /^Dents du matin ·/ }).click();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /^Dents du matin ·/ })).toBeChecked();
  await context.setOffline(false);
});
for (const [name, width, height] of [
  ['desktop', 1440, 1000],
  ['iphone', 430, 932],
  ['ipad', 820, 1180],
] as const)
  test(`écrans ${name} : aucun débordement et navigation complète`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page);
    await page.screenshot({ path: `docs/screenshots/${name}-accueil.png`, fullPage: true });
    for (const label of [
      'Mes routines',
      'Mes repas',
      'Mes courses',
      'Mes tâches',
      'Pour moi',
      'Famille',
      'Réglages',
    ]) {
      await nav(page, label);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label).toBe(
        true,
      );
      await expect(page.locator('main h1')).toBeVisible();
    }
    await page.getByRole('combobox', { name: 'Lumière', exact: true }).selectOption('dark');
    await nav(page, 'Aujourd’hui');
    await page.screenshot({ path: `docs/screenshots/${name}-sombre.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
test('aperçu écran de bureau en 480 × 272', async ({ page }) => {
  await page.goto('/?device-preview=1');
  await expect(page.locator('.device-frame')).toBeVisible();
  expect(
    await page.locator('.device-frame').evaluate((e) => ({ w: e.clientWidth, h: e.clientHeight })),
  ).toEqual({ w: 480, h: 272 });
  await page.locator('.device-frame nav').getByRole('button', { name: 'Routines', exact: true }).click();
  await expect(page.getByRole('button', { name: '○ Dents du matin' })).toBeVisible();
  await page.locator('.device-frame').screenshot({ path: 'docs/screenshots/stm32-apercu.png' });
});
test('le minuteur conserve son échéance quand on change d’écran', async ({ page }) => {
  await start(page);
  await page.clock.install();
  await page.getByRole('button', { name: 'Commencer', exact: true }).click();
  await nav(page, 'Mes tâches');
  await page.clock.fastForward(65000);
  await nav(page, 'Aujourd’hui');
  await expect(page.getByRole('timer')).toHaveText('03:55');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.clock.fastForward(30000);
  await expect(page.getByRole('timer')).toHaveText('03:55');
});
