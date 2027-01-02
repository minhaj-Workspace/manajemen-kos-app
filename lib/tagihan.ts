import type { Prisma, StatusInvoice } from '@prisma/client'
import { prisma } from '@/lib/prisma'

// Satu sumber kebenaran untuk aturan tagihan per bulan & Diskon Sewa.

export const KUNCI_DISKON_MULAI_BULAN = 'diskon_mulai_bulan'
export const DISKON_MULAI_BULAN_BAWAAN = 2

// Status tagihan yang masih dianggap aktif / perlu ditindaklanjuti
export const STATUS_INVOICE_AKTIF: StatusInvoice[] = ['BELUM_LUNAS', 'MENUNGGU_VERIFIKASI']

export function bacaBulanMulaiDiskon(nilai?: string | null): number {
  const angka = parseInt(String(nilai ?? '').trim(), 10)
  if (!Number.isFinite(angka) || angka < 1) return DISKON_MULAI_BULAN_BAWAAN
  return Math.min(angka, 60)
}

export async function ambilBulanMulaiDiskon(
  db: Pick<Prisma.TransactionClient, 'setting'> | typeof prisma = prisma
): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: KUNCI_DISKON_MULAI_BULAN } })
  return bacaBulanMulaiDiskon(row?.value)
}

// Tambah bulan tanpa melompat ke bulan berikutnya (mis. 31 Jan + 1 bln -> 28/29 Feb)
// Dihitung menurut kalender WITA, supaya hasilnya sama di laptop maupun di server Vercel (UTC).
export function tambahBulanAman(tanggal: Date, tambah: number): Date {
  const SELISIH_WITA = 8 * 60 * 60 * 1000
  const hasil = new Date(tanggal.getTime() + SELISIH_WITA)
  const hariAsli = hasil.getUTCDate()
  hasil.setUTCDate(1)
  hasil.setUTCMonth(hasil.getUTCMonth() + tambah)
  const hariMaks = new Date(Date.UTC(hasil.getUTCFullYear(), hasil.getUTCMonth() + 1, 0)).getUTCDate()
  hasil.setUTCDate(Math.min(hariAsli, hariMaks))
  return new Date(hasil.getTime() - SELISIH_WITA)
}

// Baca tanggal dari input <input type="date"> (format YYYY-MM-DD) dalam zona WITA (UTC+8)
export function parseTanggalInput(raw: string | null | undefined): Date | null {
  const teks = String(raw ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(teks)) return null
  const tanggal = new Date(`${teks}T00:00:00+08:00`)
  if (Number.isNaN(tanggal.getTime())) return null
  return tanggal
}

// Format tanggal untuk defaultValue <input type="date"> sesuai WITA (UTC+8)
export function formatTanggalInput(tanggal: Date): string {
  const bagian = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(tanggal)
  const ambil = (tipe: string) => bagian.find((p) => p.type === tipe)?.value ?? ''
  return `${ambil('year')}-${ambil('month')}-${ambil('day')}`
}

export function hitungTagihanBulan({
  harga,
  hargaTertib,
  bulanKe,
  mulaiDiskon,
  kenaPelanggaran = false,
}: {
  harga: number
  hargaTertib: number | null | undefined
  bulanKe: number
  mulaiDiskon: number
  kenaPelanggaran?: boolean
}) {
  const adaHargaDiskon = typeof hargaTertib === 'number' && hargaTertib > 0
  if (kenaPelanggaran) {
    return {
      jumlah: harga,
      pakaiDiskon: false,
      keterangan: `Sewa bulan ke-${bulanKe} (Harga normal - pelanggaran)`,
    }
  }
  if (adaHargaDiskon && bulanKe >= mulaiDiskon) {
    return {
      jumlah: hargaTertib,
      pakaiDiskon: true,
      keterangan: `Sewa bulan ke-${bulanKe} (Diskon sewa)`,
    }
  }
  return {
    jumlah: harga,
    pakaiDiskon: false,
    keterangan: `Sewa bulan ke-${bulanKe} (Harga normal)`,
  }
}

