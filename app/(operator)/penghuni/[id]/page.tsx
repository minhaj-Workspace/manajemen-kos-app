import { prisma } from '@/lib/prisma'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function DetailPenghuniPage({ params }: { params: Promise<{ id: string }> }) {
  // 1. Validasi Akses
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()

  if (userRole !== 'operator' && userRole !== 'owner') {
    redirect('/')
  }

  // 2. Proteksi Crash Parameter URL
  const resolvedParams = await params
  const penghuniId = parseInt(resolvedParams.id, 10)

  if (isNaN(penghuniId)) {
    return (
      <main className="p-4 md:p-8 min-h-screen bg-gray-50 flex justify-center items-center">
        <div className="bg-white border border-gray-200 p-8 rounded-xl text-center shadow-xl">
          <h2 className="text-red-700 font-bold text-xl mb-4">ID Penghuni Tidak Valid</h2>
          <Link href="/penghuni" className="text-teal-700 hover:text-teal-700 font-bold transition-colors">
            &larr; Kembali ke Daftar Penghuni
          </Link>
        </div>
      </main>
    )
  }

  // 3. Pengambilan Data Mutakhir
  const penghuni = await prisma.penghuni.findUnique({
    where: { id: penghuniId },
    include: {
      kamar: true,
      user: true,
      kontrak: {
        orderBy: { createdAt: 'desc' }
      },
      invoices: { 
        orderBy: { createdAt: 'desc' }
      }
    }
  })

  if (!penghuni) {
    return (
      <main className="p-4 md:p-8 min-h-screen bg-gray-50 flex justify-center items-center">
        <div className="bg-white border border-gray-200 p-8 rounded-xl text-center shadow-xl">
          <h2 className="text-amber-800 font-bold text-xl mb-4">Data Penghuni Tidak Ditemukan</h2>
          <Link href="/penghuni" className="text-teal-700 hover:text-teal-700 font-bold transition-colors">
            &larr; Kembali ke Daftar Penghuni
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="p-4 md:p-6 lg:p-8 min-h-screen bg-gray-50 text-gray-900 flex flex-col gap-6">
      
      {/* Header Halaman */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end border-b border-gray-200 pb-5 gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-2 flex items-center gap-2">
            👤 Profil Detail Penghuni
          </h1>
          <p className="text-sm text-gray-600 m-0">
            Informasi lengkap identitas, riwayat kontrak sewa, dan riwayat tagihan pribadi.
          </p>
        </div>
        
        <Link 
          href="/penghuni" 
          className="bg-gray-100 hover:bg-gray-200 text-gray-900 border border-gray-300 px-4 py-2 rounded-lg text-sm font-bold transition-colors flex items-center shrink-0 w-fit"
        >
          &larr; Kembali ke Daftar
        </Link>
      </div>

      {/* Kartu Informasi Utama Penghuni (Bento Grid) */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-8 shadow-xl">
        <div className="flex items-center gap-4 border-b border-gray-200 pb-5 mb-5">
          <div className="w-14 h-14 bg-teal-50 text-teal-700 rounded-full flex items-center justify-center text-2xl font-bold border border-teal-200 shrink-0">
            {penghuni.nama.charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-gray-900 m-0">{penghuni.nama}</h2>
            {penghuni.isAkunUtama && (
              <span className="inline-block mt-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                Penghuni Utama (Pemegang Akun)
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Nomor WhatsApp / HP</span>
            <span className="text-base font-bold text-gray-900">{penghuni.nomorHp}</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">NIK (KTP)</span>
            <span className="text-base font-bold text-gray-900">{penghuni.nik || '-'}</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Lokasi Saat Ini</span>
            <span className="text-base font-bold text-teal-700">
              {penghuni.kamar ? `Kamar ${penghuni.kamar.nomorKamar} (${penghuni.kamar.tipe})` : 'Telah Check-out'}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Terdaftar Sejak</span>
            <span className="text-base font-bold text-gray-900">
              {new Date(penghuni.tanggalMasuk).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </div>
        </div>

        {/* FITUR BARU: Rendering Dokumen KTP (Base64 Image) */}
        <div className="mt-8 pt-6 border-t border-gray-200">
          <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-3 block">Dokumen Identitas (KTP)</span>
          {penghuni.fotoKtp ? (
            <div className="bg-gray-50 p-2 rounded-lg border border-gray-200 inline-block">
              {/* Karena fotoKtp sudah berupa format "data:image/jpeg;base64,...", bisa langsung dipanggil di tag img */}
              <img 
                src={penghuni.fotoKtp} 
                alt={`KTP ${penghuni.nama}`} 
                className="max-w-full md:max-w-md h-auto max-h-64 object-contain rounded shadow-lg"
              />
            </div>
          ) : (
            <div className="text-sm text-gray-600 italic bg-gray-50 p-4 rounded-lg border border-gray-200 border-dashed max-w-md text-center">
              Belum ada arsip KTP yang diunggah.
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        
        {/* Riwayat Kontrak Sewa */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
          <h3 className="text-lg font-bold text-gray-900 mb-4 pb-3 border-b border-gray-200 flex items-center gap-2">
            📄 Riwayat Kontrak Pribadi
          </h3>
          
          <div className="flex flex-col gap-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
            {(!penghuni.kontrak || penghuni.kontrak.length === 0) ? (
              <div className="text-center p-6 border border-dashed border-gray-200 rounded-lg text-gray-600 text-sm">
                Belum ada data kontrak tercatat.
              </div>
            ) : (
              penghuni.kontrak.map((ktr) => (
                <div key={ktr.id} className="bg-gray-50 border border-gray-200 rounded-lg p-4 flex justify-between items-center hover:border-gray-300 transition-colors">
                  <div className="flex flex-col gap-1">
                    <span className="font-bold text-gray-900 text-sm">
                      Durasi: {ktr.durasiBulan} Bulan
                    </span>
                    <span className="text-[11px] text-gray-600">
                      Mulai: {new Date(ktr.tanggalMulai).toLocaleDateString('id-ID')} • ID: #{ktr.id}
                    </span>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                    ktr.status === 'AKTIF' 
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                      : 'bg-gray-100 text-gray-600 border-gray-300'
                  }`}>
                    {ktr.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Riwayat Tagihan / Invoice */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
          <h3 className="text-lg font-bold text-gray-900 mb-4 pb-3 border-b border-gray-200 flex items-center gap-2">
            💰 Riwayat Tagihan Pribadi
          </h3>
          
          <div className="overflow-x-auto custom-scrollbar">
            {(!penghuni.invoices || penghuni.invoices.length === 0) ? (
              <div className="text-center p-6 border border-dashed border-gray-200 rounded-lg text-gray-600 text-sm">
                Belum ada tagihan terbit untuk penghuni ini.
              </div>
            ) : (
              <table className="w-full text-left text-sm text-gray-700 min-w-[500px]">
                <thead className="text-[10px] uppercase tracking-wider text-gray-600 border-b border-gray-200 bg-gray-50">
                  <tr>
                    <th className="p-3 font-semibold">Invoice</th>
                    <th className="p-3 font-semibold">Nominal</th>
                    {/* FITUR BARU: Menampilkan Metode Pembayaran */}
                    <th className="p-3 font-semibold">Metode</th>
                    <th className="p-3 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {penghuni.invoices.map((inv: any) => (
                    <tr key={inv.id} className="hover:bg-gray-100 transition-colors">
                      <td className="p-3">
                        <div className="font-bold text-gray-900">#{inv.id}</div>
                        <div className="text-[11px] text-gray-600 mt-0.5">
                          Tempo: {new Date(inv.jatuhTempo).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                        </div>
                      </td>
                      <td className="p-3 font-bold text-teal-700">
                        Rp {inv.jumlah.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3">
                        <div className="text-xs font-semibold text-gray-700">
                          {inv.metodePembayaran || '-'}
                        </div>
                        {inv.tanggalBayar && (
                          <div className="text-[10px] text-gray-600">
                            {new Date(inv.tanggalBayar).toLocaleDateString('id-ID')}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-1 rounded text-[10px] font-bold border uppercase tracking-wider ${
                          inv.status === 'LUNAS' 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                            : inv.status === 'MENUNGGU_VERIFIKASI'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : inv.status === 'DIBATALKAN'
                            ? 'bg-gray-100 text-gray-600 border-gray-300'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}>
                          {inv.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

      </div>
    </main>
  )
}