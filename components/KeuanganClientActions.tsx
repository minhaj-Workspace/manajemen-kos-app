'use client'

import { useFormStatus } from 'react-dom'

// 1. Tombol Catat Pengeluaran (Kode mutakhir Anda, dipertahankan utuh)
export function CatatPengeluaranButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className={`w-full p-3 rounded-lg font-bold transition-all mt-2 ${
        pending 
          ? 'bg-teal-50 text-white cursor-not-allowed' 
          : 'bg-teal-700 hover:bg-teal-800 text-white shadow-lg shadow-gray-900/5'
      }`}
    >
      {pending ? 'Menyimpan Transaksi...' : 'Simpan Transaksi Kas Keluar'}
    </button>
  )
}

// 2. Tombol Cetak PDF / Print (Otomatis menghilang saat halaman dicetak)
export function PrintReportButton() {
  return (
    <button 
      onClick={() => window.print()}
      type="button"
      className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors shadow-lg print:hidden flex items-center gap-2 shrink-0"
    >
      🖨️ Cetak / PDF
    </button>
  )
}

// 3. Form Void/Hapus Pengeluaran (Dengan pop-up konfirmasi)
export function DeletePengeluaranForm({ id, hapusAction }: { id: number, hapusAction: (formData: FormData) => void }) {
  return (
    <form
      action={hapusAction}
      className="print:hidden mt-2" // print:hidden agar tombol hapus tidak ikut tercetak di kertas/PDF
      onSubmit={(e) => {
        if (!confirm('Peringatan: Batalkan dan hapus catatan pengeluaran ini secara permanen?')) {
          e.preventDefault()
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <DeleteBtn />
    </form>
  )
}

// Komponen internal untuk tombol aksi hapusnya
function DeleteBtn() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="text-[10px] bg-red-50 text-red-700 hover:bg-red-800 hover:text-gray-900 px-2 py-1 rounded transition-colors"
    >
      {pending ? 'Membatalkan...' : 'Void'}
    </button>
  )
}