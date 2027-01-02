-- Langkah 2.2: booking, tagihan per bulan, diskon sewa, dan pembatalan rapi.
-- Skrip ini HANYA MENAMBAH nilai enum dan kolom baru. Data lama tidak dihapus atau diubah.
-- Jalankan satu kali di Supabase SQL Editor.

ALTER TYPE "StatusKontrak" ADD VALUE IF NOT EXISTS 'DIBATALKAN';
ALTER TYPE "StatusInvoice" ADD VALUE IF NOT EXISTS 'DIBATALKAN';

ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "periodeBulan" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "bulanKe" INTEGER;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "kenaPelanggaran" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "keterangan" TEXT;
