import { prisma } from '@/lib/prisma'
import { penghuniSaya } from '@/lib/akses'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { revalidatePath } from 'next/cache'

// ==========================================
// SERVER ACTION (Enum Mutakhir: MENUNGGU_VERIFIKASI)
// ==========================================
async function bayarTagihanAction(formData: FormData) {
  'use server'
  const invoiceId = parseInt(formData.get('invoiceId') as string, 10)
  const fileBukti = formData.get('buktiBayar') as File | null
  
  const buktiBayarUrl = fileBukti && fileBukti.size > 0 ? fileBukti.name : "bukti-transfer.jpg"
  
  const penghuni = await penghuniSaya()

  // Hanya tagihan milik sendiri (atau kamar sendiri) yang belum lunas
  await prisma.invoice.updateMany({
    where: {
      id: invoiceId,
      status: { in: ['BELUM_LUNAS', 'MENUNGGU_VERIFIKASI'] },
      OR: [{ penghuniId: penghuni.id }, ...(penghuni.kamarId ? [{ kamarId: penghuni.kamarId }] : [])]
    },
    data: {
      status: 'MENUNGGU_VERIFIKASI', // Enum Mutakhir
      buktiBayarUrl: buktiBayarUrl
    }
  })

  revalidatePath('/pembayaran')
  revalidatePath('/verifikasi')
}

