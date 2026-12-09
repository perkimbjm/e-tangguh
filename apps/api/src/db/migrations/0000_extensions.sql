-- Ekstensi wajib (konstitusi: PostgreSQL + PostGIS; pg_trgm untuk pencarian nama; citext untuk email).
CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS citext;
