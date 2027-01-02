'use server'

import { prisma } from '@/lib/prisma'
import { simpanBerkas } from '@/lib/berkas'
import { penghuniSaya } from '@/lib/akses'
import { filterTagihanPenghuni } from '@/lib/tagihan'
import { revalidatePath } from 'next/cache'

export async function uploadBuktiBayarAction(formData: FormData) {
  const penghuni = await penghuniSaya()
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
    const fileDataUrl = await simpanBerkas(file, 'bukti')

    // Hanya tagihan milik sendiri (atau kamar sendiri) yang belum lunas
    const hasil = await prisma.invoice.updateMany({
      where: {
        id: invoiceId,
        status: { in: ['BELUM_LUNAS', 'MENUNGGU_VERIFIKASI'] },
        AND: [filterTagihanPenghuni(penghuni)]
      },
      data: {
        buktiBayarUrl: fileDataUrl,
        status: 'MENUNGGU_VERIFIKASI'
      }
    })
    if (hasil.count === 0) return { error: 'Tagihan tidak ditemukan.' }
    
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