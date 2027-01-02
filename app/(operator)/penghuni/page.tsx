import { prisma } from '@/lib/prisma'
import { simpanBerkas } from '@/lib/berkas'
import { ambilSesi, wajibPengelola } from '@/lib/akses'
import {
  ambilBulanMulaiDiskon,
  buatTagihanPerBulan,
  formatTanggalInput,
  parseTanggalInput,
} from '@/lib/tagihan'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import { SubmitPenghuniBtn, CheckoutForm } from '@/components/PenghuniClientActions'
import { infoStatus, STATUS_TIDAK_DISEWAKAN } from '@/lib/kamar'
import Link from 'next/link'

class GalatPenghuni extends Error {
  kode: string
  constructor(kode: string) {
    super(kode)
    this.kode = kode
  }
}

// ==========================================
// SERVER ACTIONS (Identitas dari Sesi & Transaksi Aman)
// ==========================================
async function tambahPenghuniAction(formData: FormData) {
  'use server'
  await wajibPengelola()

  const nama = String(formData.get('nama') || '').trim()
  const nik = String(formData.get('nik') || '').trim()
  const nomorHp = String(formData.get('nomorHp') || '').trim()
  const email = String(formData.get('email') || '').trim()
  const passwordPlain = String(formData.get('password') || '')
  const kamarId = parseInt(String(formData.get('kamarId') || ''), 10)
  const durasiBulanRaw = parseInt(String(formData.get('durasiBulan') || '1'), 10)
  const durasiBulan = Number.isFinite(durasiBulanRaw) ? Math.min(Math.max(durasiBulanRaw, 1), 24) : 1
  const tanggalMasuk = parseTanggalInput(String(formData.get('tanggalMasuk') || '')) ?? new Date()
  const isAkunUtama = String(formData.get('isAkunUtama') || 'true') === 'true'
  const statusBayarAwal = String(formData.get('statusBayarAwal') || 'BELUM_LUNAS')
  const ktpfile = formData.get('ktpfile') as File | null

  if (!nama || !nomorHp || !Number.isFinite(kamarId) || kamarId <= 0) {
    redirect('/penghuni?galat=data')
  }

  let kodeGalat: string | null = null
  try {
    let alamatKtp: string | null = null
    if (ktpfile && ktpfile.size > 0) {
      const MAX_SIZE = 2 * 1024 * 1024
      if (ktpfile.size > MAX_SIZE) {
        throw new GalatPenghuni('ktp-besar')
      }
      alamatKtp = await simpanBerkas(ktpfile, 'ktp')
    }

    await prisma.$transaction(async (tx) => {
      const kamar = await tx.kamar.findUnique({ where: { id: kamarId } })
      if (!kamar || STATUS_TIDAK_DISEWAKAN.includes(kamar.status)) {
        throw new GalatPenghuni('kamar')
      }

      if (isAkunUtama) {
        // Termasuk kamar yang baru di-booking orang lain: tidak boleh ada dua penyewa utama
        const sudahAdaUtama = await tx.penghuni.count({ where: { kamarId, isAkunUtama: true } })
        if (sudahAdaUtama > 0) throw new GalatPenghuni('kamar-terisi')

        // Kunci kamar secara aman: jangan menimpa kamar yang sudah TERISI oleh penghuni utama lain
        const terkunci = await tx.kamar.updateMany({
          where: { id: kamarId, status: { in: ['TERSEDIA', 'BOOKING'] } },
          data: { status: 'TERISI' },
        })
        if (terkunci.count === 0) {
          throw new GalatPenghuni('kamar-terisi')
        }
      }

      let userIdToLink: number | null = null
      if (isAkunUtama && email) {
        const existingUser = await tx.user.findUnique({ where: { email }, include: { penghuni: true } })
        if (existingUser) {
          if (existingUser.role === 'TENANT' && !existingUser.penghuni) userIdToLink = existingUser.id
        } else if (passwordPlain) {
          const hashedPassword = await bcrypt.hash(passwordPlain, 10)
          const newUser = await tx.user.create({
            data: { email, password: hashedPassword, role: 'TENANT' },
          })
          userIdToLink = newUser.id
        }
      }

      const newPenghuni = await tx.penghuni.create({
        data: {
          nama,
          nik: nik || null,
          nomorHp,
          tanggalMasuk,
          userId: userIdToLink,
          kamarId,
          isAkunUtama,
          fotoKtp: alamatKtp,
        },
      })

      if (isAkunUtama) {
        const mulaiDiskon = await ambilBulanMulaiDiskon(tx)

        const kontrakBaru = await tx.kontrak.create({
          data: {
            kamarId,
            penghuniId: newPenghuni.id,
            tanggalMulai: tanggalMasuk,
            durasiBulan,
            status: 'AKTIF',
          },
        })

        let statusInvoice: 'BELUM_LUNAS' | 'LUNAS' = 'BELUM_LUNAS'
        let metode: string | null = null
        let tglBayar: Date | null = null

        if (statusBayarAwal === 'LUNAS_TUNAI') {
          statusInvoice = 'LUNAS'
          metode = 'Tunai'
          tglBayar = new Date()
        } else if (statusBayarAwal === 'LUNAS_TRANSFER') {
          statusInvoice = 'LUNAS'
          metode = 'Transfer'
          tglBayar = new Date()
        }

        await buatTagihanPerBulan(tx, {
          kamarId,
          harga: kamar.harga,
          hargaTertib: kamar.hargaTertib,
          penghuniId: newPenghuni.id,
          kontrakId: kontrakBaru.id,
          tanggalMulai: tanggalMasuk,
          durasiBulan,
          bulanAwal: 1,
          mulaiDiskon,
          statusAwal: statusInvoice,
          metodePembayaran: metode,
          tanggalBayar: tglBayar,
        })
      }
    })

    revalidatePath('/penghuni')
    revalidatePath('/dashboard-operator')
    revalidatePath('/laporan-keuangan')
    revalidatePath('/tagihan')
    revalidatePath('/verifikasi')
    revalidatePath('/katalog-kamar')
  } catch (error) {
    if (error instanceof GalatPenghuni) {
      kodeGalat = error.kode
    } else {
      console.error('Gagal mendaftarkan penghuni:', error)
      kodeGalat = 'gagal'
    }
  }

  if (kodeGalat) redirect(`/penghuni?galat=${kodeGalat}`)
  redirect('/penghuni?pesan=terdaftar')
}

