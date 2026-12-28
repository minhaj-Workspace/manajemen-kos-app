'use server'

import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'

export async function uploadBuktiBayarAction(formData: FormData) {
  const file = formData.get('fileBukti') as File
  const invoiceId = parseInt(formData.get('invoiceId') as string, 10)
  
  if (!file || file.size === 0 || !invoiceId) {
    return { error: 'Data invoice atau file bukti tidak valid.' }
  }

  // PENGAMANAN: Batas maksimal ukuran file adalah 2 MB
  const MAX_SIZE = 2 * 1024 * 1024
  if (file.size > MAX_SIZE) {
    return { error: 'Gagal: Ukuran file terlalu besar (Maksimal 2 MB)' }
  }

  try {
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const base64String = buffer.toString('base64')
    const fileDataUrl = `data:${file.type};base64,${base64String}`

    await prisma.invoice.update({
      where: { id: invoiceId },
      data: { 
        buktiBayarUrl: fileDataUrl, 
        status: 'MENUNGGU_VERIFIKASI' 
      }
    })
    
    // Refresh semua rute yang terdampak
    revalidatePath('/portal-penghuni/keuangan')
    revalidatePath('/verifikasi')
    revalidatePath('/tagihan')

    return { success: true }
  } catch (error) {
    console.error('Gagal mengunggah bukti bayar:', error)
    return { error: 'Terjadi kesalahan sistem saat menyimpan bukti pembayaran.' }
  }
}