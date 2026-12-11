import { writeFileSync } from 'node:fs';
import { z } from 'zod';
import { payloads } from '../src/domain/model.ts';
const schemas = Object.fromEntries(
  Object.entries(payloads)
    .filter(([kind]) => kind !== 'health')
    .map(([kind, schema]) => [kind, z.toJSONSchema(schema, { unrepresentable: 'any' })]),
);
// Date refinements are represented explicitly for the server validator.
function fix(value: unknown): void {
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if (o.pattern === '^\\d{4}-\\d{2}-\\d{2}$') o.format = 'date';
    for (const v of Object.values(o)) fix(v);
  }
}
fix(schemas);
writeFileSync('supabase/payload-schemas.json', JSON.stringify(schemas, null, 2));
writeFileSync(
  'supabase/migrations/004_payload_schemas_v11.sql',
  Object.entries(schemas)
    .map(
      ([kind, schema]) =>
        `insert into public.payload_schemas(kind,schema) values ('${kind}', '${JSON.stringify(schema).replaceAll("'", "''")}'::jsonb) on conflict(kind) do update set schema=excluded.schema;`,
    )
    .join('\n') + '\n',
);
