import { prisma } from '@/lib/prisma'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import BelumPunyaKamar from '@/components/BelumPunyaKamar'
import Link from 'next/link'
import {
  ambilBulanMulaiDiskon,
  filterTagihanPenghuni,
  formatTanggal,
  STATUS_INVOICE_AKTIF,
} from '@/lib/tagihan'
import { FormUnggahBukti } from './FormUnggahBukti'

export default async function KeuanganPenghuniPage() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  if (!userId || userRole !== 'TENANT') redirect('/')
  
  const idUser = parseInt(userId, 10)

  // Mengambil data penghuni, kamar, kontrak, dan seluruh invoice terkait secara komprehensif
  const penghuni = await prisma.penghuni.findUnique({
    where: { userId: idUser },
    include: { 
      kamar: true,
      kontrak: {
        orderBy: { createdAt: 'desc' },
        take: 1
      }
    }
  })
  
  if (!penghuni) return <BelumPunyaKamar judul="Keuangan Saya" />

  const settingProperti = await prisma.setting.findUnique({ where: { key: 'nama_properti' } })
  const namaProperti = settingProperti?.value || 'Gau Deceng Property'

  const [daftarInvoice, mulaiDiskon] = await Promise.all([
    prisma.invoice.findMany({
      where: filterTagihanPenghuni(penghuni),
      orderBy: [{ jatuhTempo: 'asc' }, { id: 'asc' }],
    }),
    ambilBulanMulaiDiskon(),
  ])
  
  // Memisahkan tagihan berdasarkan status untuk kejelasan visual
  // Yang perlu dibayar sekarang: sedang diverifikasi, jatuh tempo dalam 7 hari, atau tagihan terdekat.
  // Bulan-bulan berikutnya dikumpulkan terpisah agar tidak terlihat seperti tunggakan.
  const semuaBelumSelesai = daftarInvoice.filter(inv => STATUS_INVOICE_AKTIF.includes(inv.status))
  const batasDekat = new Date()
  batasDekat.setDate(batasDekat.getDate() + 7)
  const perluSekarang = (inv: (typeof semuaBelumSelesai)[number], urutan: number) =>
    urutan === 0 || inv.status === 'MENUNGGU_VERIFIKASI' || inv.jatuhTempo <= batasDekat
  const tagihanAktif = semuaBelumSelesai.filter(perluSekarang)
  const tagihanMendatang = semuaBelumSelesai.filter((inv, i) => !perluSekarang(inv, i))
  const riwayatLunas = daftarInvoice.filter(inv => inv.status === 'LUNAS').reverse()

  // Informasi Pendukung (Estimasi Diskon / Kamar / Deposit jika relevan)
  const infoKamar = penghuni.kamar

  return (
    <div style={{ padding: '24px 30px', fontFamily: 'inherit', backgroundColor: '#f9fafb', minHeight: '100vh', color: '#111827', boxSizing: 'border-box' }}>
      
      {/* HEADER UTAMA */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#0f766e', fontWeight: 'bold' }}>FINANCIAL SELF-SERVICE ENTERPRISE</span>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', color: '#111827', margin: '4px 0 4px 0' }}>Keuangan & Kuitansi Pembayaran</h1>
          <p style={{ color: '#4b5563', fontSize: '13px', margin: 0 }}>Kelola tagihan sewa, iuran pemeliharaan (maintenance), riwayat diskon, dan unduh e-receipt resmi Kamar {infoKamar?.nomorKamar || '-'}.</p>
        </div>
        {infoKamar && (
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', padding: '10px 18px', borderRadius: '8px', fontSize: '13px', color: '#067647', fontWeight: 'bold', display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-end' }}>
            <span>{namaProperti} • Unit {infoKamar.nomorKamar}</span>
            <span style={{ fontSize: '11px', color: '#4b5563', fontWeight: 'normal' }}>
              Tarif Dasar: Rp {infoKamar.harga.toLocaleString('id-ID')} {infoKamar.hargaTertib ? `| Diskon Sewa (mulai bulan ke-${mulaiDiskon}): Rp ${infoKamar.hargaTertib.toLocaleString('id-ID')}` : ''}
            </span>
          </div>
        )}
      </div>

      {/* GRID UTAMA (KIRI: TAGIHAN AKTIF & UPLOAD, KANAN: RIWAYAT & KUITANSI) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
        
        {/* KOLOM KIRI: TAGIHAN AKTIF / TERTUNDA & VERIFIKASI */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '15px', color: '#111827', margin: 0, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>⏳</span> Tagihan Aktif & Kewajiban Finansial
          </h2>
          
          {tagihanAktif.length === 0 ? (
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #abefc6', borderRadius: '12px', padding: '24px', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#067647' }}></div>
              <span style={{ fontSize: '24px' }}>🎉</span>
              <h3 style={{ color: '#067647', margin: '8px 0 4px 0', fontSize: '16px' }}>Hore! Tidak ada tagihan tertunggak.</h3>
              <p style={{ color: '#4b5563', fontSize: '12px', margin: 0 }}>Semua kewajiban sewa dan pemeliharaan Anda bulan ini telah diselesaikan.</p>
            </div>
          ) : (
            tagihanAktif.map(inv => {
              const isMenungguVerifikasi = inv.status === 'MENUNGGU_VERIFIKASI'

              return (
                <div key={inv.id} style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '20px', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: isMenungguVerifikasi ? '#b54708' : '#b42318' }}></div>
                  
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <span style={{ fontSize: '10px', color: '#4b5563', textTransform: 'uppercase', fontWeight: 'bold' }}>Nominal Kewajiban</span>
                      <h3 style={{ fontSize: '22px', margin: '2px 0 4px 0', color: '#111827', fontWeight: 'bold' }}>Rp {inv.jumlah.toLocaleString('id-ID')}</h3>
                      <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>
                        Jatuh Tempo: {formatTanggal(inv.jatuhTempo)}
                      </p>
                      {inv.keterangan && (
                        <p style={{ margin: '2px 0 0 0', color: '#4b5563', fontSize: '12px' }}>{inv.keterangan}</p>
                      )}
                    </div>
                    <span style={{ backgroundColor: '#f2f4f7', border: '1px solid #d0d5dd', padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 'bold', color: isMenungguVerifikasi ? '#93370d' : '#b42318' }}>
                      {inv.status.replace('_', ' ')}
                    </span>
                  </div>
                  
                  {isMenungguVerifikasi ? (
                    <div style={{ backgroundColor: '#f9fafb', padding: '12px', borderRadius: '8px', color: '#93370d', fontSize: '12px', border: '1px solid #d0d5dd', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span>⏳</span>
                        <span>Bukti transfer telah dikirim dan sedang dalam antrean verifikasi operator.</span>
                      </div>
                      {inv.buktiBayarUrl && (
                        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '4px' }}>
                          <a href={inv.buktiBayarUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#0f766e', fontSize: '11px', textDecoration: 'underline', fontWeight: 'bold' }}>
                            🔍 Pratinjau Bukti Terunggah
                          </a>
                        </div>
                      )}
                    </div>
                  ) : (
                    // Komponen Interaktif Unggah Bukti (Client Component terpisah)
                    <FormUnggahBukti invoiceId={inv.id} />
                  )}
                </div>
              )
            })
          )}

          {tagihanMendatang.length > 0 && (
            <details style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '16px 20px' }}>
              <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: 'bold', color: '#374151' }}>
                Jadwal bulan berikutnya ({tagihanMendatang.length}), boleh dibayar lebih awal
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '14px' }}>
                {tagihanMendatang.map(inv => (
                  <div key={inv.id} style={{ borderTop: '1px solid #e5e7eb', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <p style={{ margin: 0, fontSize: '13px', color: '#111827' }}>
                      <strong>Rp {inv.jumlah.toLocaleString('id-ID')}</strong> • Jatuh tempo {formatTanggal(inv.jatuhTempo)}
                      {inv.keterangan ? ` • ${inv.keterangan}` : ''}
                    </p>
                    <FormUnggahBukti invoiceId={inv.id} />
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>

        {/* KOLOM KANAN: RIWAYAT PEMBAYARAN & E-RECEIPT */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h2 style={{ fontSize: '15px', color: '#111827', margin: 0, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>📚</span> Riwayat & Kuitansi Digital (E-Receipt)
          </h2>
          
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead style={{ backgroundColor: '#f2f4f7', color: '#4b5563', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                <tr>
                  <th style={{ padding: '14px 16px' }}>Detail Invoice</th>
                  <th style={{ padding: '14px 16px' }}>Tanggal Lunas</th>
                  <th style={{ padding: '14px 16px' }}>Nominal</th>
                  <th style={{ padding: '14px 16px', textAlign: 'center' }}>Aksi Kuitansi</th>
                </tr>
              </thead>
              <tbody>
                {riwayatLunas.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: '28px', textAlign: 'center', color: '#4b5563', fontSize: '12px' }}>
                      Belum ada riwayat pembayaran lunas.
                    </td>
                  </tr>
                ) : (
                  riwayatLunas.map(inv => (
                    <tr key={inv.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ fontWeight: 'bold', color: '#111827' }}>Invoice #{inv.id}</span>
                        <p style={{ margin: '2px 0 0 0', color: '#4b5563', fontSize: '11px' }}>Unit {infoKamar?.nomorKamar}</p>
                      </td>
                      <td style={{ padding: '14px 16px', color: '#374151' }}>
                        {inv.tanggalBayar ? formatTanggal(inv.tanggalBayar, 'short') : '-'}
                      </td>
                      <td style={{ padding: '14px 16px', color: '#067647', fontWeight: 'bold' }}>
                        Rp {inv.jumlah.toLocaleString('id-ID')}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                        {/* Navigasi SPA murni tanpa target="_blank" */}
                        <Link 
                          href={`/portal-penghuni/keuangan/cetak/${inv.id}`} 
                          style={{ backgroundColor: '#f2f4f7', color: '#0f766e', border: '1px solid #d0d5dd', padding: '6px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', textDecoration: 'none', display: 'inline-block' }}
                        >
                          🖨️ Buka Kuitansi
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  )
}