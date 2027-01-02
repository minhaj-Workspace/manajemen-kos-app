'use client'

import { useFormStatus } from 'react-dom'

function TombolKirim() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      style={{
        backgroundColor: pending ? '#f2f4f7' : '#fef3f2',
        color: '#b42318',
        border: '1px solid #fecdca',
        padding: '6px 12px',
        borderRadius: '6px',
        fontSize: '11px',
        fontWeight: 'bold',
        cursor: pending ? 'not-allowed' : 'pointer',
      }}
    >
      {pending ? 'Membatalkan...' : 'Batalkan pengajuan'}
    </button>
  )
}

export function FormBatalPengajuan({
  kontrakId,
  actionFn,
}: {
  kontrakId: number
  actionFn: (formData: FormData) => void
}) {
  return (
    <form
      action={actionFn}
      onSubmit={(e) => {
        if (
          !confirm(
            'Yakin ingin membatalkan pengajuan kontrak ini? Tagihan yang belum dibayar akan dibatalkan dan kamar kembali tersedia.'
          )
        ) {
          e.preventDefault()
        }
      }}
      style={{ margin: 0 }}
    >
      <input type="hidden" name="kontrakId" value={kontrakId} />
      <TombolKirim />
    </form>
  )
}
