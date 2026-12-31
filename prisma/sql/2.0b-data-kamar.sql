-- Langkah 2.0b: data kamar. Hanya MENAMBAH, tidak menghapus atau mengubah data lama.
ALTER TYPE "StatusKamar" ADD VALUE IF NOT EXISTS 'PERBAIKAN';
ALTER TYPE "StatusKamar" ADD VALUE IF NOT EXISTS 'SEGERA';
ALTER TABLE "Kamar" ADD COLUMN IF NOT EXISTS "fasilitas" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Kamar" ADD COLUMN IF NOT EXISTS "foto" TEXT;
