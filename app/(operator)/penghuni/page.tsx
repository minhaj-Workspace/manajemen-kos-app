import { prisma } from '@/lib/prisma'
import { simpanBerkas } from '@/lib/berkas'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import bcrypt from 'bcryptjs'
import { SubmitPenghuniBtn, CheckoutForm } from '@/components/PenghuniClientActions'
import { infoStatus, STATUS_TIDAK_DISEWAKAN } from '@/lib/kamar'

// ==========================================
// SERVER ACTIONS (Base64 Database Storage & Validasi Maks 2 MB)
// ==========================================
async function tambahPenghuniAction(formData: FormData) {
  'use server'
  
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()
  if (userRole !== 'operator' && userRole !== 'owner') throw new Error('Akses ditolak')

  const nama = formData.get('nama') as string
  const nik = formData.get('nik') as string // FITUR BARU: Menangkap NIK
  const nomorHp = formData.get('nomorHp') as string
  const email = formData.get('email') as string
  const passwordPlain = formData.get('password') as string
  const kamarIdStr = formData.get('kamarId') as string
  const durasiBulanStr = formData.get('durasiBulan') as string
  const tanggalMasukStr = formData.get('tanggalMasuk') as string
  const isAkunUtamaStr = formData.get('isAkunUtama') as string
  const statusBayarAwal = formData.get('statusBayarAwal') as string // FITUR BARU: Opsi bayar awal
  const ktpfile = formData.get('ktpfile') as File | null

  if (!nama || !nomorHp || !kamarIdStr) return

  const kamarId = parseInt(kamarIdStr, 10)
  const durasiBulan = durasiBulanStr ? parseInt(durasiBulanStr, 10) : 1
  const tanggalMasuk = tanggalMasukStr ? new Date(tanggalMasukStr) : new Date()
  const isAkunUtama = isAkunUtamaStr === 'true'
  
  try {
    const kamar = await prisma.kamar.findUnique({ where: { id: kamarId } })
    if (!kamar || STATUS_TIDAK_DISEWAKAN.includes(kamar.status)) return

    // 2. Simpan berkas KTP ke penyimpanan tertutup
    let alamatKtp = null
    if (ktpfile && ktpfile.size > 0) {
      const MAX_SIZE = 2 * 1024 * 1024
      if (ktpfile.size > MAX_SIZE) {
        throw new Error('Gagal: Ukuran file KTP terlalu besar (Maksimal 2 MB)')
      }
      alamatKtp = await simpanBerkas(ktpfile, 'ktp')
    }

    await prisma.$transaction(async (tx) => {
      let userIdToLink = null

      if (isAkunUtama && email) {
        const existingUser = await tx.user.findUnique({ where: { email }, include: { penghuni: true } })
        if (existingUser) {
          // Penyewa sudah mendaftar sendiri: hubungkan akunnya agar data kamarnya tampil
          if (existingUser.role === 'TENANT' && !existingUser.penghuni) userIdToLink = existingUser.id
        } else if (passwordPlain) {
          const hashedPassword = await bcrypt.hash(passwordPlain, 10)
          const newUser = await tx.user.create({
            data: { email, password: hashedPassword, role: 'TENANT' }
          })
          userIdToLink = newUser.id
        }
      }

      // PERBAIKAN: Menggunakan field `fotoKtp` dan `nik` sesuai schema.prisma
      const newPenghuni = await tx.penghuni.create({
        data: {
          nama,
          nik: nik || null,
          nomorHp,
          tanggalMasuk: tanggalMasuk,
          userId: userIdToLink,
          kamarId: kamarId,
          isAkunUtama: isAkunUtama,
          fotoKtp: alamatKtp 
        }
      })

      await tx.kamar.update({
        where: { id: kamarId },
        data: { status: 'TERISI' }
      })

      if (isAkunUtama) {
        const kontrakBaru = await tx.kontrak.create({
          data: {
            kamarId: kamarId,
            penghuniId: newPenghuni.id,
            tanggalMulai: tanggalMasuk,
            durasiBulan: durasiBulan,
            status: 'AKTIF'
          }
        })

        // PERBAIKAN FATAL: Logika Kalkulasi Harga Tertib untuk durasi sewa > 1 bulan
        const hargaBulanPertama = kamar.harga
        const hargaBulanBerikutnya = kamar.hargaTertib || kamar.harga
        const totalTagihan = durasiBulan === 1 
          ? hargaBulanPertama 
          : hargaBulanPertama + (hargaBulanBerikutnya * (durasiBulan - 1))

        // PERBAIKAN: Menentukan status pembayaran jika bayar di muka (Cash/Transfer)
        let statusInvoice = 'BELUM_LUNAS'
        let metode = null
        let tglBayar = null

        if (statusBayarAwal === 'LUNAS_TUNAI') {
          statusInvoice = 'LUNAS'
          metode = 'Tunai'
          tglBayar = new Date()
        } else if (statusBayarAwal === 'LUNAS_TRANSFER') {
          statusInvoice = 'LUNAS'
          metode = 'Transfer'
          tglBayar = new Date()
        }

        await tx.invoice.create({
          data: {
            kamarId: kamarId,
            kontrakId: kontrakBaru.id,
            penghuniId: newPenghuni.id,
            jumlah: totalTagihan, 
            jatuhTempo: tanggalMasuk,
            status: statusInvoice as 'BELUM_LUNAS' | 'LUNAS',
            metodePembayaran: metode,
            tanggalBayar: tglBayar
          }
        })
      }
    })

    revalidatePath('/penghuni')
    revalidatePath('/dashboard-operator')
    revalidatePath('/laporan-keuangan') // Tambahan agar langsung masuk ke lapkeu jika lunas
  } catch (error) {
    console.error("Gagal mendaftarkan penghuni:", error)
  }
}

