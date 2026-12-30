'use client'
import { useFormStatus } from 'react-dom'

export function SubmitSettingBtn({ text = 'Simpan' }: { text?: string }) {
  const { pending } = useFormStatus()
  return (
    <button 
      type="submit" 
      disabled={pending}
      className={`px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-md ${
        pending ? 'bg-emerald-50 text-white cursor-not-allowed' : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-gray-900/5'
      }`}
    >
      {pending ? '...' : text}
    </button>
  )
}

export function DeleteUserForm({ userId, actionFn }: { userId: number, actionFn: (formData: FormData) => void }) {
  return (
    <form action={actionFn} onSubmit={(e) => {
      if (!confirm('Peringatan: Yakin ingin menghapus akun pengguna ini secara permanen? Data yang terkait mungkin akan hilang.')) e.preventDefault()
    }}>
      <input type="hidden" name="userId" value={userId} />
      <DeleteBtn />
    </form>
  )
}

function DeleteBtn() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
      pending ? 'bg-red-50 text-red-700 cursor-not-allowed' : 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200'
    }`}>
      {pending ? 'Menghapus...' : 'Hapus Akun'}
    </button>
  )
}
export function UbahPeranForm({ userId, email, targetRole, ajukan = false, namaIsian = 'targetRole', actionFn }: {
  userId: number, email: string, targetRole: string, ajukan?: boolean, namaIsian?: string, actionFn: (formData: FormData) => void
}) {
  const pesan = ajukan
    ? `Ajukan ${email} menjadi ${targetRole}? Owner harus menyetujui.`
    : `Yakin mengubah ${email} menjadi ${targetRole}?`
  return (
    <form action={actionFn} className="m-0" onSubmit={(e) => {
      if (!confirm(pesan)) e.preventDefault()
    }}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name={namaIsian} value={targetRole} />
      <PeranBtn text={`${ajukan ? 'Ajukan jadi' : 'Jadikan'} ${targetRole}`} turun={targetRole === 'TENANT'} />
    </form>
  )
}

function PeranBtn({ text, turun }: { text: string, turun: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all border cursor-pointer bg-transparent ${
      turun ? 'text-amber-800 border-amber-200 hover:bg-amber-100' : 'text-teal-700 border-teal-200 hover:bg-teal-100'
    }`}>
      {pending ? 'Memproses...' : text}
    </button>
  )
}
