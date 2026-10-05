import { prisma } from '@/lib/prisma'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import Link from 'next/link'
// PERBAIKAN: Mengimpor komponen tombol cetak dan hapus yang baru kita buat
import { CatatPengeluaranButton, PrintReportButton, DeletePengeluaranForm } from '@/components/KeuanganClientActions'

// ==========================================
// SERVER ACTIONS KEUANGAN & PRIVE (Aman)
// ==========================================
async function tambahPengeluaranAction(formData: FormData) {
  'use server'
  
  // Proteksi & Dapatkan ID User yang mencatat
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()
  const userIdStr = cookieStore.get('user_id')?.value

  if (userRole !== 'operator' && userRole !== 'owner') {
    throw new Error('Akses ditolak')
  }

  const kategori = formData.get('kategori') as string
  const keterangan = formData.get('keterangan') as string
  
  // PERBAIKAN: Membaca input teks (dengan titik) dan mem-parsing ke angka murni anti-error
  const jumlahRaw = formData.get('jumlah') as string
  const jumlah = parseInt(jumlahRaw.replace(/[^0-9]/g, ''), 10) || 0

  if (!kategori || jumlah <= 0) return

  try {
    await prisma.pengeluaran.create({
      data: {
        kategori,
        jumlah,
        keterangan: keterangan || '-',
        // Relasi ke User pencatat (jika ID tersedia)
        dicatatOlehId: userIdStr ? parseInt(userIdStr) : null 
      }
    })
    revalidatePath('/laporan-keuangan')
  } catch (error) {
    console.error("Gagal mencatat pengeluaran:", error)
  }
}

// FITUR BARU: Menghapus Kas Keluar yang salah input (Void)
async function hapusPengeluaranAction(formData: FormData) {
  'use server'
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()
  
  if (userRole !== 'owner' && userRole !== 'operator') throw new Error('Akses ditolak')

  const id = parseInt(formData.get('id') as string)
  if (isNaN(id)) return

  try {
    await prisma.pengeluaran.delete({ where: { id } })
    revalidatePath('/laporan-keuangan')
  } catch (error) {
    console.error("Gagal menghapus pengeluaran:", error)
  }
}

interface PageProps {
  searchParams: Promise<{ search?: string }>
}

