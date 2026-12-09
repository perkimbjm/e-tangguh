import { type AnyPgColumn, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { baseColumns, multiPolygon4326 } from './_types';
import { regionLevelEnum } from './enums';

export const regions = pgTable(
  'regions',
  {
    ...baseColumns(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    level: regionLevelEnum('level').notNull(),
    parentId: uuid('parent_id').references((): AnyPgColumn => regions.id),
    geom: multiPolygon4326('geom'),
  },
  (t) => [
    index('regions_geom_gist').using('gist', t.geom),
    index('regions_name_trgm').using('gin', t.name.op('gin_trgm_ops')),
    index('regions_parent_idx').on(t.parentId),
  ],
);
