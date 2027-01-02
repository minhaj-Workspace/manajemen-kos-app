import { prisma } from '@/lib/prisma'

// Info kos untuk halaman umum, tata tertib penghuni, dan nomor WhatsApp pengelola.
// Semua nilainya bisa diubah dari menu Pengaturan; jika belum diisi memakai teks bawaan.
export const INFO_KOS_BAWAAN = {
  nama_properti: "Gau' Deceng Property",
  alamat_kos: 'Soreang, Kota Parepare',
  profil_kos: 'Kos kecil yang dikelola langsung oleh pemilik. Tagihan dan laporan kerusakan bisa diurus dari ponsel.',
  aturan_kos: [
    'Tamu lawan jenis dilarang berada di dalam kamar melebihi pukul 22.00 WITA.',
    'Wajib menjaga kebersihan area dapur umum dan lorong depan kamar masing-masing.',
    'Harap mematikan AC dan lampu saat meninggalkan kamar dalam waktu lama.',
  ].join('\n'),
}

// Nomor lokal (08...) diubah ke bentuk yang dipahami WhatsApp (628...)
export function nomorWa(nomor: string) {
  const angka = nomor.replace(/\D/g, '')
  return angka.startsWith('0') ? `62${angka.slice(1)}` : angka
}

export async function infoKos() {
  // Hanya kunci yang boleh tampil ke umum. Jangan tambahkan Wi-Fi di sini.
  const daftar = await prisma.setting.findMany({
    where: { key: { in: ['nama_properti', 'hotline_darurat', 'alamat_kos', 'profil_kos', 'aturan_kos'] } },
  })
  const ambil = (kunci: string) => daftar.find((s) => s.key === kunci)?.value.trim()

  return {
    nama: ambil('nama_properti') || INFO_KOS_BAWAAN.nama_properti,
    alamat: ambil('alamat_kos') || INFO_KOS_BAWAAN.alamat_kos,
    profil: ambil('profil_kos') || INFO_KOS_BAWAAN.profil_kos,
    aturan: (ambil('aturan_kos') || INFO_KOS_BAWAAN.aturan_kos).split('\n').map((a) => a.trim()).filter(Boolean),
    wa: nomorWa(ambil('hotline_darurat') || ''),
  }
}
