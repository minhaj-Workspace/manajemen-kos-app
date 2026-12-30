'use client'

import { useState } from 'react'
import { uploadBuktiBayarAction } from './actions' // MENGAMBIL DARI actions.ts

export function FormUnggahBukti({ invoiceId }: { invoiceId: number }) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    setErrorMsg('')

    const form = e.currentTarget
    const fileInput = form.elements.namedItem('fileBukti') as HTMLInputElement
    const file = fileInput?.files?.[0]

    if (file && file.size > 2 * 1024 * 1024) {
      setErrorMsg('Gagal: Ukuran file terlalu besar (Maksimal 2 MB).')
      setIsSubmitting(false)
      return
    }

    const formData = new FormData(form)
    
    // Memanggil Server Action yang sudah terpisah
    const result = await uploadBuktiBayarAction(formData)

    if (result?.error) {
      setErrorMsg(result.error)
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ backgroundColor: '#f9fafb', padding: '14px', borderRadius: '8px', border: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <p style={{ margin: 0, fontSize: '12px', color: '#374151', fontWeight: 'bold' }}>Unggah Bukti Transfer Pembayaran:</p>
      
      {errorMsg && (
        <div style={{ backgroundColor: 'rgba(248, 113, 113, 0.1)', color: '#b42318', padding: '8px 12px', borderRadius: '6px', fontSize: '11px', border: '1px solid rgba(248, 113, 113, 0.3)' }}>
          {errorMsg}
        </div>
      )}

      <span style={{ fontSize: '10px', color: '#4b5563' }}>* Format gambar (JPG/PNG), Maksimal ukuran 2 MB.</span>
      <input type="hidden" name="invoiceId" value={invoiceId} />
      
      <input 
        type="file" 
        name="fileBukti" 
        accept="image/jpeg, image/png, image/jpg" 
        required 
        disabled={isSubmitting}
        style={{ backgroundColor: '#f2f4f7', color: '#111827', padding: '6px', borderRadius: '6px', fontSize: '12px', border: '1px solid #d0d5dd', cursor: isSubmitting ? 'not-allowed' : 'pointer', opacity: isSubmitting ? 0.6 : 1 }} 
      />
      
      <button 
        type="submit" 
        disabled={isSubmitting}
        style={{ backgroundColor: isSubmitting ? '#e4e7ec' : '#0f766e', color: '#ffffff', border: 'none', padding: '8px 14px', borderRadius: '6px', fontWeight: 'bold', cursor: isSubmitting ? 'not-allowed' : 'pointer', fontSize: '12px', alignSelf: 'flex-start', transition: '0.2s' }}
      >
        {isSubmitting ? '📤 Mengunggah Bukti...' : '📤 Kirim Bukti Bayar'}
      </button>
    </form>
  )
}