'use client'

import { useState } from 'react'

// Foto diperkecil di perangkat sebelum dikirim, agar unggahan cepat dan hemat penyimpanan.
async function perkecil(file: File) {
  const gambar = await createImageBitmap(file)
  const skala = Math.min(1, 1280 / Math.max(gambar.width, gambar.height))
  const kanvas = document.createElement('canvas')
  kanvas.width = Math.round(gambar.width * skala)
  kanvas.height = Math.round(gambar.height * skala)
  kanvas.getContext('2d')!.drawImage(gambar, 0, 0, kanvas.width, kanvas.height)
  const hasil = await new Promise<Blob | null>((selesai) => kanvas.toBlob(selesai, 'image/jpeg', 0.8))
  if (!hasil || hasil.size > 900 * 1024) throw new Error('terlalu besar')
  return new File([hasil], 'kamar.jpg', { type: 'image/jpeg' })
}

export default function InputFotoKamar() {
  const [pesan, setPesan] = useState('')

  async function pilih(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return setPesan('')
    setPesan('Menyiapkan foto...')
    try {
      const wadah = new DataTransfer()
      wadah.items.add(await perkecil(file))
      input.files = wadah.files
      setPesan('Foto siap disimpan.')
    } catch {
      input.value = ''
      setPesan('Foto ini tidak bisa dipakai. Coba foto JPG atau PNG lain.')
    }
  }

  return (
    <div>
      <input type="file" name="foto" accept="image/*" onChange={pilih} className="w-full text-sm text-gray-600" />
      {pesan && <p className="text-xs text-gray-600 mt-1">{pesan}</p>}
    </div>
  )
}