// ==========================================
// KOMPONEN UTAMA LAPORAN KEUANGAN
// ==========================================
export default async function LaporanKeuanganPage({ searchParams }: PageProps) {
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()

  if (userRole !== 'operator' && userRole !== 'owner') {
    redirect('/')
  }

  const resolvedSearchParams = await searchParams
  const keyword = resolvedSearchParams.search || ''

  // 1. Ambil data Invoice dengan relasi langsung ke penghuni dan kamar
  const daftarInvoice = await prisma.invoice.findMany({
    where: keyword ? {
      OR: [
        { kamar: { nomorKamar: { contains: keyword, mode: 'insensitive' } } },
        { penghuni: { nama: { contains: keyword, mode: 'insensitive' } } }
      ]
    } : undefined,
    include: {
      kamar: true,
      penghuni: true 
    },
    orderBy: { createdAt: 'desc' }
  })

  // 2. Ambil data Maintenance selesai yang murni ditanggung oleh Pengelola (Beban Kas Kos)
  const daftarMaintenance = await prisma.maintenance.findMany({
    where: { 
      estimasiBiaya: { not: null }, 
      status: { in: ['SELESAI', 'RESOLVED'] },
      tanggungJawab: 'Pengelola' 
    }
  })
  const totalBiayaMaintenance = daftarMaintenance.reduce((acc, m) => acc + (m.estimasiBiaya || 0), 0)

  // 3. Ambil data Pengeluaran & Prive Owner dengan filter pencarian keterangan/kategori
  const daftarPengeluaran = await prisma.pengeluaran.findMany({
    where: keyword ? {
      OR: [
        { kategori: { contains: keyword, mode: 'insensitive' } },
        { keterangan: { contains: keyword, mode: 'insensitive' } }
      ]
    } : undefined,
    include: { pencatat: true }, 
    orderBy: { tanggal: 'desc' }
  })

  // 4. Statistik Finansial
  const semuaInvoiceLunas = await prisma.invoice.findMany({ where: { status: 'LUNAS' } })
  const totalLunas = semuaInvoiceLunas.reduce((acc, inv) => acc + inv.jumlah, 0)

  const semuaInvoiceTagihan = await prisma.invoice.findMany()
  const totalBelumLunas = semuaInvoiceTagihan
    .filter((inv) => inv.status !== 'LUNAS')
    .reduce((acc, inv) => acc + inv.jumlah, 0)

  const semuaPengeluaranRutinDB = await prisma.pengeluaran.findMany()
  
  // PERBAIKAN: Mengecualikan Pengembalian Deposit dari hitungan Laba Bersih
  const totalGlobalOperasional = semuaPengeluaranRutinDB
    .filter(p => p.kategori !== 'Prive Owner' && p.kategori !== 'Pengembalian Deposit')
    .reduce((acc, p) => acc + p.jumlah, 0)
  
  const totalGlobalPrive = semuaPengeluaranRutinDB
    .filter(p => p.kategori === 'Prive Owner')
    .reduce((acc, p) => acc + p.jumlah, 0)

  const totalSemuaBeban = totalBiayaMaintenance + totalGlobalOperasional
  const labaBersih = totalLunas - totalSemuaBeban

  // 5. Fitur Keuangan Pintar (Smart Guard / Safe to Withdraw)
  const batasAmanPrive = labaBersih > 0 ? (labaBersih * 0.70) - totalGlobalPrive : 0

  return (
    // PERBAIKAN: Menambahkan print:bg-white dan print:text-black agar bersih saat diprint
    <main className="p-4 md:p-6 lg:p-8 min-h-screen bg-slate-950 font-sans text-slate-100 flex flex-col gap-8 print:bg-white print:text-black print:p-0">
      
      {/* Header Halaman & Search */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end border-b border-slate-800 print:border-gray-300 pb-5 gap-4">
        <div>
          <span className="text-xs uppercase tracking-widest text-sky-400 font-bold print:text-gray-500">
            Financial Management & Cashflow Guard
          </span>
          <h1 className="text-2xl md:text-3xl font-bold text-white mt-1 mb-2 print:text-black">
            📊 Laporan Keuangan & Proteksi Kas
          </h1>
          <p className="text-sm text-slate-400 print:hidden">
            {keyword ? `Hasil pencarian untuk: "${keyword}"` : 'Kelola kas masuk, catat penarikan prive owner, dan pantau batas aman arus kas.'}
          </p>
          {/* Teks khusus print */}
          <p className="text-sm text-gray-500 hidden print:block mt-2">
            Dicetak pada: {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        
        <div className="flex gap-3 items-center flex-wrap print:hidden">
          {/* FITUR BARU: Tombol Cetak PDF */}
          <PrintReportButton />

          <form method="GET" className="flex gap-2 w-full md:w-auto">
            <input 
              type="text" 
              name="search" 
              defaultValue={keyword} 
              placeholder="Cari kamar, nama..." 
              className="bg-slate-900 border border-slate-800 text-white px-3 py-2 rounded-lg text-sm focus:ring-2 focus:ring-sky-500 outline-none w-full md:w-48"
            />
            <button type="submit" className="bg-sky-500 hover:bg-sky-400 text-slate-950 px-4 py-2 rounded-lg text-sm font-bold transition-colors shrink-0">
              Cari
            </button>
          </form>

          {keyword && (
            <Link href="/laporan-keuangan" className="bg-slate-800 hover:bg-slate-700 text-sky-400 border border-slate-700 px-4 py-2 rounded-lg text-sm font-bold transition-colors flex items-center shrink-0">
              ✕ Reset
            </Link>
          )}
        </div>
      </div>

      {/* Kartu Ringkasan Keuangan (Bento Grid Pintar) */}
      {/* Ditambahkan print:border-gray-300 agar bingkai tetap terlihat rapi di kertas putih */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 print:grid-cols-4 print:gap-2">
        
        {/* Laba Bersih */}
        <div className={`relative overflow-hidden rounded-xl p-5 md:p-6 border ${labaBersih >= 0 ? 'bg-emerald-900/10 border-emerald-500/20' : 'bg-red-900/10 border-red-500/20'} print:border-gray-300 print:bg-transparent`}>
          <div className={`absolute top-0 left-0 w-1 h-full ${labaBersih >= 0 ? 'bg-emerald-500' : 'bg-red-500'} print:hidden`}></div>
          <p className={`text-xs font-bold uppercase tracking-wide mb-2 ${labaBersih >= 0 ? 'text-emerald-400' : 'text-red-400'} print:text-gray-800`}>Laba Bersih Riil</p>
          <h2 className="text-2xl md:text-3xl font-bold text-white m-0 print:text-black">Rp {labaBersih.toLocaleString('id-ID')}</h2>
          <p className="text-xs text-slate-400 mt-1 print:hidden">Pendapatan dikurangi total beban</p>
        </div>

        {/* Safe to Withdraw (Prive) */}
        <div className="relative overflow-hidden rounded-xl p-5 md:p-6 border bg-slate-900 border-sky-500/30 print:border-gray-300 print:bg-transparent">
          <div className="absolute top-0 left-0 w-1 h-full bg-sky-400 print:hidden"></div>
          <p className="text-xs font-bold uppercase tracking-wide mb-2 text-sky-400 print:text-gray-800">Safe to Withdraw (Prive)</p>
          <h2 className="text-2xl md:text-3xl font-bold text-white m-0 print:text-black">Rp {batasAmanPrive > 0 ? batasAmanPrive.toLocaleString('id-ID') : 0}</h2>
          <p className="text-xs text-slate-400 mt-1 print:hidden">Batas aman dana ditarik owner</p>
        </div>

        {/* Total Kas Masuk */}
        <div className="relative overflow-hidden rounded-xl p-5 md:p-6 border bg-slate-900 border-slate-800 print:border-gray-300 print:bg-transparent">
          <div className="absolute top-0 left-0 w-1 h-full bg-emerald-400 print:hidden"></div>
          <p className="text-xs font-bold uppercase tracking-wide mb-2 text-emerald-400 print:text-gray-800">Total Kas Masuk (Lunas)</p>
          <h2 className="text-2xl md:text-3xl font-bold text-white m-0 print:text-black">Rp {totalLunas.toLocaleString('id-ID')}</h2>
          <p className="text-xs text-slate-400 mt-1 print:hidden">Dari tagihan terverifikasi</p>
        </div>

        {/* Total Pengeluaran */}
        <div className="relative overflow-hidden rounded-xl p-5 md:p-6 border bg-slate-900 border-slate-800 print:border-gray-300 print:bg-transparent">
          <div className="absolute top-0 left-0 w-1 h-full bg-red-400 print:hidden"></div>
          <p className="text-xs font-bold uppercase tracking-wide mb-2 text-red-400 print:text-gray-800">Total Beban & Prive</p>
          <h2 className="text-2xl md:text-3xl font-bold text-white m-0 print:text-black">Rp {(totalSemuaBeban + totalGlobalPrive).toLocaleString('id-ID')}</h2>
          <p className="text-xs text-slate-400 mt-1 print:hidden">Bbn: Rp {totalSemuaBeban.toLocaleString('id-ID')} • Prv: Rp {totalGlobalPrive.toLocaleString('id-ID')}</p>
        </div>

      </div>

      {/* GRID INPUT PENGELUARAN & RIWAYAT PENGELUARAN / PRIVE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        
        {/* FORM CATAT PENGELUARAN / PENARIKAN OWNER (Hilang saat diprint) */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 md:p-6 shadow-xl print:hidden">
          <h3 className="text-lg font-bold text-white mb-1">📝 Catat Kas Keluar / Prive</h3>
          <p className="text-xs text-slate-400 mb-5">Catat pengeluaran tunai/transfer operasional atau penarikan dana oleh owner.</p>

          <form action={tambahPengeluaranAction} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">Kategori Transaksi</label>
              <select name="kategori" required className="w-full bg-slate-950 border border-slate-700 text-white p-3 rounded-lg text-sm focus:ring-2 focus:ring-sky-500 outline-none appearance-none">
                <option value="Operasional">Operasional Rutin (Listrik, Air, Wifi...)</option>
                <option value="A1 - Perawatan Rutin">A1 - Perawatan Rutin (Lampu, Kran)</option>
                <option value="A2 - Perbaikan Struktur">A2 - Perbaikan Struktur (Bocor, Atap)</option>
                <option value="Pengembalian Deposit">Pengembalian Deposit (Titipan)</option>
                <option value="Prive Owner">Prive Owner (Penarikan Dana / Profit)</option>
                <option value="Lainnya">Pengeluaran Lainnya</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">Nominal (Rp)</label>
              {/* PERBAIKAN: Type text agar titik bisa diketik bebas */}
              <input type="text" name="jumlah" required placeholder="Contoh: 750.000" className="w-full bg-slate-950 border border-slate-700 text-white p-3 rounded-lg text-sm focus:ring-2 focus:ring-sky-500 outline-none" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">Keterangan / Metode</label>
              <input type="text" name="keterangan" placeholder="Contoh: Beli token listrik (Tunai)" className="w-full bg-slate-950 border border-slate-700 text-white p-3 rounded-lg text-sm focus:ring-2 focus:ring-sky-500 outline-none" />
            </div>

            <CatatPengeluaranButton />
          </form>
        </div>

        {/* RIWAYAT PENGELUARAN & PRIVE */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 md:p-6 shadow-xl print:bg-transparent print:border-none print:shadow-none print:p-0">
          <h3 className="text-lg font-bold text-white mb-1 print:text-black">📋 Riwayat Kas Keluar ({daftarPengeluaran.length})</h3>
          <p className="text-xs text-slate-400 mb-5 print:hidden">Daftar pengeluaran operasional dan penarikan yang tercatat.</p>

          <div className="flex flex-col gap-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar print:max-h-full print:overflow-visible">
            {daftarPengeluaran.map((p) => {
              const isPrive = p.kategori === 'Prive Owner'
              return (
                <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-lg p-4 flex justify-between items-center hover:border-slate-700 transition-colors print:bg-transparent print:border-b print:border-gray-300 print:rounded-none print:px-0">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider print:border print:border-gray-400 print:text-gray-800 print:bg-transparent ${
                        isPrive ? 'bg-sky-900/30 text-sky-400 border border-sky-800/50' : 'bg-red-900/30 text-red-400 border border-red-800/50'
                      }`}>
                        {p.kategori}
                      </span>
                      <span className="text-[11px] text-slate-500 print:text-gray-600">
                        {new Date(p.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    <p className="text-sm text-white m-0 print:text-black">{p.keterangan}</p>
                    {p.pencatat && (
                      <p className="text-[10px] text-slate-500 m-0 print:text-gray-500">Dicatat oleh: {p.pencatat.namaLengkap || p.pencatat.email}</p>
                    )}
                  </div>
                  
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-sm font-bold text-red-400 shrink-0 ml-3 print:text-black">
                      - Rp {p.jumlah.toLocaleString('id-ID')}
                    </span>
                    {/* FITUR BARU: Form Hapus (Otomatis hilang di cetak berkat class print:hidden di komponennya) */}
                    <DeletePengeluaranForm id={p.id} hapusAction={hapusPengeluaranAction} />
                  </div>
                </div>
              )
            })}

            {daftarPengeluaran.length === 0 && (
              <div className="text-center p-8 text-slate-500 text-sm border border-dashed border-slate-800 rounded-lg print:border-gray-300">
                Belum ada riwayat pengeluaran yang tercatat.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Tabel Riwayat Transaksi / Invoice */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 md:p-6 shadow-xl print:bg-transparent print:border-none print:shadow-none print:p-0">
        <div className="flex flex-col md:flex-row justify-between md:items-center border-b border-slate-800 pb-4 mb-4 gap-2 print:border-gray-300">
          <h2 className="text-lg font-bold text-white m-0 print:text-black">
            Riwayat Rinci Tagihan & Pendapatan ({daftarInvoice.length})
          </h2>
          <span className="text-xs text-slate-400 print:hidden">
            Potensi Piutang Belum Lunas: <strong className="text-yellow-500 text-sm">Rp {totalBelumLunas.toLocaleString('id-ID')}</strong>
          </span>
        </div>

        {daftarInvoice.length === 0 ? (
          <div className="text-center p-10 border border-dashed border-slate-800 rounded-lg print:border-gray-300">
            <p className="text-slate-500 text-sm m-0">Belum ada catatan transaksi keuangan.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300 min-w-[600px] print:text-black">
              <thead className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-800 bg-slate-950/50 print:bg-transparent print:border-gray-400 print:text-gray-800">
                <tr>
                  <th className="p-4 font-semibold">ID Inv</th>
                  <th className="p-4 font-semibold">Kamar & Penghuni Utama</th>
                  <th className="p-4 font-semibold">Jumlah Tagihan</th>
                  <th className="p-4 font-semibold">Jatuh Tempo</th>
                  {/* PERBAIKAN: Kolom baru untuk Metode & Bukti Bayar */}
                  <th className="p-4 font-semibold">Metode & Bukti</th>
                  <th className="p-4 font-semibold text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 print:divide-gray-300">
                {daftarInvoice.map((inv) => {
                  const nomorKamarTeks = inv.kamar?.nomorKamar ? `Kamar ${inv.kamar.nomorKamar}` : '[Kamar Arsip]'
                  const namaPenghuniTeks = inv.penghuni?.nama || 'Tanpa Nama Penghuni'

                  return (
                    <tr key={inv.id} className="hover:bg-slate-800/30 transition-colors print:hover:bg-transparent">
                      <td className="p-4 font-bold text-slate-400 print:text-gray-600">#{inv.id}</td>
                      <td className="p-4">
                        <div className="font-bold text-white print:text-black">{nomorKamarTeks}</div>
                        <div className="text-xs text-slate-500 mt-0.5 print:text-gray-600">{namaPenghuniTeks}</div>
                      </td>
                      <td className="p-4 font-bold text-emerald-400 print:text-black">
                        Rp {inv.jumlah.toLocaleString('id-ID')}
                      </td>
                      <td className="p-4 text-xs text-slate-400 print:text-gray-600">
                        {new Date(inv.jatuhTempo).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>
                      
                      {/* FITUR BARU: Menampilkan Metode dan Bukti Bayar */}
                      <td className="p-4">
                        <div className="text-xs font-semibold text-sky-400 print:text-gray-800">
                          {inv.metodePembayaran || 'Belum Tercatat'}
                        </div>
                        {inv.buktiBayarUrl && (
                          <a href={inv.buktiBayarUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] text-slate-400 hover:text-white underline mt-1 block print:hidden">
                            Lihat Bukti Bayar ↗
                          </a>
                        )}
                      </td>

                      <td className="p-4 text-center">
                        <span className={`px-3 py-1 rounded-full text-[11px] font-bold tracking-wide border print:border-gray-400 print:text-black print:bg-transparent ${
                          inv.status === 'LUNAS' 
                            ? 'bg-emerald-900/20 text-emerald-400 border-emerald-800/50' 
                            : inv.status === 'MENUNGGU_VERIFIKASI'
                            ? 'bg-yellow-900/20 text-yellow-500 border-yellow-800/50'
                            : 'bg-red-900/20 text-red-400 border-red-800/50'
                        }`}>
                          {inv.status.replace('_', ' ')}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </main>
  )
}