// ==========================================
// KOMPONEN HALAMAN PEMBAYARAN PENGHUNI
// ==========================================
export default async function PembayaranPenghuniPage() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  // Validasi role dengan Enum 'TENANT'
  if (!userId || userRole !== 'TENANT') {
    redirect('/')
  }

  // Cari data penghuni beserta kamarnya
  const penghuni = await prisma.penghuni.findFirst({
    where: { userId: parseInt(userId, 10) },
    include: { kamar: true }
  })

  // Validasi jika penghuni tidak ditemukan atau belum memiliki kamar
  if (!penghuni || !penghuni.kamarId) {
    return (
      <main style={{ padding: '40px 20px', fontFamily: 'inherit', textAlign: 'center', color: '#111827', backgroundColor: '#f9fafb', minHeight: '100vh' }}>
        <h1 style={{ fontSize: '20px', color: '#b42318' }}>⚠️ Akun Belum Terikat Kamar</h1>
        <p style={{ color: '#4b5563', fontSize: '14px', marginBottom: '20px' }}>Anda belum terdaftar di kamar manapun atau sedang dalam status check-out.</p>
        <Link href="/" style={{ backgroundColor: '#0f766e', color: '#ffffff', padding: '10px 16px', borderRadius: '8px', textDecoration: 'none', fontWeight: 'bold', fontSize: '13px' }}>
          ← Kembali ke Beranda
        </Link>
      </main>
    )
  }

  // Ambil semua riwayat invoice untuk kamar ini
  const semuaTagihan = await prisma.invoice.findMany({
    where: { kamarId: penghuni.kamarId },
    orderBy: { jatuhTempo: 'asc' }
  })

  // Pemfilteran status menggunakan Enum 'LUNAS'
  const tagihanAktif = semuaTagihan.filter((inv) => inv.status === 'BELUM_LUNAS' || inv.status === 'MENUNGGU_VERIFIKASI')
  const riwayatLunas = semuaTagihan.filter((inv) => inv.status === 'LUNAS')

  const nomorKamarTeks = penghuni.kamar?.nomorKamar || '-'

  return (
    <main style={{ padding: '30px 20px', fontFamily: 'inherit', maxWidth: '600px', margin: '0 auto', backgroundColor: '#f9fafb', minHeight: '100vh', color: '#111827', boxSizing: 'border-box' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', margin: '0 0 5px 0', color: '#111827' }}>
            💳 Keuangan Saya
          </h1>
          <p style={{ color: '#4b5563', margin: 0, fontSize: '14px' }}>
            Kelola tagihan dan riwayat pembayaran Kamar {nomorKamarTeks}.
          </p>
        </div>
        <Link 
          href="/" 
          style={{ backgroundColor: '#e4e7ec', color: '#111827', padding: '8px 12px', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold', fontSize: '12px' }}
        >
          ← Beranda
        </Link>
      </div>

      {/* Bagian 1: Tagihan Aktif / Menunggu Pembayaran */}
      <h2 style={{ fontSize: '18px', color: '#111827', marginBottom: '15px', borderBottom: '1px solid #e5e7eb', paddingBottom: '10px' }}>
        Tagihan Saat Ini
      </h2>

      {tagihanAktif.length === 0 ? (
        <div style={{ backgroundColor: '#ecfdf3', border: '1px solid #abefc6', borderRadius: '8px', padding: '20px', marginBottom: '30px', textAlign: 'center' }}>
          <p style={{ color: '#067647', margin: 0, fontSize: '14px', fontWeight: 'bold' }}>
            🎉 Hore! Tidak ada tagihan yang tertunggak.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '15px', marginBottom: '30px' }}>
          {tagihanAktif.map((inv) => (
            <div key={inv.id} style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px' }}>
                <div>
                  <h3 style={{ margin: '0 0 5px 0', color: '#111827', fontSize: '18px' }}>Sewa Bulanan</h3>
                  <p style={{ margin: 0, color: '#b42318', fontSize: '13px' }}>
                    Jatuh tempo: {new Date(inv.jatuhTempo).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                </div>
                <h3 style={{ margin: 0, color: '#067647', fontSize: '20px' }}>
                  Rp {inv.jumlah.toLocaleString('id-ID')}
                </h3>
              </div>

              {/* Pemeriksaan status menggunakan Enum 'MENUNGGU_VERIFIKASI' */}
              {inv.status === 'MENUNGGU_VERIFIKASI' ? (
                <div style={{ backgroundColor: '#fffaeb', color: '#93370d', padding: '12px', borderRadius: '6px', textAlign: 'center', fontSize: '13px', fontWeight: 'bold' }}>
                  ⏳ Pembayaran sedang diverifikasi oleh Operator.
                </div>
              ) : (
                <form action={bayarTagihanAction} style={{ backgroundColor: '#f2f4f7', padding: '15px', borderRadius: '8px', marginTop: '15px' }}>
                  <p style={{ margin: '0 0 10px 0', color: '#111827', fontSize: '13px', fontWeight: 'bold' }}>Konfirmasi Pembayaran</p>
                  <p style={{ margin: '0 0 10px 0', color: '#4b5563', fontSize: '12px' }}>Silakan transfer ke rekening <strong>BCA 1234567890 a.n Kos-App</strong>, lalu unggah bukti bayar di bawah ini.</p>
                  
                  <input type="hidden" name="invoiceId" value={inv.id} />
                  <input 
                    type="file" 
                    name="buktiBayar"
                    required
                    accept="image/*"
                    style={{ display: 'block', width: '100%', padding: '8px', marginBottom: '15px', color: '#111827', backgroundColor: '#ffffff', border: '1px solid #d0d5dd', borderRadius: '4px', fontSize: '12px' }}
                  />
                  <button 
                    type="submit"
                    style={{ width: '100%', backgroundColor: '#0f766e', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px' }}
                  >
                    Kirim Bukti Pembayaran
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Bagian 2: Riwayat Pembayaran (Lunas) */}
      <h2 style={{ fontSize: '18px', color: '#111827', marginBottom: '15px', borderBottom: '1px solid #e5e7eb', paddingBottom: '10px' }}>
        Riwayat Pembayaran
      </h2>

      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
        {riwayatLunas.length === 0 ? (
          <p style={{ padding: '20px', textAlign: 'center', color: '#4b5563', margin: 0, fontStyle: 'italic', fontSize: '13px' }}>
            Belum ada riwayat pembayaran yang lunas.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', color: '#374151', fontSize: '13px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f2f4f7', color: '#111827', borderBottom: '1px solid #d0d5dd' }}>
                  <th style={{ padding: '12px 15px' }}>ID</th>
                  <th style={{ padding: '12px 15px' }}>Tanggal Jatuh Tempo</th>
                  <th style={{ padding: '12px 15px' }}>Nominal</th>
                  <th style={{ padding: '12px 15px', textAlign: 'center' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {riwayatLunas.map((inv) => (
                  <tr key={inv.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                    <td style={{ padding: '12px 15px', fontWeight: 'bold' }}>#{inv.id}</td>
                    <td style={{ padding: '12px 15px' }}>
                      {new Date(inv.jatuhTempo).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </td>
                    <td style={{ padding: '12px 15px', fontWeight: 'bold', color: '#067647' }}>
                      Rp {inv.jumlah.toLocaleString('id-ID')}
                    </td>
                    <td style={{ padding: '12px 15px', textAlign: 'center' }}>
                      <span style={{ backgroundColor: '#067647', color: '#ffffff', padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 'bold' }}>
                        Lunas
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </main>
  )
}