// Foto KTP dan bukti bayar disimpan di wadah TERTUTUP Supabase Storage.
// Database hanya menyimpan alamat /api/berkas/..., yang memeriksa siapa yang membukanya.
import { randomUUID } from 'crypto'

const WADAH = 'berkas-rahasia'

export const JENIS_BERKAS: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
}

function alamat(jalur: string) {
  const url = process.env.SUPABASE_URL
  const kunci = process.env.SUPABASE_SECRET_KEY
  if (!url || !kunci) throw new Error('SUPABASE_URL atau SUPABASE_SECRET_KEY belum diisi')
  return {
    url: `${new URL(url).origin}/storage/v1/object/${WADAH}/${jalur}`,
    headers: { apikey: kunci, Authorization: `Bearer ${kunci}` },
  }
}

export async function simpanBerkas(file: File, folder: 'ktp' | 'bukti' | 'kamar') {
  const akhiran = Object.keys(JENIS_BERKAS).find((k) => JENIS_BERKAS[k] === file.type)
  if (!akhiran) throw new Error(`Jenis berkas tidak didukung: ${file.type}`)

  const jalur = `${folder}/${randomUUID()}.${akhiran}`
  const { url, headers } = alamat(jalur)
  const hasil = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': file.type },
    body: await file.arrayBuffer(),
  })
  if (!hasil.ok) throw new Error(`Gagal menyimpan berkas (${hasil.status}): ${await hasil.text()}`)
  return `/api/berkas/${jalur}`
}

export async function ambilBerkas(jalur: string) {
  const { url, headers } = alamat(jalur)
  return fetch(url, { headers, cache: 'no-store' })
}
