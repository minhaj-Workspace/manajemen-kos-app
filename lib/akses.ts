import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma'
import { bacaSesi, NAMA_COOKIE_SESI } from '@/lib/sesi'

// Satu tempat untuk memeriksa siapa pengguna yang menekan tombol atau mengunduh.
// Identitas SELALU diambil dari sesi, tidak pernah dari isian formulir.

export async function ambilSesi() {
  const cookieStore = await cookies()
  return bacaSesi(cookieStore.get(NAMA_COOKIE_SESI)?.value)
}

export async function wajibPengelola() {
  const sesi = await ambilSesi()
  if (!sesi || (sesi.role !== 'OWNER' && sesi.role !== 'OPERATOR')) throw new Error('Akses ditolak')
  return sesi
}

export async function wajibOwner() {
  const sesi = await ambilSesi()
  if (!sesi || sesi.role !== 'OWNER') throw new Error('Akses ditolak: hanya Owner')
  return sesi
}

export async function wajibPenghuni() {
  const sesi = await ambilSesi()
  if (!sesi || sesi.role !== 'TENANT') throw new Error('Akses ditolak')
  return sesi
}

// Data penghuni milik akun yang sedang login
export async function penghuniSaya() {
  const sesi = await wajibPenghuni()
  const penghuni = await prisma.penghuni.findUnique({ where: { userId: sesi.id } })
  if (!penghuni) throw new Error('Akses ditolak')
  return penghuni
}
