'use client'
import { useFormStatus } from 'react-dom'

export function SubmitSettingBtn({ text = 'Simpan' }: { text?: string }) {
  const { pending } = useFormStatus()
  return (
    <button 
      type="submit" 
      disabled={pending}
      className={`px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-md ${
        pending ? 'bg-emerald-900/50 text-emerald-500/50 cursor-not-allowed' : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-900/20'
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
      pending ? 'bg-red-900/20 text-red-500/50 cursor-not-allowed' : 'bg-red-900/30 text-red-400 hover:bg-red-900/50 border border-red-800/30'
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
      turun ? 'text-amber-500 border-amber-900/50 hover:bg-amber-900/20' : 'text-sky-400 border-sky-900/50 hover:bg-sky-900/20'
    }`}>
      {pending ? 'Memproses...' : text}
    </button>
  )
}
