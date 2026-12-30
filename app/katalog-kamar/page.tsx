import { prisma } from '@/lib/prisma'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function KatalogKamarPage() {
  // 1. Proteksi Halaman: Menggunakan Enum 'TENANT' yang selaras dengan skema database
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  if (!userId || userRole !== 'TENANT') {
    redirect('/login')
  }

  // 2. Ambil data user untuk sapaan dasbor tenant
  const user = await prisma.user.findUnique({
    where: { id: parseInt(userId, 10) }
  })

  // 3. Mengambil data kamar dengan status ENUM mutakhir ('TERSEDIA')
  const kamarTersedia = await prisma.kamar.findMany({
    where: { status: 'TERSEDIA' }, // Enum Mutakhir
    orderBy: { nomorKamar: 'asc' }
  })

  return (
    <main style={{ padding: '40px', fontFamily: 'inherit', maxWidth: '900px', margin: '0 auto' }}>
      
      {/* Header Katalog Publik */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 'bold', margin: '0 0 5px 0', color: '#111827' }}>
             Katalog Kamar Kos
          </h1>
          <p style={{ color: '#4b5563', margin: 0, fontSize: '15px' }}>
            Selamat datang, <strong>{user?.email}</strong>! Silakan pilih kamar yang ingin Anda sewa.
          </p>
        </div>

        {/* Tombol Logout mengarah ke API Logout Endpoint kita */}
        <form action="/api/logout" method="POST" style={{ margin: 0 }}>
          <button 
            type="submit"
            style={{ backgroundColor: '#b42318', color: '#ffffff', padding: '10px 16px', borderRadius: '6px', border: 'none', fontWeight: 'bold', fontSize: '14px', cursor: 'pointer' }}
          >
            Keluar
          </button>
        </form>
      </div>

      {/* Daftar Kamar Tersedia */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
        {kamarTersedia.length === 0 ? (
          <div style={{ padding: '20px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e5e7eb', color: '#4b5563', fontStyle: 'italic', gridColumn: '1 / -1' }}>
            Mohon maaf, saat ini semua kamar sedang penuh atau tidak ada yang tersedia.
          </div>
        ) : (
          kamarTersedia.map((kamar) => (
            <div 
              key={kamar.id} 
              style={{ 
                border: '1px solid #e5e7eb', 
                borderRadius: '8px', 
                padding: '25px',
                backgroundColor: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                  <h2 style={{ margin: 0, fontSize: '22px', color: '#111827' }}>
                    Kamar {kamar.nomorKamar}
                  </h2>
                  <span style={{ backgroundColor: '#067647', color: '#ffffff', padding: '4px 10px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold' }}>
                    Tersedia
                  </span>
                </div>
                
                <p style={{ margin: '0 0 15px 0', color: '#4b5563', fontSize: '15px' }}>
                  Tipe: <strong>{kamar.tipe}</strong>
                </p>
                <p style={{ margin: '0 0 20px 0', color: '#0f766e', fontWeight: 'bold', fontSize: '18px' }}>
                  Rp {kamar.harga.toLocaleString('id-ID')} <span style={{ fontSize: '13px', color: '#4b5563', fontWeight: 'normal' }}>/ bulan</span>
                </p>
              </div>

              {/* Tautan diselaraskan ke route /booking/[id] yang sesuai */}
              <Link 
                href={`/booking/${kamar.id}`}
                style={{
                  display: 'block',
                  textAlign: 'center',
                  backgroundColor: '#0f766e',
                  color: '#ffffff',
                  padding: '12px',
                  borderRadius: '6px',
                  textDecoration: 'none',
                  fontWeight: 'bold',
                  fontSize: '14px',
                  transition: 'background-color 0.2s'
                }}
              >
                Pilih Kamar Ini
              </Link>
            </div>
          ))
        )}
      </div>

    </main>
  )
}