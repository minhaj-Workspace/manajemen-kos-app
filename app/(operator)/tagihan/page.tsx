import { prisma } from '@/lib/prisma'
import { ambilSesi, wajibPengelola } from '@/lib/akses'
import {
  ambilBulanMulaiDiskon,
  formatTanggalInput,
  hitungTagihanBulan,
  parseTanggalInput,
} from '@/lib/tagihan'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { SubmitTagihanBtn, HapusTagihanForm } from '@/components/TagihanClientActions'

// ==========================================
// SERVER ACTIONS (Identitas dari Sesi)
// ==========================================
async function buatTagihanAction(formData: FormData) {
  'use server'
  await wajibPengelola()

  const kamarId = parseInt(String(formData.get('kamarId') || ''), 10)
  const jumlahStr = String(formData.get('jumlah') || '')
  const jatuhTempo = parseTanggalInput(String(formData.get('jatuhTempo') || ''))

  if (!Number.isFinite(kamarId) || kamarId <= 0 || !jumlahStr || !jatuhTempo) return

  const cleanNumberStr = jumlahStr.replace(/\D/g, '')
  const jumlah = parseInt(cleanNumberStr, 10)

  if (isNaN(jumlah) || jumlah <= 0) {
    console.error('Gagal: Nominal tagihan tidak valid.')
    return
  }

  const penghuniTarget = await prisma.penghuni.findFirst({
    where: { kamarId, isAkunUtama: true },
    orderBy: { tanggalMasuk: 'desc' },
  })

  const finalPenghuniId = penghuniTarget?.id || (await prisma.penghuni.findFirst({ where: { kamarId } }))?.id
  if (!finalPenghuniId) {
    console.error('Gagal: Kamar ini tidak memiliki penghuni aktif.')
    return
  }

  const kontrakAktif = await prisma.kontrak.findFirst({
    where: { penghuniId: finalPenghuniId, status: 'AKTIF' },
  })

  await prisma.invoice.create({
    data: {
      kamarId,
      penghuniId: finalPenghuniId,
      kontrakId: kontrakAktif?.id || null,
      jumlah,
      jatuhTempo,
      keterangan: 'Tagihan manual',
      status: 'BELUM_LUNAS',
    },
  })

  revalidatePath('/tagihan')
  revalidatePath('/dashboard-operator')
  revalidatePath('/portal-penghuni/keuangan')
  revalidatePath('/portal-penghuni')
}

async function togglePelanggaranAction(formData: FormData) {
  'use server'
  await wajibPengelola()

  const id = parseInt(String(formData.get('idTagihan') || ''), 10)
  if (!Number.isFinite(id) || id <= 0) return

  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: { kamar: true },
  })
  if (!inv || !inv.kamar) return
  if (inv.status === 'LUNAS' || inv.status === 'DIBATALKAN') return

  const mulaiDiskon = await ambilBulanMulaiDiskon()
  const statusPelanggaranBaru = !inv.kenaPelanggaran
  const bulanKe = inv.bulanKe ?? 1

  const hasil = hitungTagihanBulan({
    harga: inv.kamar.harga,
    hargaTertib: inv.kamar.hargaTertib,
    bulanKe,
    mulaiDiskon,
    kenaPelanggaran: statusPelanggaranBaru,
  })

  await prisma.invoice.update({
    where: { id },
    data: {
      kenaPelanggaran: statusPelanggaranBaru,
      jumlah: hasil.jumlah,
      keterangan: hasil.keterangan,
    },
  })

  revalidatePath('/tagihan')
  revalidatePath('/verifikasi')
  revalidatePath('/laporan-keuangan')
  revalidatePath('/dashboard-operator')
  revalidatePath('/portal-penghuni/keuangan')
  revalidatePath('/portal-penghuni')
}