async function checkOutPenghuniAction(formData: FormData) {
  'use server'
  await wajibPengelola()

  const penghuniId = parseInt(String(formData.get('penghuniId') || ''), 10)
  if (!Number.isFinite(penghuniId) || penghuniId <= 0) return

  let adaMenungguVerifikasi = false
  try {
    await prisma.$transaction(async (tx) => {
      // Ambil kamar penghuni langsung dari database, bukan dari isian formulir
      const penghuni = await tx.penghuni.findUnique({ where: { id: penghuniId } })
      if (!penghuni) return

      const kamarIdLama = penghuni.kamarId

      // 1. Selesaikan kontrak AKTIF
      await tx.kontrak.updateMany({
        where: { penghuniId, status: 'AKTIF' },
        data: { status: 'SELESAI' },
      })

      // 2. Batalkan kontrak PENDING agar tidak menggantung
      await tx.kontrak.updateMany({
        where: { penghuniId, status: 'PENDING' },
        data: { status: 'DIBATALKAN' },
      })

      // 3. Batalkan tagihan BELUM_LUNAS (riwayat LUNAS tetap aman & tidak dihapus)
      await tx.invoice.updateMany({
        where: { penghuniId, status: 'BELUM_LUNAS' },
        data: { status: 'DIBATALKAN', keterangan: 'Dibatalkan saat check-out' },
      })

      // Cek apakah ada tagihan MENUNGGU_VERIFIKASI agar operator bisa mengeceknya
      const sisaVerifikasi = await tx.invoice.count({
        where: { penghuniId, status: 'MENUNGGU_VERIFIKASI' },
      })
      adaMenungguVerifikasi = sisaVerifikasi > 0

      // 4. Lepas keterikatan kamar dari penghuni
      await tx.penghuni.update({
        where: { id: penghuniId },
        data: { kamarId: null, isAkunUtama: false },
      })

      // 5. Kembalikan status kamar ke TERSEDIA bila tidak ada penghuni tersisa
      //    (hanya untuk status TERISI/BOOKING, tidak menimpa PERBAIKAN/SEGERA)
      if (kamarIdLama) {
        const sisaPenghuni = await tx.penghuni.count({ where: { kamarId: kamarIdLama } })
        if (sisaPenghuni === 0) {
          await tx.kamar.updateMany({
            where: { id: kamarIdLama, status: { in: ['TERISI', 'BOOKING'] } },
            data: { status: 'TERSEDIA' },
          })
        }
      }
    })

    revalidatePath('/penghuni')
    revalidatePath('/dashboard-operator')
    revalidatePath('/tagihan')
    revalidatePath('/verifikasi')
    revalidatePath('/laporan-keuangan')
    revalidatePath('/katalog-kamar')
    revalidatePath('/portal-penghuni')
    revalidatePath('/portal-penghuni/keuangan')
    revalidatePath('/portal-penghuni/kontrak')
  } catch (error) {
    console.error('Gagal proses checkout:', error)
    redirect('/penghuni?galat=checkout')
  }

  redirect(adaMenungguVerifikasi ? '/penghuni?pesan=checkout-verifikasi' : '/penghuni?pesan=checkout')
}

