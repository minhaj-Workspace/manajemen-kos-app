// Istilah dan pilihan data kamar. Dipakai di server maupun browser.
export const STATUS_KAMAR = {
  TERSEDIA: { label: 'Tersedia', warna: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  BOOKING: { label: 'Booking', warna: 'bg-amber-50 text-amber-800 border-amber-200' },
  TERISI: { label: 'Terisi', warna: 'bg-teal-50 text-teal-700 border-teal-200' },
  PERBAIKAN: { label: 'Dalam Perbaikan', warna: 'bg-red-50 text-red-700 border-red-200' },
  SEGERA: { label: 'Segera Tersedia', warna: 'bg-gray-100 text-gray-700 border-gray-300' },
}

export type KodeStatus = keyof typeof STATUS_KAMAR

export function infoStatus(kode: string) {
  return STATUS_KAMAR[kode as KodeStatus] ?? { label: kode, warna: 'bg-white text-gray-600 border-gray-200' }
}

// Kamar dengan status ini tidak boleh diisi atau dipesan
export const STATUS_TIDAK_DISEWAKAN: string[] = ['PERBAIKAN', 'SEGERA']

export const SARAN_TIPE = ['Standar', 'VIP', 'Eksklusif', 'Tipe A', 'Tipe B']

export const FASILITAS_UMUM = [
  'Kasur', 'Lemari', 'Meja', 'Kursi', 'Kipas angin', 'AC', 'Kamar mandi dalam', 'Balkon', 'Jendela', 'Wi-Fi',
]