async function updateTagihanAction(formData: FormData) {
  'use server'
  await wajibPengelola()

  const id = parseInt(String(formData.get('idTagihan') || ''), 10)
  const jumlahStr = String(formData.get('jumlah') || '')
  const jatuhTempo = parseTanggalInput(String(formData.get('jatuhTempo') || ''))
  const status = String(formData.get('status') || '') as
    | 'BELUM_LUNAS'
    | 'LUNAS'
    | 'MENUNGGU_VERIFIKASI'
    | 'DIBATALKAN'

  if (
    !Number.isFinite(id) ||
    !jumlahStr ||
    !jatuhTempo ||
    !['BELUM_LUNAS', 'LUNAS', 'MENUNGGU_VERIFIKASI', 'DIBATALKAN'].includes(status)
  ) {
    return
  }

  const cleanNumberStr = jumlahStr.replace(/\D/g, '')
  const jumlah = parseInt(cleanNumberStr, 10)
  if (isNaN(jumlah) || jumlah <= 0) return

  await prisma.invoice.update({
    where: { id },
    data: {
      jumlah,
      jatuhTempo,
      status,
      ...(status === 'LUNAS' ? { tanggalBayar: new Date() } : {}),
    },
  })

  revalidatePath('/tagihan')
  revalidatePath('/dashboard-operator')
  revalidatePath('/laporan-keuangan')
  revalidatePath('/verifikasi')
  revalidatePath('/portal-penghuni/keuangan')
  revalidatePath('/portal-penghuni')
}

async function hapusTagihanAction(formData: FormData) {
  'use server'
  await wajibPengelola()

  const id = parseInt(String(formData.get('idTagihan') || ''), 10)
  if (!Number.isFinite(id) || id <= 0) return

  await prisma.invoice.delete({ where: { id } })
  revalidatePath('/tagihan')
  revalidatePath('/dashboard-operator')
  revalidatePath('/laporan-keuangan')
  revalidatePath('/portal-penghuni/keuangan')
}

// ==========================================
// KOMPONEN HALAMAN (Mobile-First & Tailwind)
// ==========================================
interface PageProps {
  searchParams: Promise<{ search?: string }>
}

