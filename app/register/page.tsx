import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import Link from 'next/link'

// ==========================================
// SERVER ACTION: REGISTRASI AKUN BARU
// ==========================================
async function registerUserAction(formData: FormData) {
  'use server'
  const email = formData.get('email') as string
  const password = formData.get('password') as string

  if (!email || !password) return

  // Cek apakah email sudah terdaftar
  const existingUser = await prisma.user.findUnique({
    where: { email }
  })

  if (existingUser) {
    redirect('/register?error=Email sudah terdaftar')
  }

  // Enkripsi kata sandi
  const hashedPassword = await bcrypt.hash(password, 10)

  // Buat akun dengan role Enum mutakhir 'TENANT' (Calon Penghuni)
  await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      role: 'TENANT' // Enum Mutakhir
    }
  })

  // Arahkan ke halaman login setelah sukses
  redirect('/login')
}

// ==========================================
// KOMPONEN HALAMAN REGISTRASI
// ==========================================
export default function RegisterPage() {
  return (
    <main style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px', backgroundColor: '#f6f7f9', fontFamily: 'inherit' }}>
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', padding: '32px', borderRadius: '12px', width: '100%', maxWidth: '400px', boxShadow: '0 4px 6px rgba(16,24,40,0.12)' }}>
        <h1 style={{ color: '#111827', fontSize: '24px', margin: '0 0 10px 0', textAlign: 'center' }}>Buat Akun Penghuni</h1>
        <p style={{ color: '#4b5563', fontSize: '14px', marginBottom: '25px', textAlign: 'center' }}>
          Daftar untuk mulai menyewa dan mengelola kamar kos Anda.
        </p>

        <form action={registerUserAction} style={{ display: 'grid', gap: '15px' }}>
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
              minLength={6}
              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d0d5dd', backgroundColor: '#ffffff', color: '#111827', boxSizing: 'border-box', outline: 'none' }}
            />
          </div>

          <button 
            type="submit"
            style={{ backgroundColor: '#0f766e', color: '#ffffff', padding: '12px', borderRadius: '6px', border: 'none', fontWeight: 'bold', cursor: 'pointer', marginTop: '10px' }}
          >
            Daftar Sekarang
          </button>
        </form>

        <p style={{ color: '#4b5563', fontSize: '14px', textAlign: 'center', marginTop: '20px' }}>
          Sudah punya akun? <Link href="/login" style={{ color: '#0f766e', textDecoration: 'none', fontWeight: 'bold' }}>Masuk di sini</Link>
        </p>
      </div>
    </main>
  )
}