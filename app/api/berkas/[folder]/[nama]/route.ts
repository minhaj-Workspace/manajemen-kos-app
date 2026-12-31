import { prisma } from '@/lib/prisma'
import { ambilSesi } from '@/lib/akses'
import { ambilBerkas, JENIS_BERKAS } from '@/lib/berkas'

// Penghuni hanya boleh membuka berkas miliknya sendiri (atau bukti bayar kamarnya)
async function milikPenghuni(userId: number, alamatBerkas: string) {
  const penghuni = await prisma.penghuni.findUnique({ where: { userId } })
  if (!penghuni) return false
  if (penghuni.fotoKtp === alamatBerkas) return true

  const tagihan = await prisma.invoice.findFirst({
    where: {
      buktiBayarUrl: alamatBerkas,
      OR: [{ penghuniId: penghuni.id }, ...(penghuni.kamarId ? [{ kamarId: penghuni.kamarId }] : [])],
    },
  })
  if (tagihan) return true

  const pengajuan = await prisma.persetujuanBerkas.findFirst({
    where: { penghuniId: penghuni.id, fotoKtpBaru: alamatBerkas },
  })
  return Boolean(pengajuan)
}

export async function GET(_req: Request, { params }: { params: Promise<{ folder: string; nama: string }> }) {
  const { folder, nama } = await params
  // Foto kamar tampil di halaman umum; berkas lain wajib login
  const sesi = folder === 'kamar' ? null : await ambilSesi()
  if (folder !== 'kamar' && !sesi) return new Response('Akses ditolak', { status: 401 })

  const cocok = nama.match(/^[0-9a-f-]{36}\.([a-z]+)$/)
  if (!['ktp', 'bukti', 'kamar'].includes(folder) || !cocok || !JENIS_BERKAS[cocok[1]]) {
    return new Response('Berkas tidak ditemukan', { status: 404 })
  }

  // KTP dan bukti bayar hanya untuk pengelola dan pemiliknya
  const pengelola = sesi?.role === 'OWNER' || sesi?.role === 'OPERATOR'
  if (sesi && !pengelola && !(await milikPenghuni(sesi.id, `/api/berkas/${folder}/${nama}`))) {
    return new Response('Akses ditolak', { status: 403 })
  }

  const hasil = await ambilBerkas(`${folder}/${nama}`)
  if (!hasil.ok) return new Response('Berkas tidak ditemukan', { status: 404 })

  return new Response(hasil.body, {
    headers: {
      'Content-Type': JENIS_BERKAS[cocok[1]],
      'Cache-Control': folder === 'kamar' ? 'public, max-age=86400' : 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