export default async function TagihanPage({ searchParams }: PageProps) {
  const sesi = await ambilSesi()
  if (!sesi || (sesi.role !== 'OPERATOR' && sesi.role !== 'OWNER')) redirect('/')

  const resolvedSearchParams = await searchParams
  const keyword = resolvedSearchParams.search || ''

  const [kamarTerisi, daftarInvoice, mulaiDiskon] = await Promise.all([
    prisma.kamar.findMany({
      where: { status: 'TERISI' },
      include: {
        penghuni: { where: { isAkunUtama: true }, take: 1 },
      },
      orderBy: { nomorKamar: 'asc' },
    }),
    prisma.invoice.findMany({
      where: keyword
        ? {
            OR: [
              { kamar: { nomorKamar: { contains: keyword, mode: 'insensitive' } } },
              { penghuni: { nama: { contains: keyword, mode: 'insensitive' } } },
            ],
          }
        : undefined,
      include: {
        kamar: true,
        penghuni: true,
      },
      orderBy: [{ createdAt: 'desc' }, { bulanKe: 'asc' }],
    }),
    ambilBulanMulaiDiskon(),
  ])

  const daftarInvoiceAktif = daftarInvoice.filter((inv) => inv.status !== 'DIBATALKAN')
  const daftarDibatalkan = daftarInvoice.filter((inv) => inv.status === 'DIBATALKAN')

  const totalLunas = daftarInvoiceAktif
    .filter((inv) => inv.status === 'LUNAS')
    .reduce((acc, curr) => acc + curr.jumlah, 0)

  const totalMenunggu = daftarInvoiceAktif
    .filter((inv) => inv.status === 'MENUNGGU_VERIFIKASI')
    .reduce((acc, curr) => acc + curr.jumlah, 0)

  const totalBelumBayar = daftarInvoiceAktif
    .filter((inv) => inv.status === 'BELUM_LUNAS')
    .reduce((acc, curr) => acc + curr.jumlah, 0)

  return (
    <main className="p-4 md:p-6 lg:p-8 min-h-screen bg-gray-50 text-gray-900 flex flex-col gap-6">
      {/* HEADER HALAMAN */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end border-b border-gray-200 pb-5 gap-4">
        <div>
          <span className="text-[10px] uppercase tracking-widest text-teal-700 font-bold">Billing & Financial</span>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mt-1 mb-2">Tagihan & Invoice</h1>
          <p className="text-sm text-gray-600 m-0">
            {keyword
              ? `Hasil pencarian untuk: "${keyword}"`
              : `Tagihan dibuat per bulan. Diskon Sewa berlaku mulai bulan ke-${mulaiDiskon} (diatur di Manajemen Kamar).`}
          </p>
        </div>
        {keyword && (
          <Link href="/tagihan" className="bg-gray-100 hover:bg-gray-200 text-teal-700 border border-gray-300 px-4 py-2 rounded-lg text-xs font-bold transition-colors">
            ✕ Reset Pencarian
          </Link>
        )}
      </div>

      {/* METRIK FINANSIAL */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-gray-200 rounded-xl p-5 relative overflow-hidden shadow-lg">
          <div className="absolute top-0 left-0 w-1 h-full bg-emerald-700"></div>
          <p className="text-[11px] text-gray-600 font-bold uppercase tracking-wider mb-2">Pendapatan Masuk (Lunas)</p>
          <h2 className="text-2xl font-bold text-gray-900 m-0">Rp {totalLunas.toLocaleString('id-ID')}</h2>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-5 relative overflow-hidden shadow-lg">
          <div className="absolute top-0 left-0 w-1 h-full bg-amber-700"></div>
          <p className="text-[11px] text-gray-600 font-bold uppercase tracking-wider mb-2">Menunggu Verifikasi</p>
          <h2 className="text-2xl font-bold text-gray-900 m-0">Rp {totalMenunggu.toLocaleString('id-ID')}</h2>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-5 relative overflow-hidden shadow-lg">
          <div className="absolute top-0 left-0 w-1 h-full bg-red-700"></div>
          <p className="text-[11px] text-gray-600 font-bold uppercase tracking-wider mb-2">Total Tunggakan</p>
          <h2 className="text-2xl font-bold text-gray-900 m-0">Rp {totalBelumBayar.toLocaleString('id-ID')}</h2>
        </div>
      </div>

      {/* GRID KONTEN UTAMA */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-6 items-start">
        {/* PANEL KIRI: FORM TERBITKAN TAGIHAN (CREATE) */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl sticky top-6">
          <h2 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-3 mb-4 flex items-center gap-2">
            <span className="text-teal-700">📄</span> Terbitkan Manual (Create)
          </h2>

          <form action={buatTagihanAction} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase">Tujuan Penghuni</label>
              <select name="kamarId" required className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-3 rounded-lg text-sm focus:ring-1 focus:ring-teal-600 outline-none appearance-none">
                <option value="">-- Pilih Kamar / Penghuni --</option>
                {kamarTerisi.map((kamar) => {
                  const namaPenghuni = kamar.penghuni && kamar.penghuni.length > 0 ? kamar.penghuni[0].nama : 'Tanpa Nama'
                  return (
                    <option key={kamar.id} value={kamar.id}>
                      Kamar {kamar.nomorKamar} - {namaPenghuni}
                    </option>
                  )
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase">Nominal Tagihan (Rp)</label>
              <input type="text" name="jumlah" required placeholder="1500000" className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-3 rounded-lg text-sm focus:ring-1 focus:ring-teal-600 outline-none" />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase">Jatuh Tempo</label>
              <input type="date" name="jatuhTempo" required className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-3 rounded-lg text-sm focus:ring-1 focus:ring-teal-600 outline-none" />
            </div>

            <SubmitTagihanBtn />
          </form>
        </div>

        {/* PANEL KANAN: DAFTAR INVOICE (READ, UPDATE, DELETE) */}
        <div className="flex flex-col gap-5">
          <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
            <div className="flex justify-between items-center border-b border-gray-200 pb-3 mb-4">
              <h2 className="text-sm font-bold text-gray-900 m-0">Daftar Invoice Aktif & Lunas ({daftarInvoiceAktif.length})</h2>
            </div>

            <div className="flex flex-col gap-4">
              {daftarInvoiceAktif.length === 0 ? (
                <div className="text-center p-10 border border-dashed border-gray-200 rounded-xl">
                  <p className="text-xs text-gray-600 italic m-0">Belum ada riwayat tagihan atau yang cocok dengan pencarian.</p>
                </div>
              ) : (
                daftarInvoiceAktif.map((inv) => {
                  const isLunas = inv.status === 'LUNAS'
                  const isMenunggu = inv.status === 'MENUNGGU_VERIFIKASI'
                  const bisaAturPelanggaran =
                    !isLunas &&
                    inv.kamar !== null &&
                    inv.bulanKe !== null &&
                    inv.kamar.hargaTertib !== null &&
                    inv.kamar.hargaTertib > 0 &&
                    inv.bulanKe >= mulaiDiskon

                  const rawWa = inv.penghuni?.nomorHp?.replace(/\D/g, '') || ''
                  const nomorWa = rawWa.startsWith('0') ? `62${rawWa.substring(1)}` : rawWa
                  const labelBulan = inv.keterangan ? ` (${inv.keterangan})` : ''
                  const pesanWa = encodeURIComponent(
                    `Halo Kak ${inv.penghuni?.nama || 'Penghuni'},\n\nMenginformasikan tagihan kamar Anda (INV-${inv.id.toString().padStart(4, '0')})${labelBulan} sebesar *Rp ${inv.jumlah.toLocaleString('id-ID')}* jatuh tempo ${new Date(inv.jatuhTempo).toLocaleDateString('id-ID')}.\n\nSilakan cek portal penghuni untuk melakukan pembayaran. Terima kasih! 🙏`
                  )
                  const linkWa = `https://wa.me/${nomorWa}?text=${pesanWa}`

                  const tanggalIso = formatTanggalInput(new Date(inv.jatuhTempo))

                  return (
                    <div key={inv.id} className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex flex-col gap-3 hover:border-gray-300 transition-colors shadow-sm">
                      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
                        <div className="flex gap-4 items-start md:items-center">
                          <div className="w-12 h-12 bg-white border border-gray-200 rounded-lg flex items-center justify-center text-xl shrink-0 shadow-inner">
                            💳
                          </div>
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="m-0 text-sm font-bold text-gray-900">INV-{inv.id.toString().padStart(4, '0')}</h4>
                              <span
                                className={`px-2 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase border ${
                                  isLunas
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : isMenunggu
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-red-50 text-red-700 border-red-200'
                                }`}
                              >
                                {inv.status.replace('_', ' ')}
                              </span>
                              {inv.kenaPelanggaran && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase border bg-amber-50 text-amber-800 border-amber-200">
                                  Pelanggaran
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-700 m-0 leading-snug">
                              {inv.penghuni?.nama || 'Tanpa Nama'} (Kamar {inv.kamar?.nomorKamar || '-'})
                              {inv.keterangan ? ` • ${inv.keterangan}` : ''}
                            </p>
                            <p className="text-[11px] text-gray-600 m-0">
                              Tempo: {new Date(inv.jatuhTempo).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-3 flex-wrap">
                          <p className={`m-0 text-base font-bold ${isLunas ? 'text-emerald-700' : isMenunggu ? 'text-amber-800' : 'text-red-700'}`}>
                            Rp {inv.jumlah.toLocaleString('id-ID')}
                          </p>

                          <div className="flex items-center gap-2">
                            {!isLunas && inv.penghuni?.nomorHp && (
                              <a href={linkWa} target="_blank" rel="noopener noreferrer" className="p-2 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors" title="Kirim Tagihan via WA">
                                💬
                              </a>
                            )}
                            <div className="w-[1px] h-6 bg-gray-200 hidden md:block mx-1"></div>
                            <HapusTagihanForm idTagihan={inv.id} actionFn={hapusTagihanAction} />
                          </div>
                        </div>
                      </div>

                      {bisaAturPelanggaran && (
                        <div className="border-t border-gray-200 pt-2.5 flex justify-between items-center gap-3 flex-wrap">
                          <span className="text-[11px] text-gray-600">
                            {inv.kenaPelanggaran
                              ? 'Bulan ini memakai harga normal karena pelanggaran. Bulan berikutnya tetap diskon otomatis.'
                              : 'Bulan ini mendapat Diskon Sewa. Tandai bila ada pelanggaran agar bulan ini memakai harga normal.'}
                          </span>
                          <form action={togglePelanggaranAction} className="m-0">
                            <input type="hidden" name="idTagihan" value={inv.id} />
                            <button
                              type="submit"
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                inv.kenaPelanggaran
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                              }`}
                            >
                              {inv.kenaPelanggaran ? 'Kembalikan diskon' : 'Tandai pelanggaran'}
                            </button>
                          </form>
                        </div>
                      )}

                      {/* FORM UPDATE INVOICE */}
                      <details className="group border-t border-gray-200 pt-3">
                        <summary className="text-[11px] text-teal-700 font-bold cursor-pointer hover:underline list-none flex items-center gap-1.5">
                          <span>⚙️ Edit / Perbarui Data Invoice Ini</span>
                        </summary>
                        <form action={updateTagihanAction} className="mt-3 grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white p-3 rounded-lg border border-gray-200">
                          <input type="hidden" name="idTagihan" value={inv.id} />
                          <div>
                            <label className="block text-[9px] font-bold text-gray-600 mb-1 uppercase">Nominal (Rp)</label>
                            <input type="text" name="jumlah" defaultValue={inv.jumlah} required className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded text-xs outline-none" />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-gray-600 mb-1 uppercase">Jatuh Tempo</label>
                            <input type="date" name="jatuhTempo" defaultValue={tanggalIso} required className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded text-xs outline-none" />
                          </div>
                          <div>
                            <label className="block text-[9px] font-bold text-gray-600 mb-1 uppercase">Status Pembayaran</label>
                            <select name="status" defaultValue={inv.status} className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded text-xs outline-none">
                              <option value="BELUM_LUNAS">Belum Lunas</option>
                              <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
                              <option value="LUNAS">Lunas</option>
                              <option value="DIBATALKAN">Dibatalkan</option>
                            </select>
                          </div>
                          <div className="flex items-end">
                            <button type="submit" className="w-full bg-teal-700 hover:bg-teal-800 text-white font-bold py-2 px-3 rounded text-xs transition-colors">
                              Simpan Perubahan
                            </button>
                          </div>
                        </form>
                      </details>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* ARSIP TAGIHAN DIBATALKAN (TIDAK MASUK TUNGGAKAN AKTIF) */}
          {daftarDibatalkan.length > 0 && (
            <details className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
              <summary className="text-sm font-bold text-gray-700 cursor-pointer list-none">
                Arsip Tagihan Dibatalkan ({daftarDibatalkan.length}) — klik untuk melihat
              </summary>
              <div className="mt-4 flex flex-col gap-2">
                {daftarDibatalkan.map((inv) => (
                  <div key={inv.id} className="bg-gray-50 border border-gray-200 rounded-lg p-3 flex justify-between items-center gap-3 text-xs flex-wrap">
                    <div>
                      <span className="font-bold text-gray-700">INV-{inv.id.toString().padStart(4, '0')}</span>
                      <span className="text-gray-600"> • {inv.penghuni?.nama || 'Tanpa Nama'} (Kamar {inv.kamar?.nomorKamar || '-'})</span>
                      {inv.keterangan && <span className="block text-[11px] text-gray-500">{inv.keterangan}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-gray-600 font-bold line-through">Rp {inv.jumlah.toLocaleString('id-ID')}</span>
                      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase border bg-gray-100 text-gray-600 border-gray-300">
                        Dibatalkan
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    </main>
  )
}
