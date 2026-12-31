import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import BerandaUmum from '@/components/BerandaUmum'

export default async function HomePage() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value

  // Pengunjung tanpa login melihat halaman umum kos
  if (!userId || !userRole) {
    return <BerandaUmum />
  }

  // Normalisasi role ke uppercase untuk keselarasan dengan Enum Global
  const normalizedRole = userRole.trim().toUpperCase()

  // Pengalihan otomatis berdasarkan peran (Operator & Owner digabung ke dashboard operator)
  if (normalizedRole === 'OPERATOR' || normalizedRole === 'OWNER') {
    redirect('/dashboard-operator') 
  }

  if (normalizedRole === 'TENANT') {
    redirect('/portal-penghuni')
  }

  // Fallback jika role benar-benar tidak dikenali
  return (
    <main style={{ padding: '40px', fontFamily: 'inherit', textAlign: 'center', backgroundColor: '#f9fafb', color: '#111827', minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', padding: '30px', borderRadius: '12px', maxWidth: '400px' }}>
        <h1 style={{ fontSize: '20px', color: '#b42318', marginBottom: '10px' }}>Akses Terbatas</h1>
        <p style={{ color: '#4b5563', fontSize: '13px', marginBottom: '20px' }}>Peran akun Anda ({userRole}) tidak valid atau tidak memiliki izin akses ke sistem.</p>
        <Link href="/login" style={{ backgroundColor: '#0f766e', color: '#ffffff', padding: '10px 16px', borderRadius: '6px', textDecoration: 'none', fontSize: '13px', fontWeight: 'bold' }}>
          Kembali ke Login
        </Link>
      </div>
    </main>
  )
}