import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { buatTokenSesi, NAMA_COOKIE_SESI, UMUR_SESI_DETIK } from '@/lib/sesi'

// ==========================================
// SERVER ACTION (Autentikasi & Penyimpanan Cookie Sesi)
// ==========================================
async function loginUserAction(formData: FormData) {
  'use server'
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) return

  // Ambil data user terbaru langsung dari database
  const user = await prisma.user.findUnique({ where: { email } })

  if (!user) {
    redirect('/login?gagal=1')
  }

  const isValidPassword = await bcrypt.compare(password, user.password)

  if (!isValidPassword) {
    redirect('/login?gagal=1')
  }

  const cookieStore = await cookies()

  // Buang cookie versi lama yang bisa dipalsukan
  cookieStore.delete('user_id')
  cookieStore.delete('user_role')

  cookieStore.set(NAMA_COOKIE_SESI, buatTokenSesi(user), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: UMUR_SESI_DETIK,
  })

  // Arahkan ke root (/) agar app/page.tsx mengarahkan ke dasbor sesuai rolenya
  redirect('/')
}

// ==========================================
// KOMPONEN HALAMAN LOGIN
// ==========================================
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ gagal?: string }>
}) {
  const { gagal } = await searchParams

  return (
    <main style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#1a202c', fontFamily: 'sans-serif' }}>
      <div style={{ backgroundColor: '#2d3748', padding: '40px', borderRadius: '8px', width: '100%', maxWidth: '400px', boxShadow: '0 4px 6px rgba(0,0,0,0.3)' }}>
        <h1 style={{ color: '#fff', fontSize: '24px', margin: '0 0 20px 0', textAlign: 'center' }}>Masuk Kos-App</h1>

        {gagal && (
          <p role="alert" style={{ color: '#feb2b2', fontSize: '14px', textAlign: 'center', margin: '0 0 15px 0' }}>
            Email atau kata sandi salah.
          </p>
        )}

        <form action={loginUserAction} style={{ display: 'grid', gap: '15px' }}>
          <div>
            <label style={{ display: 'block', color: '#cbd5e0', fontSize: '14px', marginBottom: '6px' }}>Email</label>
            <input
              type="email"
              name="email"
              required
              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #4a5568', backgroundColor: '#1a202c', color: '#fff', boxSizing: 'border-box', outline: 'none' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', color: '#cbd5e0', fontSize: '14px', marginBottom: '6px' }}>Kata Sandi</label>
            <input
              type="password"
              name="password"
              required
              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #4a5568', backgroundColor: '#1a202c', color: '#fff', boxSizing: 'border-box', outline: 'none' }}
            />
          </div>

          <button
            type="submit"
            style={{ backgroundColor: '#38a169', color: '#fff', padding: '12px', borderRadius: '6px', border: 'none', fontWeight: 'bold', cursor: 'pointer', marginTop: '10px' }}
          >
            Masuk
          </button>
        </form>

        <p style={{ color: '#a0aec0', fontSize: '14px', textAlign: 'center', marginTop: '20px' }}>
          Belum punya akun? <Link href="/register" style={{ color: '#68d391', textDecoration: 'none', fontWeight: 'bold' }}>Daftar di sini</Link>
        </p>
      </div>
    </main>
  )
}