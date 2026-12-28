import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { NAMA_COOKIE_SESI } from '@/lib/sesi'

// Fungsi pembantu untuk membersihkan cookie sesi
async function keluar(request: Request) {
  const cookieStore = await cookies()
  cookieStore.delete(NAMA_COOKIE_SESI)
  cookieStore.delete('user_id') // sisa cookie versi lama
  cookieStore.delete('user_role')

  return NextResponse.redirect(new URL('/login', request.url), { status: 303 })
}

export async function POST(request: Request) {
  return keluar(request)
}

export async function GET(request: Request) {
  return keluar(request)
}