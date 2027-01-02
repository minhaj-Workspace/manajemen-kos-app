import { prisma } from '@/lib/prisma'
import { ambilSesi, wajibPengelola } from '@/lib/akses'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { ActionButton, ConfirmForm } from '@/components/VerifikasiClientActions'
import DocumentPreviewModal from '@/components/DocumentPreviewModal'

// ==========================================
// SERVER ACTIONS (Aman & Identitas dari Sesi)
// ==========================================
async function setujuiDanSerahkanAction(formData: FormData) {
  'use server'
  await wajibPengelola()

  const invoiceId = parseInt(String(formData.get('invoiceId') || ''), 10)
  if (!Number.isFinite(invoiceId) || invoiceId <= 0) return

  await prisma.$transaction(async (tx) => {
    // Ambil relasi kontrakId & kamarId langsung dari database, bukan dari form
    const inv = await tx.invoice.findUnique({ where: { id: invoiceId } })
    if (!inv || inv.status === 'DIBATALKAN' || inv.status === 'LUNAS') return

    await tx.invoice.update({
      where: { id: inv.id },
      data: { status: 'LUNAS', tanggalBayar: new Date() },
    })

    if (inv.kontrakId) {
      await tx.kontrak.updateMany({
        where: { id: inv.kontrakId, status: 'PENDING' },
        data: { status: 'AKTIF' },
      })
    }

    if (inv.kamarId) {
      await tx.kamar.updateMany({
        where: { id: inv.kamarId, status: { in: ['TERSEDIA', 'BOOKING'] } },
        data: { status: 'TERISI' },
      })
    }
  })

  revalidatePath('/verifikasi')
  revalidatePath('/tagihan')
  revalidatePath('/dashboard-operator')
  revalidatePath('/laporan-keuangan')
  revalidatePath('/portal-penghuni')
  revalidatePath('/portal-penghuni/keuangan')
  revalidatePath('/portal-penghuni/kontrak')
}

async function tolakAtauBermasalahAction(formData: FormData) {
  'use server'
  await wajibPengelola()
  const invoiceId = parseInt(String(formData.get('invoiceId') || ''), 10)
  if (!Number.isFinite(invoiceId) || invoiceId <= 0) return

  await prisma.invoice.updateMany({
    where: { id: invoiceId, status: { not: 'DIBATALKAN' } },
    data: { status: 'BELUM_LUNAS' },
  })

  revalidatePath('/verifikasi')
  revalidatePath('/tagihan')
  revalidatePath('/portal-penghuni/keuangan')
}

async function batalkanPersetujuanAction(formData: FormData) {
  'use server'
  await wajibPengelola()
  const invoiceId = parseInt(String(formData.get('invoiceId') || ''), 10)
  if (!Number.isFinite(invoiceId) || invoiceId <= 0) return

  await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id: invoiceId } })
    if (!inv || inv.status !== 'LUNAS') return

    await tx.invoice.update({
      where: { id: inv.id },
      data: { status: 'MENUNGGU_VERIFIKASI', tanggalBayar: null },
    })

    if (inv.kamarId) {
      const sisaPenghuni = await tx.penghuni.count({ where: { kamarId: inv.kamarId } })
      if (sisaPenghuni === 0) {
        await tx.kamar.updateMany({
          where: { id: inv.kamarId, status: 'TERISI' },
          data: { status: 'TERSEDIA' },
        })
      }
    }
  })

  revalidatePath('/verifikasi')
  revalidatePath('/tagihan')
  revalidatePath('/dashboard-operator')
  revalidatePath('/laporan-keuangan')
  revalidatePath('/portal-penghuni/keuangan')
}

// ==========================================
// KOMPONEN HALAMAN
// ==========================================
interface PageProps { searchParams: Promise<{ search?: string }> }

