-- Nilai sel mentah tidak lagi disimpan sebagai jsonb terbuka; berkas yang belum dikonfirmasi
-- dibatalkan karena datanya tidak dapat dipindahkan ke payload_enc tanpa kunci aplikasi.
UPDATE "import_batches" SET "status" = 'dibatalkan' WHERE "status" = 'divalidasi';--> statement-breakpoint
ALTER TABLE "import_rows" DROP COLUMN "raw";--> statement-breakpoint
ALTER TABLE "import_rows" DROP COLUMN "normalized";
