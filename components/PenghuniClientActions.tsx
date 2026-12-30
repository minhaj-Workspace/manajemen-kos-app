'use client'
import { useFormStatus } from 'react-dom'

export function SubmitPenghuniBtn() {
  const { pending } = useFormStatus()
  return (
    <button 
      type="submit" 
      disabled={pending}
      className={`w-full mt-2 p-3 rounded-lg font-bold text-sm transition-all shadow-lg ${
        pending 
          ? 'bg-emerald-50 text-white cursor-not-allowed' 
          : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-gray-900/5'
      }`}
    >
      {pending ? 'Memproses Pendaftaran...' : 'Simpan & Daftarkan Penghuni'}
    </button>
  )
}

export function CheckoutForm({ penghuniId, kamarId, actionFn }: { penghuniId: number, kamarId: number | null, actionFn: (formData: FormData) => void }) {
  return (
    <form 
      action={actionFn} 
      onSubmit={(e) => {
        if (!confirm('Peringatan: Yakin ingin memproses Check-out? Kontrak aktif akan diselesaikan dan relasi kamar diputus.')) {
          e.preventDefault()
        }
      }}
      className="m-0"
    >
      <input type="hidden" name="penghuniId" value={penghuniId} />
      <input type="hidden" name="kamarId" value={kamarId || ''} />
      <CheckoutBtn />
    </form>
  )
}

function CheckoutBtn() {
  const { pending } = useFormStatus()
  return (
    <button 
      type="submit" 
      disabled={pending}
      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
        pending 
          ? 'bg-red-50 text-red-700 border-red-200 cursor-not-allowed' 
          : 'bg-transparent text-red-700 border-red-200 hover:bg-red-100'
      }`}
    >
      {pending ? 'Memproses...' : 'Check-out'}
    </button>
  )
}