export default async function VerifikasiPage({ searchParams }: PageProps) {
  const sesi = await ambilSesi()
  if (!sesi || (sesi.role !== 'OPERATOR' && sesi.role !== 'OWNER')) redirect('/')

  const resolvedSearchParams = await searchParams
  const keyword = resolvedSearchParams.search?.trim() || ''

  // Pencarian presisi: Mendukung teks (kamar/nama) maupun numerik (ID Invoice)
  const keywordAsNumber = parseInt(keyword.replace(/\D/g, ''), 10)

  const searchFilter = keyword ? {
    OR: [
      { kamar: { nomorKamar: { contains: keyword, mode: 'insensitive' as const } } },
      { penghuni: { nama: { contains: keyword, mode: 'insensitive' as const } } },
      ...(!isNaN(keywordAsNumber) ? [{ id: keywordAsNumber }] : [])
    ]
  } : {}

  // PENGAMBILAN DATA HOLISTIK: Menyertakan seluruh penghuni kamar (Utama & Pendamping) untuk audit kelengkapan berkas
  const antreanPending = await prisma.invoice.findMany({
    where: { 
      AND: [
        { status: { in: ['BELUM_LUNAS', 'MENUNGGU_VERIFIKASI'] } },
        searchFilter
      ]
    },
    include: { 
      kamar: {
        include: {
          penghuni: { 
            include: { kontrak: { orderBy: { createdAt: 'desc' }, take: 1 } }
          }
        }
      },
      penghuni: { include: { kontrak: { orderBy: { createdAt: 'desc' }, take: 1 } } } 
    },
    orderBy: { createdAt: 'desc' }
  })

  const riwayatDisetujui = await prisma.invoice.findMany({
    where: { AND: [{ status: 'LUNAS' }, searchFilter] },
    include: { 
      kamar: {
        include: { penghuni: true }
      },
      penghuni: true 
    },
    orderBy: { tanggalBayar: 'desc' },
    take: 10
  })

  const formatNoHpToWa = (hp?: string | null) => {
    if (!hp) return ''
    let clean = hp.replace(/\D/g, '')
    if (clean.startsWith('0')) clean = '62' + clean.slice(1)
    return clean
  }

  return (
    <main className="p-4 md:p-6 lg:p-8 min-h-screen bg-gray-50 text-gray-900 flex flex-col gap-6">

      {/* HEADER HALAMAN */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end border-b border-gray-200 pb-5 gap-4">
        <div>
          <span className="text-[10px] uppercase tracking-widest text-teal-700 font-bold">Payment & Document Audit</span>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mt-1 mb-2">Verifikasi & Tinjau Dokumen</h1>
          <p className="text-sm text-gray-600 m-0">Validasi berkas utama & pendamping, tinjau bukti bayar via popup interaktif, serta kelola arsip.</p>
        </div>

        <div className="flex items-center gap-3">
          {keyword && (
            <a href="/verifikasi" className="bg-gray-100 hover:bg-gray-200 text-teal-700 border border-gray-300 px-4 py-2 rounded-lg text-xs font-bold transition-colors">
              ✕ Reset Filter
            </a>
          )}
          <div className="bg-white border border-gray-200 px-4 py-2 rounded-lg text-right shadow-sm">
            <p className="text-[10px] text-gray-600 uppercase tracking-widest font-bold m-0">Antrean Aktif</p>
            <p className="text-xl font-bold text-amber-800 m-0">{antreanPending.length} <span className="text-xs font-normal text-gray-600">Tiket</span></p>
          </div>
        </div>
      </div>

      {/* ANTREAN MASUK */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
        <h2 className="text-sm font-bold text-gray-900 mb-1">⏳ Antrean Verifikasi Dokumen & Pembayaran</h2>
        <p className="text-xs text-gray-600 mb-5">Periksa berkas KTP seluruh penghuni (Utama & Pendamping) serta bukti transfer secara komprehensif.</p>

        <div className="flex flex-col gap-5">
          {antreanPending.length === 0 ? (
            <div className="text-center p-10 border border-dashed border-gray-200 rounded-xl">
              <p className="text-sm font-bold text-emerald-700 m-0 mb-1">✅ Semua antrean verifikasi sudah bersih!</p>
              <p className="text-xs text-gray-600 m-0">Tidak ada dokumen baru yang memerlukan tindakan.</p>
            </div>
          ) : (
            antreanPending.map((inv) => {
              const penghuniUtama = inv.penghuni
              const daftarSemuaPenghuniInKamar = inv.kamar?.penghuni || []
              const kontrak = penghuniUtama?.kontrak?.[0]
              const waNum = formatNoHpToWa(penghuniUtama?.nomorHp)
              const waText = encodeURIComponent(`Halo Kak ${penghuniUtama?.nama || 'Penyewa'}, terkait pembayaran INV-${inv.id.toString().padStart(4, '0')} sebesar Rp ${inv.jumlah.toLocaleString('id-ID')}, berkas Anda sedang kami tinjau.`)
              const waLink = waNum ? `https://wa.me/${waNum}?text=${waText}` : ''
              const buktiUrl = (inv as any).buktiBayarUrl

              return (
                <div key={inv.id} className="bg-gray-50 border border-gray-200 rounded-xl p-5 flex flex-col gap-4 shadow-sm hover:border-gray-300 transition-colors">
                  
                  {/* Info Utama */}
                  <div className="flex flex-col md:flex-row md:justify-between md:items-center border-b border-gray-200 pb-4 gap-3">
                    <div>
                      <h3 className="m-0 text-base font-bold text-gray-900 flex items-center gap-2">
                        Kamar {inv.kamar?.nomorKamar || '-'} <span className="text-xs text-teal-700 font-normal">({inv.kamar?.tipe || 'Tipe Umum'})</span>
                      </h3>
                      <p className="text-xs text-gray-600 m-0 mt-1">
                        INV-{inv.id.toString().padStart(4, '0')} • Penanggung Jawab: <strong className="text-gray-900">{penghuniUtama?.nama || 'Tanpa Nama'}</strong>
                        {inv.keterangan ? ` • ${inv.keterangan}` : ''}
                      </p>
                    </div>
                    <span className="bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase w-fit">
                      {inv.status.replace('_', ' ')}
                    </span>
                  </div>

                  {/* Panel Berkas Komprehensif (Utama & Pendamping) */}
                  <div className="bg-white p-4 rounded-xl border border-gray-200 flex flex-col gap-3">
                    <p className="m-0 text-xs font-bold text-amber-800 tracking-wider uppercase">📁 Dokumen Lampiran & Penghuni Kamar ({daftarSemuaPenghuniInKamar.length} Orang)</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      
                      {/* Daftar KTP Semua Penghuni (Utama & Pendamping) */}
                      <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg flex flex-col gap-2">
                        <p className="text-[10px] text-gray-600 uppercase tracking-widest m-0 font-bold">Scan KTP Penghuni</p>
                        {daftarSemuaPenghuniInKamar.length === 0 ? (
                          <span className="text-xs text-gray-600 italic">Belum ada data penghuni terdaftar.</span>
                        ) : (
                          <div className="flex flex-col gap-2 mt-1">
                            {daftarSemuaPenghuniInKamar.map((p) => (
                              <div key={p.id} className="flex justify-between items-center bg-white p-2 rounded border border-gray-200">
                                <div>
                                  <p className="text-xs font-bold text-gray-900 m-0">
                                    {p.nama} {p.isAkunUtama ? <span className="text-[9px] bg-teal-50 text-teal-700 px-1.5 py-0.5 rounded ml-1">Utama</span> : <span className="text-[9px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded ml-1">Pendamping</span>}
                                  </p>
                                  <p className="text-[10px] text-gray-600 m-0">NIK: {p.nik || 'Belum diisi'}</p>
                                </div>
                                <DocumentPreviewModal 
                                  title={`KTP - ${p.nama}`} 
                                  url={p.fotoKtp} 
                                  buttonLabel="🔍 KTP" 
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Bukti Transfer Pembayaran */}
                      <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg flex flex-col justify-between">
                        <div>
                          <p className="text-[10px] text-gray-600 uppercase tracking-widest m-0 mb-1 font-bold">Bukti Transfer Tagihan</p>
                          <p className="text-sm font-bold text-emerald-700 m-0">Rp {inv.jumlah.toLocaleString('id-ID')}</p>
                          <p className="text-[10px] text-gray-600 mt-1">Jatuh Tempo: {new Date(inv.jatuhTempo).toLocaleDateString('id-ID')}</p>
                        </div>
                        <div className="mt-3 pt-3 border-t border-gray-200 flex justify-between items-center">
                          <span className="text-[10px] text-gray-600">Status Transfer</span>
                          <DocumentPreviewModal 
                            title={`Bukti Transfer - INV-${inv.id.toString().padStart(4, '0')}`} 
                            url={buktiUrl} 
                            buttonLabel="🔍 Pratinjau Bukti Bayar" 
                            buttonClass="bg-gray-100 hover:bg-gray-200 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                          />
                        </div>
                      </div>

                    </div>
                  </div>

                  {/* Aksi Keputusan */}
                  <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-2">
                    {waLink && (
                      <a href={waLink} target="_blank" rel="noreferrer" className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-2 rounded-lg text-xs font-bold w-full sm:w-auto text-center hover:bg-emerald-100 transition-colors">
                        💬 Hubungi Penanggung Jawab via WA
                      </a>
                    )}
                    
                    <div className="flex gap-2 w-full sm:w-auto justify-end">
                      <ConfirmForm actionFn={tolakAtauBermasalahAction} confirmMsg="Yakin menolak bukti ini dan mereset tagihan ke status Belum Lunas?">
                        <input type="hidden" name="invoiceId" value={inv.id} />
                        <ActionButton type="submit" variant="danger" text="⚠️ Tolak Berkas" pendingText="Menolak..." />
                      </ConfirmForm>

                      <form action={setujuiDanSerahkanAction} className="m-0">
                        <input type="hidden" name="invoiceId" value={inv.id} />
                        <input type="hidden" name="kamarId" value={inv.kamarId?.toString() || ''} />
                        <input type="hidden" name="kontrakId" value={kontrak?.id?.toString() || ''} />
                        <ActionButton type="submit" variant="success" text="✅ Setujui & LUNAS" pendingText="Memproses..." />
                      </form>
                    </div>
                  </div>

                </div>
              )
            })
          )}
        </div>
      </div>

      {/* ARSIP RIWAYAT & PEMBATALAN */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
        <h2 className="text-sm font-bold text-gray-900 mb-1">📚 Arsip Persetujuan Terbaru</h2>
        <p className="text-xs text-gray-600 mb-5">Daftar transaksi yang telah disetujui. Anda dapat meninjau kembali berkas seluruh penghuni atau membatalkan persetujuan.</p>

        <div className="flex flex-col gap-3">
          {riwayatDisetujui.length === 0 ? (
            <div className="text-center p-6 border border-dashed border-gray-200 rounded-xl">
              <p className="text-xs text-gray-600 m-0">Belum ada riwayat persetujuan di dalam arsip.</p>
            </div>
          ) : (
            riwayatDisetujui.map((inv) => {
              const penghuniUtama = inv.penghuni
              const daftarPenghuniKamar = inv.kamar?.penghuni || []
              const buktiUrl = (inv as any).buktiBayarUrl

              return (
                <details key={inv.id} className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-gray-900 group cursor-pointer hover:border-gray-300 transition-colors">
                  <summary className="flex flex-col sm:flex-row justify-between sm:items-center outline-none gap-3">
                    <div>
                      <h4 className="m-0 text-sm font-bold text-gray-900 flex items-center gap-2">
                        Kamar {inv.kamar?.nomorKamar || '-'} <span className="text-emerald-700 font-normal">({penghuniUtama?.nama || 'Tanpa Nama'})</span>
                      </h4>
                      <p className="text-xs text-gray-600 m-0 mt-1">
                        Rp {inv.jumlah.toLocaleString('id-ID')} • Lunas: {inv.tanggalBayar ? new Date(inv.tanggalBayar).toLocaleDateString('id-ID') : '-'} • Total Penghuni: {daftarPenghuniKamar.length} Orang
                      </p>
                    </div>
                    <span className="bg-white text-teal-700 border border-gray-200 px-3 py-1.5 rounded-lg text-[10px] font-bold group-open:bg-teal-50 transition-colors w-fit">
                      Lihat Detail & Berkas Kamar 🔍
                    </span>
                  </summary>

                  <div className="mt-4 pt-4 border-t border-gray-200 flex flex-col gap-4 cursor-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div>
                        <p className="text-gray-600 m-0 mb-1">ID Tagihan / Status</p>
                        <p className="font-bold text-gray-700 m-0">INV-{inv.id.toString().padStart(4, '0')} • <span className="text-emerald-700">Kamar Terisi</span></p>
                      </div>
                      <div>
                        <p className="text-gray-600 m-0 mb-1">Daftar KTP Penghuni Kamar</p>
                        <div className="flex flex-col gap-1 mt-1">
                          {daftarPenghuniKamar.map((p) => (
                            <div key={p.id} className="flex items-center justify-between bg-white p-1.5 rounded border border-gray-200">
                              <span className="text-[11px] text-gray-900">{p.nama}</span>
                              <DocumentPreviewModal title={`KTP - ${p.nama}`} url={p.fotoKtp} buttonLabel="🔍 KTP" />
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="text-gray-600 m-0 mb-1">Bukti Bayar Transaksi</p>
                        <DocumentPreviewModal 
                          title={`Bukti - INV-${inv.id.toString().padStart(4, '0')}`} 
                          url={buktiUrl} 
                          buttonLabel="🔍 Buka Bukti Bayar" 
                          buttonClass="bg-gray-100 hover:bg-gray-200 text-emerald-700 px-3 py-1.5 rounded text-xs font-bold transition-colors w-full text-center"
                        />
                      </div>
                    </div>
                    
                    <div className="flex justify-end pt-2 border-t border-gray-200">
                      <ConfirmForm actionFn={batalkanPersetujuanAction} confirmMsg="Yakin ingin membatalkan persetujuan ini? Tagihan akan kembali ke Antrean Verifikasi.">
                        <input type="hidden" name="invoiceId" value={inv.id} />
                        <input type="hidden" name="kamarId" value={inv.kamarId?.toString() || ''} />
                        <ActionButton type="submit" variant="warning" text="Batalkan Persetujuan (Rollback)" pendingText="Membatalkan..." />
                      </ConfirmForm>
                    </div>
                  </div>
                </details>
              )
            })
          )}
        </div>
      </div>

    </main>
  )
}