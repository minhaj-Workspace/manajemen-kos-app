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
    <main style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px', backgroundColor: '#f6f7f9', fontFamily: 'inherit' }}>
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', padding: '32px', borderRadius: '12px', width: '100%', maxWidth: '400px', boxShadow: '0 4px 6px rgba(16,24,40,0.12)' }}>
        <h1 style={{ color: '#111827', fontSize: '24px', margin: '0 0 20px 0', textAlign: 'center' }}>Masuk Kos-App</h1>

        {gagal && (
          <p role="alert" style={{ color: '#b42318', fontSize: '14px', textAlign: 'center', margin: '0 0 15px 0' }}>
            Email atau kata sandi salah.
          </p>
        )}

        <form action={loginUserAction} style={{ display: 'grid', gap: '15px' }}>
          <div>
            <label style={{ display: 'block', color: '#374151', fontSize: '14px', marginBottom: '6px' }}>Email</label>
            <input
              type="email"
              name="email"
              required
              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d0d5dd', backgroundColor: '#ffffff', color: '#111827', boxSizing: 'border-box', outline: 'none' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', color: '#374151', fontSize: '14px', marginBottom: '6px' }}>Kata Sandi</label>
            <input
              type="password"
              name="password"
              required
              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d0d5dd', backgroundColor: '#ffffff', color: '#111827', boxSizing: 'border-box', outline: 'none' }}
            />
          </div>

          <button
            type="submit"
            style={{ backgroundColor: '#0f766e', color: '#ffffff', padding: '12px', borderRadius: '6px', border: 'none', fontWeight: 'bold', cursor: 'pointer', marginTop: '10px' }}
          >
            Masuk
          </button>
        </form>

        <p style={{ color: '#4b5563', fontSize: '14px', textAlign: 'center', marginTop: '20px' }}>
          Belum punya akun? <Link href="/register" style={{ color: '#0f766e', textDecoration: 'none', fontWeight: 'bold' }}>Daftar di sini</Link>
        </p>
      </div>
    </main>
  )
}