// Hitung urutan bulan awal saat perpanjangan kontrak di kamar yang sama.
// Hanya melanjutkan kontrak AKTIF/PENDING milik penghuni di kamar tersebut (reset ke 1 setelah check-out).
export async function hitungBulanAwalPerpanjangan(
  tx: Prisma.TransactionClient,
  penghuniId: number,
  kamarId: number
): Promise<number> {
  const kontrakBerjalan = await tx.kontrak.findMany({
    where: {
      penghuniId,
      kamarId,
      status: { in: ['AKTIF', 'PENDING'] },
    },
    select: { id: true, durasiBulan: true },
  })

  if (kontrakBerjalan.length === 0) return 1

  const idKontrak = kontrakBerjalan.map((k) => k.id)
  const maxInvoice = await tx.invoice.aggregate({
    where: {
      kontrakId: { in: idKontrak },
      status: { not: 'DIBATALKAN' },
      bulanKe: { not: null },
    },
    _max: { bulanKe: true },
  })

  if (maxInvoice._max.bulanKe && maxInvoice._max.bulanKe > 0) {
    return maxInvoice._max.bulanKe + 1
  }

  // Fallback untuk kontrak lama yang dibuat sebelum kolom bulanKe ada
  const totalDurasi = kontrakBerjalan.reduce((acc, k) => acc + Math.max(0, k.durasiBulan), 0)
  return totalDurasi + 1
}

export async function buatTagihanPerBulan(
  tx: Prisma.TransactionClient,
  params: {
    kamarId: number
    harga: number
    hargaTertib: number | null | undefined
    penghuniId: number
    kontrakId: number
    tanggalMulai: Date
    durasiBulan: number
    bulanAwal?: number
    mulaiDiskon: number
    jatuhTempoPertama?: Date
    statusAwal?: StatusInvoice
    metodePembayaran?: string | null
    tanggalBayar?: Date | null
  }
) {
  const {
    kamarId,
    harga,
    hargaTertib,
    penghuniId,
    kontrakId,
    tanggalMulai,
    durasiBulan,
    bulanAwal = 1,
    mulaiDiskon,
    jatuhTempoPertama,
    statusAwal = 'BELUM_LUNAS',
    metodePembayaran = null,
    tanggalBayar = null,
  } = params

  const daftar: Prisma.InvoiceCreateManyInput[] = []
  for (let i = 0; i < durasiBulan; i++) {
    const bulanKe = bulanAwal + i
    const periodeBulan = tambahBulanAman(tanggalMulai, i)
    const jatuhTempo = i === 0 && jatuhTempoPertama ? jatuhTempoPertama : periodeBulan
    const hasil = hitungTagihanBulan({
      harga,
      hargaTertib,
      bulanKe,
      mulaiDiskon,
      kenaPelanggaran: false,
    })

    daftar.push({
      kamarId,
      penghuniId,
      kontrakId,
      jumlah: hasil.jumlah,
      jatuhTempo,
      periodeBulan,
      bulanKe,
      kenaPelanggaran: false,
      keterangan: hasil.keterangan,
      status: statusAwal,
      metodePembayaran,
      tanggalBayar,
    })
  }

  await tx.invoice.createMany({ data: daftar })
  return daftar
}

// Tampilkan tanggal menurut WITA
export function formatTanggal(tanggal: Date, bulan: 'short' | 'long' = 'long'): string {
  return tanggal.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: bulan,
    year: 'numeric',
  })
}

// Tagihan yang boleh dilihat dan dibayar penghuni: miliknya sendiri, plus tagihan
// teman sekamar yang masih tinggal di sana. Tagihan penghuni lama kamar itu tidak ikut.
export function filterTagihanPenghuni(penghuni: {
  id: number
  kamarId: number | null
}): Prisma.InvoiceWhereInput {
  if (!penghuni.kamarId) return { penghuniId: penghuni.id }
  return {
    OR: [
      { penghuniId: penghuni.id },
      { penghuni: { kamarId: penghuni.kamarId } },
      { penghuniId: null, kamarId: penghuni.kamarId },
    ],
  }
}
