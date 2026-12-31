// Membaca isian formulir kamar (dipakai halaman Tambah dan Edit).
import { simpanBerkas } from '@/lib/berkas'
import { STATUS_KAMAR, type KodeStatus } from '@/lib/kamar'

const angka = (formData: FormData, nama: string) =>
  parseInt(String(formData.get(nama) || '').replace(/[^0-9]/g, ''), 10) || 0

export function bacaIsianKamar(formData: FormData) {
  const status = String(formData.get('status') || 'TERSEDIA').toUpperCase()

  // Centang + ketikan "fasilitas lain" (dipisah koma), tanpa nama ganda
  const semua = [
    ...formData.getAll('fasilitas').map(String),
    ...String(formData.get('fasilitasLain') || '').split(','),
  ]
  const fasilitas = new Map<string, string>()
  for (const item of semua) {
    const nama = item.trim().slice(0, 40)
    if (nama && !fasilitas.has(nama.toLowerCase())) fasilitas.set(nama.toLowerCase(), nama)
  }

  return {
    nomorKamar: String(formData.get('nomorKamar') || '').trim(),
    tipe: String(formData.get('tipe') || '').trim() || 'Standar',
    harga: angka(formData, 'harga'),
    hargaTertib: angka(formData, 'hargaTertib'),
    hargaHarian: angka(formData, 'hargaHarian'),
    status: (status in STATUS_KAMAR ? status : 'TERSEDIA') as KodeStatus,
    fasilitas: [...fasilitas.values()],
  }
}

// Mengembalikan alamat foto baru, atau undefined jika tidak ada foto yang dipilih
export async function simpanFotoKamar(formData: FormData) {
  const foto = formData.get('foto')
  if (!(foto instanceof File) || foto.size === 0) return undefined
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(foto.type) || foto.size > 900 * 1024) {
    throw new Error('Foto harus JPG, PNG, atau WEBP dan maksimal 900 KB')
  }
  return simpanBerkas(foto, 'kamar')
}
