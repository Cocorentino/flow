import { z } from 'zod';
import { addDays, today, weekday, weekStart } from './dates';
import { type FlowRecord, type Ingredient, type Payload, makeRecord, ofKind, recordSchema } from './model';

export const habitDue = (r: FlowRecord<'habit'>, date = today()) =>
  !r.deleted && r.data.created <= date && r.data.days.includes(weekday(date));
export const habitDone = (records: FlowRecord[], id: string, date = today()) =>
  ofKind(records, 'check').some((c) => c.data.habitId === id && c.data.date === date && c.data.done);
export const taskDone = (r: FlowRecord<'task'>, date = today()) =>
  r.data.repeat === 'none' ? r.data.doneDates.length > 0 : r.data.doneDates.includes(date);
type Subtask = Payload<'task'>['subtasks'][number];
export function subtaskDates(task: FlowRecord<'task'>, step: Subtask): string[] {
  // Version 1.0 only retained a boolean. Its last recorded edit is the only known day.
  return step.doneDates ?? (step.done ? [today(new Date(task.updatedAt))] : []);
}
export function subtaskDone(task: FlowRecord<'task'>, step: Subtask, date = today()) {
  return task.data.repeat === 'none' ? step.done : subtaskDates(task, step).includes(date);
}
export function normalizeTaskSteps(task: FlowRecord<'task'>): FlowRecord<'task'> {
  if (task.data.repeat === 'none') return task;
  return {
    ...task,
    data: {
      ...task.data,
      subtasks: task.data.subtasks.map((step) => ({
        ...step,
        done: false,
        doneDates: subtaskDates(task, step),
      })),
    },
  };
}
export function toggleSubtask(task: FlowRecord<'task'>, id: string, date = today()): FlowRecord<'task'> {
  const normalized = normalizeTaskSteps(task);
  return {
    ...normalized,
    data: {
      ...normalized.data,
      subtasks: normalized.data.subtasks.map((step) => {
        if (step.id !== id) return step;
        if (task.data.repeat === 'none') return { ...step, done: !step.done };
        const dates = step.doneDates ?? [];
        return {
          ...step,
          doneDates: dates.includes(date) ? dates.filter((d) => d !== date) : [...dates, date],
        };
      }),
    },
  };
}
export function taskDue(r: FlowRecord<'task'>, date = today()) {
  if (r.deleted || r.data.created > date) return false;
  if (r.data.repeat === 'none') return !r.data.due || r.data.due <= date;
  const start = r.data.due || r.data.created;
  return date >= start && (r.data.repeat === 'daily' || weekday(start) === weekday(date));
}
export function progress(records: FlowRecord[], date = today()) {
  const habits = ofKind(records, 'habit').filter((r) => habitDue(r, date));
  const done = habits.filter((r) => habitDone(records, r.id, date)).length;
  return {
    total: habits.length,
    done,
    percent: habits.length ? Math.round((done / habits.length) * 100) : 0,
  };
}
export function normalizeName(name: string) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}
export const ingredientKey = (i: Pick<Ingredient, 'name' | 'unit'>) => `${normalizeName(i.name)}|${i.unit}`;
export function groceryNeeds(
  records: FlowRecord[],
  week = weekStart(),
  useInventory = true,
): (Ingredient & { sources: string[] })[] {
  const recipes = ofKind(records, 'recipe');
  const grouped = new Map<string, Ingredient & { sources: string[] }>();
  for (const meal of ofKind(records, 'meal').filter(
    (m) => m.data.week === week && m.data.status === 'planned',
  )) {
    for (const item of recipes.find((r) => r.id === meal.data.recipeId)?.data.ingredients ?? []) {
      const purchased = ofKind(records, 'shopping').some(
        (g) =>
          g.data.checked &&
          !g.data.stocked &&
          g.data.week === week &&
          ingredientKey(g.data) === ingredientKey(item) &&
          g.data.sources.includes(meal.id),
      );
      if (purchased) continue;
      const key = ingredientKey(item),
        previous = grouped.get(key);
      grouped.set(key, {
        ...item,
        quantity: (previous?.quantity ?? 0) + item.quantity,
        sources: [...(previous?.sources ?? []), meal.id],
      });
    }
  }
  if (useInventory)
    for (const item of ofKind(records, 'inventory')) {
      if (item.data.expires && item.data.expires < today()) continue;
      const need = grouped.get(ingredientKey(item.data));
      if (need) need.quantity = Math.max(0, need.quantity - item.data.quantity);
    }
  return [...grouped.values()]
    .filter((i) => i.quantity > 0)
    .map((i) => ({ ...i, quantity: Math.round(i.quantity * 100) / 100 }));
}
export function recipeMatch(recipe: FlowRecord<'recipe'>, records: FlowRecord[]) {
  const stock = ofKind(records, 'inventory').filter((r) => !r.data.expires || r.data.expires >= today());
  return recipe.data.ingredients.filter(
    (i) =>
      stock
        .filter((s) => ingredientKey(s.data) === ingredientKey(i))
        .reduce((n, s) => n + s.data.quantity, 0) >= i.quantity,
  ).length;
}
export const archiveSchema = z.object({
  app: z.union([z.literal('flow'), z.literal('maribor-flow')]),
  version: z.literal(1),
  exportedAt: z.string().datetime(),
  records: z.array(recordSchema).max(20000),
});
export function parseArchive(text: string) {
  if (text.length > 10_000_000) throw new Error('Fichier trop volumineux (10 Mo maximum).');
  const archive = archiveSchema.parse(JSON.parse(text));
  if (new Set(archive.records.map((r) => r.id)).size !== archive.records.length)
    throw new Error('Identifiants dupliqués dans la sauvegarde.');
  return archive;
}
export function exportArchive(records: FlowRecord[], includePrivate = false) {
  return JSON.stringify(
    {
      app: 'flow',
      version: 1,
      exportedAt: new Date().toISOString(),
      records: records.filter((r) => includePrivate || !['health', 'wellbeing'].includes(r.kind)),
    },
    null,
    2,
  );
}
export function initialRecords(): FlowRecord[] {
  const date = today();
  const habits = [
    ['Dents du matin', 'Juste prendre la brosse à dents.', 2, 'Matin', '08:30'],
    ['Un petit-déjeuner', 'Sortir un bol, le reste suivra.', 10, 'Matin', '09:00'],
    ['Prendre une douche', 'Préparer une serviette.', 8, 'Matin', ''],
    ['Cinq minutes de rangement', 'Ranger une seule surface.', 5, 'Journée', ''],
    ['Faire la vaisselle', 'Commencer par un verre.', 5, 'Soir', ''],
    ['Cuisine & air fryer', 'Laisser refroidir, puis nettoyer le panier.', 5, 'Soir', ''],
    ['Dents du soir', 'Poser la brosse à portée de main.', 2, 'Soir', '22:30'],
  ].map(([title, cue, minutes, period, reminder], i) =>
    makeRecord(
      'habit',
      {
        title: String(title),
        cue: String(cue),
        minutes: Number(minutes),
        period: period as 'Matin' | 'Journée' | 'Soir',
        days: [0, 1, 2, 3, 4, 5, 6],
        reminder: String(reminder),
        created: date,
      },
      `starter-habit-${i}`,
    ),
  );
  const i = (
    name: string,
    quantity: number,
    unit: Ingredient['unit'],
    category: Ingredient['category'] = 'Frais',
  ): Ingredient => ({ name, quantity, unit, category });
  const recipes: FlowRecord<'recipe'>[] = [
    makeRecord(
      'recipe',
      {
        title: 'Wrap poulet & fromage',
        minutes: 15,
        method: 'Poêle',
        ingredients: [
          i('Poulet', 150, 'g'),
          i('Wraps', 2, 'pièce', 'Épicerie'),
          i('Fromage', 30, 'g'),
          i('Tomates', 1, 'pièce'),
        ],
        steps: [
          'Couper le poulet en petits morceaux. Faire revenir à la poêle jusqu’à cuisson complète.',
          'Couper la tomate et garnir les wraps avec le poulet et le fromage.',
          'Replier et faire dorer doucement chaque face.',
        ],
        favorite: true,
        cost: '€',
        color: 'peach',
      },
      'recipe-wrap',
    ),
    makeRecord(
      'recipe',
      {
        title: 'Gnocchis dorés à la tomate',
        minutes: 15,
        method: 'Poêle',
        ingredients: [i('Gnocchis', 200, 'g'), i('Tomates', 2, 'pièce'), i('Fromage', 30, 'g')],
        steps: [
          'Faire dorer les gnocchis dans une poêle légèrement huilée.',
          'Ajouter les tomates coupées et une cuillère d’eau. Laisser mijoter.',
          'Terminer avec le fromage.',
        ],
        favorite: true,
        cost: '€',
        color: 'sage',
      },
      'recipe-gnocchi',
    ),
    makeRecord(
      'recipe',
      {
        title: 'Tenders & frites au air fryer',
        minutes: 20,
        method: 'Air fryer',
        ingredients: [
          i('Tenders', 150, 'g', 'Surgelés'),
          i('Frites', 200, 'g', 'Surgelés'),
          i('Tomates', 1, 'pièce'),
        ],
        steps: [
          'Suivre les températures et durées indiquées sur les emballages, adaptées à votre appareil.',
          'Cuire en une couche et remuer à mi-cuisson. Faire plusieurs fournées si nécessaire.',
          'Vérifier la cuisson complète du poulet et servir avec la tomate coupée.',
        ],
        favorite: false,
        cost: '€€',
        color: 'sand',
      },
      'recipe-tenders',
    ),
    makeRecord(
      'recipe',
      {
        title: 'Pâtes tomate & fromage',
        minutes: 15,
        method: 'Casserole',
        ingredients: [
          i('Pâtes', 100, 'g', 'Épicerie'),
          i('Tomates', 2, 'pièce'),
          i('Oignons', 0.5, 'pièce'),
          i('Fromage', 30, 'g'),
        ],
        steps: [
          'Cuire les pâtes selon le paquet.',
          'Faire revenir l’oignon puis les tomates coupées dans une autre poêle.',
          'Mélanger avec un peu d’eau des pâtes et ajouter le fromage.',
        ],
        favorite: false,
        cost: '€',
        color: 'peach',
      },
      'recipe-pasta',
    ),
    makeRecord(
      'recipe',
      {
        title: 'Riz poulet & poivron',
        minutes: 25,
        method: 'Poêle',
        ingredients: [
          i('Riz', 80, 'g', 'Épicerie'),
          i('Poulet', 150, 'g'),
          i('Poivrons', 1, 'pièce'),
          i('Oignons', 0.5, 'pièce'),
        ],
        steps: [
          'Lancer le riz dans une casserole selon le paquet.',
          'Couper le poulet, l’oignon et le poivron en petits morceaux.',
          'Faire revenir à la poêle jusqu’à cuisson complète du poulet. Servir sur le riz.',
        ],
        favorite: false,
        cost: '€',
        color: 'lavender',
      },
      'recipe-rice',
    ),
    makeRecord(
      'recipe',
      {
        title: 'Croque express',
        minutes: 10,
        method: 'Poêle',
        ingredients: [
          i('Pain de mie', 2, 'pièce', 'Épicerie'),
          i('Fromage', 40, 'g'),
          i('Tomates', 1, 'pièce'),
        ],
        steps: [
          'Garnir deux tranches de pain avec le fromage et des rondelles de tomate.',
          'Faire dorer à feu doux sur chaque face, jusqu’à ce que le fromage soit fondu.',
        ],
        favorite: false,
        cost: '€',
        color: 'sand',
      },
      'recipe-croque',
    ),
  ];
  return [
    ...habits,
    ...recipes,
    makeRecord(
      'task',
      {
        title: 'Prévoir 4 repas pour la semaine',
        category: 'Personnel',
        priority: 'Douce',
        due: addDays(weekStart(date), 6),
        repeat: 'weekly',
        reminder: '18:00',
        doneDates: [],
        subtasks: [],
        created: date,
      },
      'starter-task-plan',
    ),
  ];
}
