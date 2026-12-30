'use client'
import { useFormStatus } from 'react-dom'

export function SubmitTagihanBtn() {
  const { pending } = useFormStatus()
  return (
    <button 
      type="submit" 
      disabled={pending}
      className={`w-full p-3 rounded-lg text-sm font-bold transition-all shadow-md mt-2 ${
        pending ? 'bg-teal-50 text-white cursor-not-allowed' : 'bg-teal-700 hover:bg-teal-800 text-white shadow-gray-900/5'
      }`}
    >
      {pending ? 'Menerbitkan...' : 'Terbitkan Invoice'}
    </button>
  )
}

export function HapusTagihanForm({ idTagihan, actionFn }: { idTagihan: number, actionFn: (formData: FormData) => void }) {
  return (
    <form action={actionFn} className="m-0" onSubmit={(e) => {
      if (!confirm('Peringatan: Yakin ingin menghapus tagihan ini secara permanen? Catatan keuangan akan hilang.')) e.preventDefault()
    }}>
      <input type="hidden" name="idTagihan" value={idTagihan} />
      <HapusBtn />
    </form>
  )
}

function HapusBtn() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} title="Hapus Invoice" className={`p-2 rounded text-lg transition-colors ${
      pending ? 'text-gray-500 cursor-not-allowed' : 'text-gray-600 hover:text-red-700 hover:bg-red-100'
    }`}>
      🗑️
    </button>
  )
}