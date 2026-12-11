import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
test('accessibilité WCAG AA du tableau de bord et des formulaires', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'On y va doucement.' })).toBeVisible();
  const dashboard = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(dashboard.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) }))).toEqual([]);
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('button', { name: 'Mes routines', exact: true })
    .click();
  await page.getByRole('button', { name: 'Une habitude', exact: true }).click();
  const form = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(form.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) }))).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('button', { name: 'Réglages', exact: true })
    .click();
  await page.getByRole('combobox', { name: 'Lumière', exact: true }).selectOption('dark');
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('button', { name: 'Aujourd’hui', exact: true })
    .click();
  const dark = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(dark.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) }))).toEqual([]);
});
