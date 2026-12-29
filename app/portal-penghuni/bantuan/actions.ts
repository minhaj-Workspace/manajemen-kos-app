'use server'

import { prisma } from '@/lib/prisma'
import { penghuniSaya } from '@/lib/akses'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'

// Mengambil profil penghuni dan kamar aktif
export async function getPenghuniData() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  if (!userId || userRole !== 'TENANT') return null

  const penghuni = await prisma.penghuni.findUnique({
    where: { userId: parseInt(userId, 10) },
    include: { kamar: true }
  })
  
  return penghuni
}

// Mengambil riwayat tiket berdasarkan ID Kamar
export async function getTiketPenghuni(kamarId: number) {
  const penghuni = await penghuniSaya()
  if (!kamarId || kamarId !== penghuni.kamarId) return []
  
  const tiket = await prisma.maintenance.findMany({
    where: { kamarId: kamarId },
    orderBy: { createdAt: 'desc' }
  })
  return tiket
}

// Menangani pengiriman tiket dari Form Client
export async function ajukanTiketAction(formData: FormData) {
  const kamarId = (await penghuniSaya()).kamarId
  const kategori = formData.get('kategori') as string
  const deskripsi = formData.get('deskripsi') as string
  const fotoFile = formData.get('fotoFile') as File | null

  if (!kamarId || !deskripsi) {
    return { error: 'Kamar ID dan Deskripsi wajib diisi.' }
  }

  let fotoUrlToSave = null

  // Proses pengunggahan berkas foto kerusakan via Base64 ke Database
  if (fotoFile && fotoFile.size > 0) {
    // Validasi Ganda di Server (Maks 2 MB)
    const MAX_SIZE = 2 * 1024 * 1024
    if (fotoFile.size > MAX_SIZE) {
      return { error: 'Ukuran foto terlalu besar (Maksimal 2 MB).' }
    }

    try {
      const bytes = await fotoFile.arrayBuffer()
      const buffer = Buffer.from(bytes)
      const base64Flag = `data:${fotoFile.type};base64,`
      const base64String = buffer.toString('base64')
      fotoUrlToSave = base64Flag + base64String
    } catch (error) {
      console.error('Gagal memproses foto kendala:', error)
      return { error: 'Gagal memproses unggahan foto.' }
    }
  }

  const deskripsiLengkap = kategori ? `[Kategori: ${kategori}] ${deskripsi}` : deskripsi

  try {
    await prisma.maintenance.create({
      data: { 
        kamarId, 
        deskripsi: deskripsiLengkap, 
        status: 'PENDING', 
        tanggungJawab: 'Pengelola', 
        ...(fotoUrlToSave ? { fotoUrl: fotoUrlToSave } : {})
      }
    })

    // Segarkan cache agar halaman terbarui
    revalidatePath('/portal-penghuni/bantuan')
    revalidatePath('/maintenance')
    
    return { success: true }
  } catch (error) {
    console.error('Gagal membuat tiket di database:', error)
    return { error: 'Gagal menyimpan tiket ke database.' }
  }
}