async function checkOutPenghuniAction(formData: FormData) {
  'use server'
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()
  if (userRole !== 'operator' && userRole !== 'owner') throw new Error('Akses ditolak')

  const penghuniId = parseInt(formData.get('penghuniId') as string, 10)
  const kamarIdRaw = formData.get('kamarId') as string
  const kamarId = kamarIdRaw ? parseInt(kamarIdRaw, 10) : null

  if (!penghuniId) return

  try {
    await prisma.$transaction(async (tx) => {
      await tx.kontrak.updateMany({
        where: { penghuniId: penghuniId, status: 'AKTIF' },
        data: { status: 'SELESAI' }
      })

      await tx.penghuni.update({
        where: { id: penghuniId },
        data: { kamarId: null, isAkunUtama: false }
      })

      if (kamarId) {
        const sisaPenghuni = await tx.penghuni.count({ where: { kamarId } })
        if (sisaPenghuni === 0) {
          await tx.kamar.update({
            where: { id: kamarId },
            data: { status: 'TERSEDIA' }
          })
        }
      }
    })

    revalidatePath('/penghuni')
    revalidatePath('/dashboard-operator')
  } catch (error) {
    console.error("Gagal proses checkout:", error)
  }
}

// ==========================================
// KOMPONEN HALAMAN (Mobile-First & Tailwind)
// ==========================================
export default async function KelolaPenghuniPage() {
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()

  if (userRole !== 'operator' && userRole !== 'owner') redirect('/')

  const semuaKamar = await prisma.kamar.findMany({
    where: { status: { in: ['TERSEDIA', 'BOOKING', 'TERISI'] } },
    orderBy: { nomorKamar: 'asc' }
  })

  const daftarPenghuni = await prisma.penghuni.findMany({
    where: { kamarId: { not: null } },
    include: { kamar: true, user: true },
    orderBy: { tanggalMasuk: 'desc' }
  })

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
          <p className="text-sm text-gray-600 m-0">Kelola registrasi penyewa, penambahan anggota kamar, arsip KTP, dan *check-out*.</p>
        </div>
        <div className="bg-white border border-gray-200 px-4 py-2.5 rounded-lg text-sm font-bold shadow-lg shrink-0 w-fit">
          Total Penghuni: <span className="text-emerald-700">{daftarPenghuni.length} Aktif</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.5fr] gap-6 items-start">
        
        {/* FORM REGISTRASI / TAMBAH PENGHUNI */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl sticky top-6">
          <h3 className="text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
            <span className="text-amber-800">➕</span> Registrasi / Tambah Penghuni
          </h3>
          <p className="text-xs text-gray-600 mb-5">Daftarkan penyewa utama atau pendamping lengkap dengan berkas KTP.</p>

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
              <span className="text-[10px] text-gray-600 block mb-1">* Maksimal ukuran file 2 MB. Tersimpan aman (Base64) di Database.</span>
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
                <input type="date" name="tanggalMasuk" defaultValue={new Date().toISOString().split('T')[0]} required className="w-full bg-gray-50 border border-gray-300 text-gray-900 p-3 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 outline-none" />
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
                  {semuaKamar.map(k => (
                    <option key={k.id} value={k.id}>
                      Kamar {k.nomorKamar} ({k.tipe}) - Status: {infoStatus(k.status).label}
                    </option>
                  ))}
                </select>
              </div>
              
              {/* FITUR BARU: Penentuan Pembayaran Langsung */}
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
          <h3 className="text-lg font-bold text-gray-900 mb-1">📋 Daftar Penghuni Aktif</h3>
          <p className="text-xs text-gray-600 mb-5">Daftar seluruh penyewa dan anggota kamar yang aktif.</p>

          <div className="flex flex-col gap-3">
            {daftarPenghuni.map((p: any) => {
              const waNumber = formatNoHpToWa(p.nomorHp)
              const tenantEmail = p.user?.email || 'Tidak Memiliki Akun Portal'
              const nomorKamarInfo = p.kamar?.nomorKamar ? `Kamar ${p.kamar.nomorKamar}` : 'Kamar Kos'
              
              const defaultWaMessage = encodeURIComponent(
                `Halo Kak *${p.nama}* 👋\n\nSelamat datang di hunian kami! Data Anda untuk *${nomorKamarInfo}* telah tercatat dalam sistem.\n\nAkses portal kos melalui link:\n🔗 Website Anda\n\n*Kredensial Login:* ${p.user ? `\n📧 Email: ${tenantEmail}\n🔑 Password: (Sesuai yang diberikan)` : '\n(Anda terdaftar sebagai penghuni pendamping kamar)'}`
              )
              const waLink = `https://wa.me/${waNumber}?text=${defaultWaMessage}`

              return (
                <div key={p.id} className="bg-gray-50 border border-gray-200 rounded-xl p-4 md:p-5 flex flex-col sm:flex-row justify-between sm:items-center gap-4 hover:border-gray-300 transition-colors shadow-lg">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center flex-wrap gap-2">
                      <h4 className="m-0 text-base font-bold text-gray-900">{p.nama}</h4>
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

                    <CheckoutForm penghuniId={p.id} kamarId={p.kamarId} actionFn={checkOutPenghuniAction} />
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