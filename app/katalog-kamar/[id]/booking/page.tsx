import { redirect } from 'next/navigation'
import { ambilSesi } from '@/lib/akses'

// Semua booking mandiri dipusatkan di satu pintu: Kontrak Sewa (/portal-penghuni/kontrak).
export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const kamarId = parseInt(id, 10)
  const sesi = await ambilSesi()

  if (!sesi) {
    redirect('/register')
  }

  if (sesi.role !== 'TENANT') {
    redirect('/edit-kamar')
  }

  if (Number.isFinite(kamarId) && kamarId > 0) {
    redirect(`/portal-penghuni/kontrak?kamar=${kamarId}`)
  }

  redirect('/portal-penghuni/kontrak')
}
