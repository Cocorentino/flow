import { describe, it, expect } from 'vitest';
import { today, weekStart, addDays } from '../src/domain/dates';
import {
  exportArchive,
  parseArchive,
  groceryNeeds,
  initialRecords,
  habitDue,
  taskDue,
  taskDone,
  subtaskDone,
  toggleSubtask,
  normalizeTaskSteps,
} from '../src/domain/logic';
import { makeRecord, ofKind } from '../src/domain/model';
describe('Dates et routines', () => {
  it('sépare les sous-tâches de deux occurrences et conserve leurs états après export/import', () => {
    let task = makeRecord('task', {
      title: 'Ranger',
      category: 'Studio',
      priority: 'Douce',
      due: '2026-11-02',
      repeat: 'daily',
      reminder: '',
      created: '2026-11-02',
      doneDates: [],
      subtasks: [{ id: 'one', title: 'Le bureau', done: false }],
    });
    task = toggleSubtask(task, 'one', '2026-11-02');
    expect(subtaskDone(task, task.data.subtasks[0], '2026-11-02')).toBe(true);
    expect(subtaskDone(task, task.data.subtasks[0], '2026-11-03')).toBe(false);
    task = toggleSubtask(task, 'one', '2026-11-03');
    task = toggleSubtask(task, 'one', '2026-11-02');
    expect(task.data.subtasks[0].doneDates).toEqual(['2026-11-03']);
    expect(parseArchive(exportArchive([task])).records[0]).toEqual(task);
  });
  it('reprend une ancienne coche sans la répéter chaque jour et sans changer sa date lors des écritures suivantes', () => {
    const task = makeRecord('task', {
      title: 'Ranger',
      category: 'Studio',
      priority: 'Douce',
      due: '',
      repeat: 'weekly',
      reminder: '',
      created: '2026-11-01',
      doneDates: [],
      subtasks: [{ id: 'one', title: 'Le bureau', done: true }],
    });
    task.updatedAt = '2026-11-06T23:30:00Z';
    const upgraded = normalizeTaskSteps(task);
    upgraded.updatedAt = '2026-11-14T12:00:00Z';
    expect(subtaskDone(upgraded, upgraded.data.subtasks[0], '2026-11-07')).toBe(true);
    expect(subtaskDone(upgraded, upgraded.data.subtasks[0], '2026-11-14')).toBe(false);
    expect(normalizeTaskSteps(upgraded)).toEqual(upgraded);
    const oneOff = { ...task, data: { ...task.data, repeat: 'none' as const } };
    expect(subtaskDone(oneOff, oneOff.data.subtasks[0], '2026-11-14')).toBe(true);
  });
  it('accepte une coche dérivée d’un identifiant d’habitude long sans autoriser un identifiant général trop long', () => {
    const habitId = 'h'.repeat(100);
    expect(() =>
      makeRecord('check', { habitId, date: today(), done: true }, `check:${habitId}:${today()}`),
    ).not.toThrow();
    const h = ofKind(initialRecords(), 'habit')[0];
    expect(() => makeRecord('habit', h.data, 'h'.repeat(101))).toThrow();
  });
  it('utilise le jour de Maribor autour de minuit et du changement d’heure', () => {
    expect(today(new Date('2026-11-06T23:30:00Z'))).toBe('2026-11-07');
    expect(today(new Date('2026-03-29T22:30:00Z'))).toBe('2026-03-30');
    expect(weekStart('2026-11-08')).toBe('2026-11-02');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
  });
  it('respecte les jours et la date de création', () => {
    const h = makeRecord('habit', {
      title: 'Test',
      cue: 'Un geste',
      minutes: 2,
      days: [1],
      period: 'Matin',
      reminder: '',
      created: '2026-11-02',
    });
    expect(habitDue(h, '2026-11-02')).toBe(true);
    expect(habitDue(h, '2026-11-03')).toBe(false);
    expect(habitDue(h, '2026-10-26')).toBe(false);
  });
  it('ne clôture pas les occurrences futures d’une tâche récurrente', () => {
    const t = makeRecord('task', {
      title: 'Tâche',
      category: 'Studio',
      priority: 'Douce',
      due: '2026-11-02',
      repeat: 'weekly',
      reminder: '',
      doneDates: ['2026-11-02'],
      subtasks: [],
      created: '2026-11-01',
    });
    expect(taskDone(t, '2026-11-02')).toBe(true);
    expect(taskDone(t, '2026-11-09')).toBe(false);
    expect(taskDue(t, '2026-11-09')).toBe(true);
    expect(taskDue(t, '2026-11-10')).toBe(false);
  });
});
describe('Repas et courses', () => {
  it('ne remet pas en courses les contributions déjà achetées et inclut les nouveaux repas', () => {
    const records = initialRecords(),
      week = weekStart();
    records.push(
      makeRecord(
        'meal',
        { title: 'Wrap', recipeId: 'recipe-wrap', week, status: 'planned', date: '' },
        'meal-a',
      ),
    );
    records.push(
      makeRecord('shopping', {
        name: 'Poulet',
        quantity: 150,
        unit: 'g',
        category: 'Frais',
        checked: true,
        stocked: false,
        boughtAt: today(),
        sources: ['meal-a'],
        week,
      }),
    );
    expect(groceryNeeds(records, week).find((i) => i.name === 'Poulet')).toBeUndefined();
    records.push(
      makeRecord(
        'meal',
        { title: 'Wrap', recipeId: 'recipe-wrap', week, status: 'planned', date: '' },
        'meal-b',
      ),
    );
    const need = groceryNeeds(records, week).find((i) => i.name === 'Poulet');
    expect(need?.quantity).toBe(150);
    expect(need?.sources).toEqual(['meal-b']);
  });
  it('agrège les ingrédients, préserve les unités et déduit le stock', () => {
    const records = initialRecords();
    const week = weekStart();
    records.push(
      makeRecord('meal', { title: 'Wrap', recipeId: 'recipe-wrap', week, status: 'planned', date: '' }),
      makeRecord('meal', {
        title: 'Gnocchis',
        recipeId: 'recipe-gnocchi',
        week,
        status: 'planned',
        date: '',
      }),
      makeRecord('inventory', { name: 'FROMAGE', quantity: 10, unit: 'g', category: 'Frais', expires: '' }),
    );
    const needs = groceryNeeds(records, week);
    expect(needs.find((i) => i.name === 'Fromage')?.quantity).toBe(50);
    expect(needs.find((i) => i.name === 'Tomates')?.quantity).toBe(3);
    expect(needs.find((i) => i.name === 'Fromage')?.sources).toHaveLength(2);
  });
  it('ignore les repas déjà mangés et le stock périmé', () => {
    const records = initialRecords();
    const week = weekStart();
    records.push(
      makeRecord('meal', { title: 'Wrap', recipeId: 'recipe-wrap', week, status: 'eaten', date: today() }),
      makeRecord('meal', {
        title: 'Gnocchis',
        recipeId: 'recipe-gnocchi',
        week,
        status: 'planned',
        date: '',
      }),
      makeRecord('inventory', {
        name: 'Gnocchis',
        quantity: 500,
        unit: 'g',
        category: 'Frais',
        expires: '2020-01-01',
      }),
    );
    expect(groceryNeeds(records, week).find((i) => i.name === 'Poulet')).toBeUndefined();
    expect(groceryNeeds(records, week).find((i) => i.name === 'Gnocchis')?.quantity).toBe(200);
  });
});
describe('Sauvegardes', () => {
  it('effectue un aller-retour et exclut la santé par défaut', () => {
    const records = initialRecords();
    records.push(makeRecord('health', { date: today(), taken: true, time: '08:00', note: 'privé' }));
    expect(parseArchive(exportArchive(records)).records).toHaveLength(records.length - 1);
    expect(parseArchive(exportArchive(records, true)).records).toHaveLength(records.length);
  });
  it('refuse doublons, version inconnue, données et dates invalides', () => {
    const r = ofKind(initialRecords(), 'habit')[0];
    const archive = JSON.parse(exportArchive([r]));
    expect(() => parseArchive(JSON.stringify({ ...archive, version: 99 }))).toThrow();
    expect(() => parseArchive(JSON.stringify({ ...archive, records: [r, r] }))).toThrow();
    expect(() =>
      parseArchive(
        JSON.stringify({ ...archive, records: [{ ...r, data: { ...r.data, created: '2026-02-30' } }] }),
      ),
    ).toThrow();
    expect(() => parseArchive('null')).toThrow();
  });
});
