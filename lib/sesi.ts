import { createHmac, timingSafeEqual } from 'node:crypto'
import { prisma } from '@/lib/prisma'

// Cookie sesi bertanda tangan: isinya tidak bisa diubah tanpa SESSION_SECRET.
export const NAMA_COOKIE_SESI = 'sesi'
export const UMUR_SESI_DETIK = 60 * 60 * 24 * 7 // 7 hari

function ambilRahasia() {
  const rahasia = process.env.SESSION_SECRET
  if (!rahasia || rahasia.length < 32) {
    throw new Error('SESSION_SECRET belum diisi atau kurang dari 32 karakter')
  }
  return rahasia
}

function tandaTangan(data: string) {
  return createHmac('sha256', ambilRahasia()).update(data).digest('base64url')
}

function samaPersis(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

// Berubah saat kata sandi diganti, sehingga sesi lama otomatis tidak berlaku
function sidikSandi(passwordHash: string) {
  return tandaTangan(`sandi:${passwordHash}`)
}

export function buatTokenSesi(user: { id: number; password: string }) {
  const isi = Buffer.from(
    JSON.stringify({
      id: user.id,
      sandi: sidikSandi(user.password),
      habis: Math.floor(Date.now() / 1000) + UMUR_SESI_DETIK,
    })
  ).toString('base64url')

  return `${isi}.${tandaTangan(isi)}`
}

// Mengembalikan pengguna yang sah, atau null. Peran selalu dibaca dari database.
export async function bacaSesi(token: string | undefined) {
  if (!token) return null

  const [isi, tanda, sisa] = token.split('.')
  if (!isi || !tanda || sisa !== undefined) return null
  if (!samaPersis(tanda, tandaTangan(isi))) return null

  const data = JSON.parse(Buffer.from(isi, 'base64url').toString('utf8'))
  if (data.habis < Date.now() / 1000) return null

  const user = await prisma.user.findUnique({
    where: { id: data.id },
    select: { id: true, role: true, password: true },
  })
  if (!user || !samaPersis(data.sandi, sidikSandi(user.password))) return null

  return { id: user.id, role: user.role }
}