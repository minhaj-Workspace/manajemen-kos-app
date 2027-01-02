import { prisma } from '@/lib/prisma'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import DaftarKamarTersedia from '@/components/DaftarKamarTersedia'
import { filterTagihanPenghuni, STATUS_INVOICE_AKTIF } from '@/lib/tagihan'

export default async function PortalPenghuniBerandaPage() {
  const cookieStore = await cookies()
  const userIdStr = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  // Proteksi Akses menggunakan Enum 'TENANT'
  if (!userIdStr || userRole !== 'TENANT') redirect('/')
  const idUser = parseInt(userIdStr, 10)
  if (isNaN(idUser)) redirect('/')

  const penghuni = await prisma.penghuni.findUnique({
    where: { userId: idUser },
    include: {
      kamar: { 
        include: { 
          maintenances: { orderBy: { createdAt: 'desc' }, take: 3 }
        } 
      },
      kontrak: {
        where: { status: { in: ['AKTIF', 'PENDING'] } },
        orderBy: { createdAt: 'desc' }
      }
    }
  })

  // Akun baru (atau sudah check-out) melihat daftar kamar, bukan dialihkan berputar-putar
  if (!penghuni?.kamarId) return <DaftarKamarTersedia />

  // Tagihan belum selesai dengan jatuh tempo paling dekat
  const tagihanAktif = await prisma.invoice.findFirst({
    where: { AND: [filterTagihanPenghuni(penghuni), { status: { in: STATUS_INVOICE_AKTIF } }] },
    orderBy: { jatuhTempo: 'asc' }
  })
  const kontrakAktif = penghuni.kontrak.find(k => k.status === 'AKTIF') ?? penghuni.kontrak[0]
  const daftarTiket = penghuni.kamar?.maintenances || []

  // Logika Hitung Sisa Hari Menuju Jatuh Tempo
  let sisaHari = null
  let isMendekatiJatuhTempo = false
  if (tagihanAktif) {
    const hariIni = new Date()
    const tglJatuhTempo = new Date(tagihanAktif.jatuhTempo)
    const selisihWaktu = tglJatuhTempo.getTime() - hariIni.getTime()
    sisaHari = Math.ceil(selisihWaktu / (1000 * 3600 * 24))
    if (sisaHari <= 3) isMendekatiJatuhTempo = true
  }

  return (
    <div style={{ padding: '24px 30px', fontFamily: 'inherit', color: '#111827', boxSizing: 'border-box' }}>
      
      {/* HEADER UTAMA BENTUK MELEBAR */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#0f766e', fontWeight: 'bold' }}>TENANT OVERVIEW</span>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', color: '#111827', margin: '4px 0 4px 0' }}>
            Tenant Dashboard
          </h1>
          <p style={{ color: '#4b5563', fontSize: '13px', margin: 0 }}>
            Selamat datang kembali, <strong style={{ color: '#111827' }}>{penghuni.nama}</strong>! Pantau tagihan, kontrak, dan fasilitas Anda di sini.
          </p>
        </div>
      </div>

      {/* 🔔 BANNER NOTIFIKASI & PERINGATAN JATUH TEMPO */}
      {tagihanAktif ? (
        <div style={{ 
          backgroundColor: '#ffffff', 
          border: `1px solid ${isMendekatiJatuhTempo ? '#fecdca' : '#fedf89'}`, 
          borderRadius: '12px', 
          padding: '18px 22px', 
          marginBottom: '24px', 
          position: 'relative', 
          overflow: 'hidden',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}>
          <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: isMendekatiJatuhTempo ? '#b42318' : '#b54708' }}></div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <span style={{ fontSize: '22px' }}>{isMendekatiJatuhTempo ? '⚠️' : '🔔'}</span>
            <div>
              <h3 style={{ margin: '0 0 2px 0', color: isMendekatiJatuhTempo ? '#b42318' : '#93370d', fontSize: '14px', fontWeight: 'bold' }}>
                {sisaHari !== null && sisaHari < 0 
                  ? `Tagihan Telah Lewat Waktu (${Math.abs(sisaHari)} hari lalu)` 
                  : sisaHari === 0 
                  ? 'Jatuh Tempo Pembayaran Hari Ini!' 
                  : `Peringatan Tagihan: Jatuh tempo dalam ${sisaHari} hari`}
              </h3>
              <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>
                Terdapat tagihan aktif sebesar <strong style={{ color: '#111827' }}>Rp {tagihanAktif.jumlah.toLocaleString('id-ID')}</strong> ({tagihanAktif.status.replace('_', ' ')}). Segera unggah bukti bayar.
              </p>
            </div>
          </div>

          <Link href="/portal-penghuni/keuangan" style={{ backgroundColor: isMendekatiJatuhTempo ? '#b42318' : '#b54708', color: isMendekatiJatuhTempo ? '#ffffff' : '#ffffff', padding: '8px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', textDecoration: 'none', whiteSpace: 'nowrap' }}>
            Bayar & Cek Keuangan →
          </Link>
        </div>
      ) : (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #abefc6', borderRadius: '12px', padding: '18px 22px', marginBottom: '24px', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#067647' }}></div>
          <span style={{ fontSize: '22px' }}>✨</span>
          <div>
            <h3 style={{ margin: '0 0 2px 0', color: '#067647', fontSize: '14px', fontWeight: 'bold' }}>Status Keuangan Aman</h3>
            <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>Semua kewajiban tagihan sewa Anda saat ini sudah lunas.</p>
          </div>
        </div>
      )}

      {/* BARIS 1: KARTU METRIK UTAMA (INTERAKTIF DENGAN LINK) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        
        {/* KARTU KAMAR */}
        <Link href="/portal-penghuni/profil" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '20px', position: 'relative', overflow: 'hidden', transition: 'border-color 0.2s', cursor: 'pointer' }} className="hover:border-teal-200">
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#0f766e' }}></div>
            <p style={{ margin: '0 0 6px 0', color: '#4b5563', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Kamar Saat Ini</p>
            <h3 style={{ fontSize: '24px', fontWeight: 'bold', margin: '0 0 4px 0', color: '#111827', letterSpacing: '-0.5px' }}>
              {penghuni.kamar ? `Kamar ${penghuni.kamar.nomorKamar}` : '-'}
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: '#0f766e' }}>
              Tipe {penghuni.kamar?.tipe || 'Kamar'} (Lihat Profil →)
            </p>
          </div>
        </Link>

        {/* KARTU DURASI KONTRAK */}
        <Link href="/portal-penghuni/kontrak" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '20px', position: 'relative', overflow: 'hidden', transition: 'border-color 0.2s', cursor: 'pointer' }} className="hover:border-emerald-200">
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#067647' }}></div>
            <p style={{ margin: '0 0 6px 0', color: '#4b5563', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Sisa Kontrak</p>
            <h3 style={{ fontSize: '24px', fontWeight: 'bold', margin: '0 0 4px 0', color: '#111827', letterSpacing: '-0.5px' }}>
              {kontrakAktif ? `${kontrakAktif.durasiBulan} Bulan` : '-'}
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: '#067647' }}>
              Status: {kontrakAktif?.status || 'AKTIF'} (Kelola Kontrak →)
            </p>
          </div>
        </Link>

        {/* KARTU STATUS TAGIHAN */}
        <Link href="/portal-penghuni/keuangan" style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '20px', position: 'relative', overflow: 'hidden', transition: 'border-color 0.2s', cursor: 'pointer' }} className="hover:border-amber-200">
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: tagihanAktif ? '#b42318' : '#b54708' }}></div>
            <p style={{ margin: '0 0 6px 0', color: '#4b5563', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status Pembayaran</p>
            <h3 style={{ fontSize: '24px', fontWeight: 'bold', margin: '0 0 4px 0', color: '#111827', letterSpacing: '-0.5px' }}>
              {tagihanAktif ? `Rp ${tagihanAktif.jumlah.toLocaleString('id-ID')}` : 'Lunas'}
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: tagihanAktif ? '#b42318' : '#93370d' }}>
              {tagihanAktif ? 'Tagihan tertunda (Cek Detail →)' : 'Semua tagihan lunas'}
            </p>
          </div>
        </Link>

      </div>

      {/* BARIS 2: GRID TAMBAHAN (RINGKASAN TIKET & PENGUMUMAN) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
        
        {/* WIDGET STATUS TIKET BANTUAN TERBARU */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px' }}>
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: 'bold', color: '#111827', margin: '0 0 2px 0' }}>🛠️ Status Tiket Pemeliharaan</h2>
              <p style={{ fontSize: '12px', color: '#4b5563', margin: 0 }}>Pantauan penanganan kendala kamar Anda.</p>
            </div>
            <Link href="/portal-penghuni/bantuan" style={{ fontSize: '12px', color: '#0f766e', textDecoration: 'none', fontWeight: 'bold' }}>
              Lihat Semua →
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {daftarTiket.length === 0 ? (
              <p style={{ color: '#4b5563', fontSize: '13px', margin: 0, padding: '10px 0' }}>Belum ada tiket pemeliharaan aktif.</p>
            ) : (
              daftarTiket.map(t => (
                <div key={t.id} style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', padding: '12px 14px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#111827' }}>Tiket #{t.id}</span>
                    <p style={{ margin: '2px 0 0 0', color: '#4b5563', fontSize: '11px', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.deskripsi}</p>
                  </div>
                  <span style={{ fontSize: '11px', backgroundColor: '#f2f4f7', color: '#93370d', border: '1px solid #d0d5dd', padding: '3px 8px', borderRadius: '10px', fontWeight: 'bold' }}>
                    {t.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* WIDGET PENGUMUMAN OPERASIONAL */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px' }}>
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: 'bold', color: '#111827', margin: '0 0 2px 0' }}>📢 Pengumuman & Informasi</h2>
              <p style={{ fontSize: '12px', color: '#4b5563', margin: 0 }}>Informasi terbaru dari pengelola kos.</p>
            </div>
            <Link href="/portal-penghuni/pengumuman" style={{ fontSize: '12px', color: '#0f766e', textDecoration: 'none', fontWeight: 'bold' }}>
              Lihat Semua →
            </Link>
          </div>
          
          <div style={{ backgroundColor: '#f9fafb', padding: '14px 18px', borderRadius: '8px', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ width: '36px', height: '36px', backgroundColor: '#f2f4f7', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0f766e', fontSize: '16px', flexShrink: 0 }}>
              📢
            </div>
            <div>
              <p style={{ margin: '0 0 2px 0', color: '#111827', fontSize: '13px', fontWeight: '600' }}>Jadwal Pembersihan Filter AC</p>
              <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>Pembersihan rutin bulan ini dilaksanakan hari Sabtu pukul 10:00 WITA.</p>
            </div>
          </div>
        </div>

      </div>

    </div>
  )
}