const PESAN_GALAT: Record<string, string> = {
  data: 'Isian belum lengkap. Periksa nama, nomor WhatsApp, dan pilihan kamar.',
  kamar: 'Kamar tersebut sedang tidak bisa disewakan.',
  'kamar-terisi': 'Kamar ini sudah terisi atau sedang di-booking. Untuk menambah anggota kamar, pilih peran "Penghuni Pendamping".',
  'ktp-besar': 'Ukuran foto KTP terlalu besar (maksimal 2 MB).',
  checkout: 'Proses check-out gagal. Silakan coba lagi.',
  gagal: 'Pendaftaran penghuni gagal disimpan. Silakan coba lagi.',
}

// ==========================================
// KOMPONEN HALAMAN (Mobile-First & Tailwind)
// ==========================================
export default async function KelolaPenghuniPage({
  searchParams,
}: {
  searchParams: Promise<{ galat?: string; pesan?: string }>
}) {
  const { galat, pesan } = await searchParams
  const sesi = await ambilSesi()
  if (!sesi || (sesi.role !== 'OPERATOR' && sesi.role !== 'OWNER')) redirect('/')

  const [semuaKamar, daftarPenghuni, mulaiDiskon] = await Promise.all([
    prisma.kamar.findMany({
      where: { status: { in: ['TERSEDIA', 'BOOKING', 'TERISI'] } },
      orderBy: { nomorKamar: 'asc' },
    }),
    prisma.penghuni.findMany({
      where: { kamarId: { not: null } },
      include: {
        kamar: true,
        user: true,
        kontrak: {
          where: { status: { in: ['AKTIF', 'PENDING'] } },
          orderBy: { createdAt: 'desc' },
        },
        invoices: {
          where: { status: 'MENUNGGU_VERIFIKASI' },
          select: { id: true },
        },
      },
      orderBy: { tanggalMasuk: 'desc' },
    }),
    ambilBulanMulaiDiskon(),
  ])

  const hariIniInput = formatTanggalInput(new Date())

  const formatNoHpToWa = (hp: string) => {
    let clean = hp.replace(/\D/g, '')
    if (clean.startsWith('0')) clean = '62' + clean.slice(1)
    return clean
  }

  return (
    <main className="p-4 md:p-6 lg:p-8 min-h-screen bg-gray-50 text-gray-900 flex flex-col gap-6">
      {/* HEADER HALAMAN */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end border-b border-gray-200 pb-5 gap-4">
        <div>
          <span className="text-xs uppercase tracking-widest text-emerald-700 font-bold">Tenant Management</span>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mt-1 mb-2">Manajemen Penghuni & Onboarding</h1>
          <p className="text-sm text-gray-600 m-0">Kelola registrasi penyewa, penambahan anggota kamar, arsip KTP, pembatalan booking, dan check-out.</p>
        </div>
        <div className="bg-white border border-gray-200 px-4 py-2.5 rounded-lg text-sm font-bold shadow-lg shrink-0 w-fit">
          Total Penghuni: <span className="text-emerald-700">{daftarPenghuni.length} Terdaftar</span>
        </div>
      </div>

      {galat && PESAN_GALAT[galat] && (
        <p role="alert" className="m-0 p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-bold">
          {PESAN_GALAT[galat]}
        </p>
      )}

      {pesan === 'terdaftar' && (
        <p role="status" className="m-0 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-bold">
          Penghuni berhasil didaftarkan. Tagihan per bulan otomatis dibuat (Diskon Sewa mulai bulan ke-{mulaiDiskon}).
        </p>
      )}

      {pesan === 'checkout' && (
        <p role="status" className="m-0 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-bold">
          Check-out selesai. Kontrak pending & tagihan belum lunas sudah dibatalkan, riwayat lunas tetap aman.
        </p>
      )}

      {pesan === 'checkout-verifikasi' && (
        <p role="status" className="m-0 p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-sm font-bold">
          Check-out selesai, tetapi ada tagihan berstatus Menunggu Verifikasi. Silakan cek menu{' '}
          <Link href="/verifikasi" className="underline">Verifikasi</Link> agar tidak ada transfer yang terlewat.
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.5fr] gap-6 items-start">
        {/* FORM REGISTRASI / TAMBAH PENGHUNI */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl sticky top-6">
          <h3 className="text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
            <span className="text-amber-800">➕</span> Registrasi / Tambah Penghuni
          </h3>
          <p className="text-xs text-gray-600 mb-5">
            Daftarkan penyewa utama atau pendamping. Tagihan dibuat per bulan (Diskon Sewa otomatis mulai bulan ke-{mulaiDiskon}).
          </p>

          <form action={tambahPenghuniAction} method="POST" encType="multipart/form-data" className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Nama Lengkap Resmi</label>
              <input type="text" name="nama" required placeholder="Sesuai KTP..." className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none transition-all" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">NIK (Opsional)</label>
                <input type="text" name="nik" placeholder="16 Digit NIK" className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none transition-all" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Nomor WA Aktif</label>
                <input type="text" name="nomorHp" required placeholder="Contoh: 081234..." className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none transition-all" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">Status Peran di Kamar</label>
              <select name="isAkunUtama" defaultValue="true" className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none">
                <option value="true">👑 Penghuni Utama (Penanggung Jawab Tagihan)</option>
                <option value="false">👥 Penghuni Pendamping (Suami/Istri/Rekan)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-teal-700 mb-1.5">Scan / Foto KTP (JPG/PNG)</label>
              <span className="text-[10px] text-gray-600 block mb-1">* Maksimal ukuran file 2 MB.</span>
              <input type="file" name="ktpfile" accept="image/*" className="w-full bg-gray-50 border border-gray-300 text-gray-700 p-2.5 rounded-lg text-xs file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Durasi Sewa Awal</label>
                <select name="durasiBulan" className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none">
                  <option value="1">1 Bulan</option>
                  <option value="3">3 Bulan</option>
                  <option value="6">6 Bulan</option>
                  <option value="12">1 Tahun</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Mulai Masuk</label>
                <input type="date" name="tanggalMasuk" defaultValue={hariIniInput} required className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none" />
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4 mt-1 flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-amber-800 mb-1.5">Email Login Tenant</label>
                <input type="email" name="email" placeholder="email@tenant.com (Opsional untuk Pendamping)" className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-amber-600 outline-none transition-all" />
              </div>
              <div>
                <label className="block text-xs font-bold text-amber-800 mb-1.5">Password Awal</label>
                <input type="text" name="password" placeholder="Kata sandi portal..." className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-amber-600 outline-none transition-all" />
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4 mt-1 flex flex-col gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Alokasi Kamar</label>
                <select name="kamarId" required className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none">
                  <option value="">-- Pilih Kamar --</option>
                  {semuaKamar.map((k) => (
                    <option key={k.id} value={k.id}>
                      Kamar {k.nomorKamar} ({k.tipe}) - Status: {infoStatus(k.status).label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-700 mb-1.5">Status Tagihan Awal</label>
                <select name="statusBayarAwal" className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none appearance-none">
                  <option value="BELUM_LUNAS">Tangguhkan (Belum Lunas)</option>
                  <option value="LUNAS_TUNAI">Bayar Langsung - Lunas Tunai (Cash)</option>
                  <option value="LUNAS_TRANSFER">Bayar Langsung - Lunas Transfer</option>
                </select>
              </div>
            </div>

            <SubmitPenghuniBtn />
          </form>
        </div>

        {/* DAFTAR PENGHUNI AKTIF */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
          <h3 className="text-lg font-bold text-gray-900 mb-1">📋 Daftar Penghuni & Booking</h3>
          <p className="text-xs text-gray-600 mb-5">Daftar seluruh penyewa aktif, pendamping, dan calon penghuni dengan booking pending.</p>

          <div className="flex flex-col gap-3">
            {daftarPenghuni.map((p) => {
              const waNumber = formatNoHpToWa(p.nomorHp)
              const tenantEmail = p.user?.email || 'Tidak Memiliki Akun Portal'
              const nomorKamarInfo = p.kamar?.nomorKamar ? `Kamar ${p.kamar.nomorKamar}` : 'Kamar Kos'
              const adaAktif = p.kontrak.some((k) => k.status === 'AKTIF')
              const adaPending = p.kontrak.some((k) => k.status === 'PENDING')
              const hanyaPending = p.isAkunUtama && !adaAktif && adaPending
              const adaVerifikasi = p.invoices.length > 0

              const defaultWaMessage = encodeURIComponent(
                `Halo Kak *${p.nama}* 👋\n\nSelamat datang di hunian kami! Data Anda untuk *${nomorKamarInfo}* telah tercatat dalam sistem.\n\n*Kredensial Login:* ${p.user ? `\n📧 Email: ${tenantEmail}\n🔑 Password: (Sesuai yang diberikan)` : '\n(Anda terdaftar sebagai penghuni pendamping kamar)'}`
              )
              const waLink = `https://wa.me/${waNumber}?text=${defaultWaMessage}`

              return (
                <div key={p.id} className="bg-gray-50 border border-gray-200 rounded-xl p-4 md:p-5 flex flex-col sm:flex-row justify-between sm:items-center gap-4 hover:border-gray-300 transition-colors shadow-lg">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center flex-wrap gap-2">
                      <Link href={`/penghuni/${p.id}`} className="m-0 text-base font-bold text-gray-900 hover:text-teal-700 no-underline">
                        {p.nama}
                      </Link>
                      <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase">
                        Kamar {p.kamar?.nomorKamar || '-'}
                      </span>
                      {p.isAkunUtama ? (
                        <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase">
                          👑 Akun Utama
                        </span>
                      ) : (
                        <span className="bg-teal-50 text-teal-700 border border-teal-200 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase">
                          👥 Pendamping
                        </span>
                      )}
                      {adaPending && (
                        <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase">
                          ⏳ Booking Pending
                        </span>
                      )}
                      {adaVerifikasi && (
                        <Link href="/verifikasi" className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase no-underline">
                          Cek Bukti Bayar
                        </Link>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-600 flex-wrap">
                      <span className="flex items-center gap-1" title="NIK">💳 {p.nik || 'NIK Kosong'}</span>
                      <span className="flex items-center gap-1">📱 {p.nomorHp}</span>
                      <span className="flex items-center gap-1">✉️ {tenantEmail}</span>
                      {p.fotoKtp ? (
                        <a href={p.fotoKtp} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline font-bold">
                          📄 Lihat KTP
                        </a>
                      ) : (
                        <span className="text-gray-500">KTP Belum Diunggah</span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 items-center flex-wrap sm:justify-end pt-3 sm:pt-0 border-t sm:border-t-0 border-gray-200">
                    <a
                      href={waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
                    >
                      💬 Kirim Info WA
                    </a>

                    <CheckoutForm penghuniId={p.id} hanyaPending={hanyaPending} actionFn={checkOutPenghuniAction} />
                  </div>
                </div>
              )
            })}

            {daftarPenghuni.length === 0 && (
              <div className="text-center p-10 border border-dashed border-gray-200 rounded-xl text-gray-600 text-sm">
                Belum ada data penghuni aktif di kamar mana pun.
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
