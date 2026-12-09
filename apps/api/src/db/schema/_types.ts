import { customType, timestamp, uuid } from 'drizzle-orm/pg-core';

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

export const citext = customType<{ data: string }>({
  dataType: () => 'citext',
});

/** Geometri MultiPolygon EPSG:4326 (disimpan dan dibaca sebagai WKT/EWKB lewat SQL mentah). */
export const multiPolygon4326 = customType<{ data: string }>({
  dataType: () => 'geometry(MultiPolygon,4326)',
});

/** Titik geography(Point,4326) (dibaca/ditulis sebagai WKT/EWKB lewat SQL mentah). */
export const geographyPoint4326 = customType<{ data: string }>({
  dataType: () => 'geography(Point,4326)',
});

/** Kolom standar: id, created_at, updated_at, created_by. */
export const baseColumns = () => ({
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  createdBy: uuid('created_by'),
});
