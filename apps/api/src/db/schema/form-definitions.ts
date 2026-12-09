import { date, jsonb, pgTable, smallint, text, unique } from 'drizzle-orm/pg-core';
import { baseColumns } from './_types';

/** Definisi formulir berversi yang merujuk regulasi sumbernya (Prinsip VII). */
export const formDefinitions = pgTable(
  'form_definitions',
  {
    ...baseColumns(),
    formCode: text('form_code').notNull(),
    version: smallint('version').notNull(),
    regulationRef: text('regulation_ref').notNull(),
    title: text('title').notNull(),
    layout: jsonb('layout').notNull(),
    effectiveFrom: date('effective_from').notNull(),
  },
  (t) => [unique('form_definitions_code_version_uq').on(t.formCode, t.version)],
);
