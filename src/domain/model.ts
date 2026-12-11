import { z } from 'zod';

export const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, 'Date invalide');
const short = z.string().trim().min(1).max(160);
const time = z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]);
export const unitSchema = z.enum(['g', 'ml', 'pièce']);
export const ingredientSchema = z.object({
  name: short,
  quantity: z.number().positive().max(100000),
  unit: unitSchema,
  category: z.enum(['Frais', 'Épicerie', 'Surgelés', 'Maison']),
});
export const payloads = {
  habit: z.object({
    title: short,
    cue: z.string().max(180),
    minutes: z.number().int().min(1).max(120),
    period: z.enum(['Matin', 'Journée', 'Soir']),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    reminder: time,
    created: daySchema,
  }),
  check: z.object({ habitId: z.string().max(100), date: daySchema, done: z.boolean() }),
  task: z.object({
    title: short,
    category: z.enum(['Studio', 'Études', 'Personnel', 'Basket']),
    priority: z.enum(['Douce', 'Normale', 'Haute']),
    due: z.union([daySchema, z.literal('')]),
    repeat: z.enum(['none', 'daily', 'weekly']),
    reminder: time,
    doneDates: z.array(daySchema).max(3000),
    subtasks: z
      .array(
        z.object({
          id: z.string().max(100),
          title: short,
          done: z.boolean(),
          doneDates: z.array(daySchema).max(3000).optional(),
        }),
      )
      .max(30),
    created: daySchema,
  }),
  recipe: z.object({
    title: short,
    minutes: z.number().int().min(1).max(240),
    method: z.enum(['Air fryer', 'Poêle', 'Casserole', 'Sans cuisson']),
    ingredients: z.array(ingredientSchema).min(1).max(40),
    steps: z.array(z.string().min(1).max(800)).min(1).max(20),
    favorite: z.boolean(),
    cost: z.enum(['€', '€€']),
    color: z.enum(['peach', 'sage', 'lavender', 'sand']),
  }),
  meal: z.object({
    recipeId: z.string().max(100),
    title: short,
    week: daySchema,
    status: z.enum(['planned', 'eaten', 'outside']),
    date: z.union([daySchema, z.literal('')]),
  }),
  shopping: z.object({
    ...ingredientSchema.shape,
    checked: z.boolean(),
    stocked: z.boolean().optional(),
    boughtAt: z.union([daySchema, z.literal('')]),
    sources: z.array(z.string().max(100)).max(100),
    week: z.union([daySchema, z.literal('')]),
  }),
  inventory: z.object({ ...ingredientSchema.shape, expires: z.union([daySchema, z.literal('')]) }),
  wellbeing: z.object({
    date: daySchema,
    mood: z.number().int().min(1).max(5),
    activities: z.array(z.enum(['Basket', 'Marche', 'Amis', 'Repos', 'Études'])).max(5),
    win: z.string().max(500),
    note: z.string().max(2000),
  }),
  health: z.object({ date: daySchema, taken: z.boolean(), time, note: z.string().max(500) }),
};
export type Kind = keyof typeof payloads;
export type Payload<K extends Kind> = z.infer<(typeof payloads)[K]>;
export type Ingredient = z.infer<typeof ingredientSchema>;
export type FlowRecord<K extends Kind = Kind> = K extends Kind
  ? { id: string; kind: K; data: Payload<K>; revision: number; updatedAt: string; deleted: boolean }
  : never;
export const idSchema = z.string().regex(/^[a-zA-Z0-9:_-]{1,160}$/);
const meta = {
  id: idSchema,
  revision: z.number().int().nonnegative(),
  updatedAt: z.string().datetime({ offset: true }),
  deleted: z.boolean(),
};
export const recordSchema = z
  .discriminatedUnion('kind', [
    z.object({ ...meta, kind: z.literal('habit'), data: payloads.habit }),
    z.object({ ...meta, kind: z.literal('check'), data: payloads.check }),
    z.object({ ...meta, kind: z.literal('task'), data: payloads.task }),
    z.object({ ...meta, kind: z.literal('recipe'), data: payloads.recipe }),
    z.object({ ...meta, kind: z.literal('meal'), data: payloads.meal }),
    z.object({ ...meta, kind: z.literal('shopping'), data: payloads.shopping }),
    z.object({ ...meta, kind: z.literal('inventory'), data: payloads.inventory }),
    z.object({ ...meta, kind: z.literal('wellbeing'), data: payloads.wellbeing }),
    z.object({ ...meta, kind: z.literal('health'), data: payloads.health }),
  ])
  .refine((r) => r.kind === 'check' || r.id.length <= 100, 'Identifiant trop long.')
  .refine(
    (r) => new TextEncoder().encode(JSON.stringify(r.data)).length <= 32768,
    'Cet élément contient trop de texte (32 Kio maximum).',
  );
export function makeRecord<K extends Kind>(
  kind: K,
  data: Payload<K>,
  id: string = crypto.randomUUID(),
): FlowRecord<K> {
  return recordSchema.parse({
    id,
    kind,
    data,
    revision: 0,
    updatedAt: new Date().toISOString(),
    deleted: false,
  }) as FlowRecord<K>;
}
export function ofKind<K extends Kind>(records: FlowRecord[], kind: K): FlowRecord<K>[] {
  return records.filter((r) => r.kind === kind && !r.deleted) as FlowRecord<K>[];
}
export const sharePermissions = ['recipes', 'meals', 'shopping', 'tasks', 'messages', 'progress'] as const;
export type SharePermission = (typeof sharePermissions)[number];
export const shareLabels: Record<SharePermission, string> = {
  recipes: 'Proposer des recettes',
  meals: 'Proposer des repas',
  shopping: 'Courses partagées',
  tasks: 'Proposer des tâches',
  messages: 'Messages et encouragements',
  progress: 'Voir un bilan choisi',
};
