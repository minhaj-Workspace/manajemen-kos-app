import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { bacaSesi, NAMA_COOKIE_SESI } from '@/lib/sesi'

const RUTE_WAJIB_LOGIN = [
  '/portal-penghuni',
  '/dashboard-operator',
  '/penghuni',
  '/settings',
  '/kamar',
  '/tagihan',
  '/maintenance',
  '/verifikasi',
  '/laporan-keuangan',
  '/pengguna',
  '/profil',
  '/tambah-kamar',
  '/tambah-tagihan',
  '/edit-kamar',
  '/pembayaran',
  // Daftar /katalog-kamar terbuka untuk umum, halaman di bawahnya (booking) tetap wajib login
  '/katalog-kamar/',
]

// Halaman/berkas yang tidak ikut aturan pengalihan peran
const RUTE_BEBAS = ['/api', '/login', '/register', '/uploads']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 1. Periksa cookie sesi bertanda tangan
  let sesi: Awaited<ReturnType<typeof bacaSesi>> = null
  try {
    sesi = await bacaSesi(request.cookies.get(NAMA_COOKIE_SESI)?.value)
  } catch (error) {
    console.error('Gagal memeriksa sesi:', error)
  }

  // 2. Cookie user_id dan user_role kiriman browser SELALU dibuang.
  //    Halaman lain hanya menerima nilai dari sesi yang sudah terbukti sah.
  request.cookies.delete('user_id')
  request.cookies.delete('user_role')
  if (sesi) {
    request.cookies.set('user_id', String(sesi.id))
    request.cookies.set('user_role', sesi.role)
  }

  // 3. Aturan akses
  if (!RUTE_BEBAS.some((rute) => pathname.startsWith(rute))) {
    if (!sesi) {
      if (RUTE_WAJIB_LOGIN.some((rute) => pathname.startsWith(rute))) {
        return NextResponse.redirect(new URL('/login', request.url))
      }
    } else if (sesi.role === 'TENANT') {
      if (!pathname.startsWith('/portal-penghuni') && pathname !== '/') {
        return NextResponse.redirect(new URL('/portal-penghuni', request.url))
      }
    } else if (pathname.startsWith('/portal-penghuni')) {
      return NextResponse.redirect(new URL('/dashboard-operator', request.url))
    }
  }

  // 4. Teruskan permintaan dan cegah halaman tersimpan di cache browser
  const response = NextResponse.next({ request: { headers: request.headers } })
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  response.headers.set('Pragma', 'no-cache')
  response.headers.set('Expires', '0')

  return response
}

// Berjalan di semua rute (termasuk /login dan /api) agar cookie palsu tidak pernah lolos
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}