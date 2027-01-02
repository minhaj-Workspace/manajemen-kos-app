import { prisma } from '@/lib/prisma'
import Link from 'next/link'
import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { AddKamarButton, DeleteKamarForm } from '@/components/KamarClientActions'
import IsianTambahanKamar from '@/components/IsianTambahanKamar'
import { ambilSesi, wajibOwner, wajibPengelola } from '@/lib/akses'
import { bacaIsianKamar, simpanFotoKamar } from '@/lib/isianKamar'
import { infoStatus } from '@/lib/kamar'
import { ambilBulanMulaiDiskon, bacaBulanMulaiDiskon, KUNCI_DISKON_MULAI_BULAN } from '@/lib/tagihan'

// ==========================================
// SERVER ACTIONS (Aman & Anti-Crash)
// ==========================================
async function tambahKamarAction(formData: FormData) {
  'use server'
  
  // 1. Proteksi Keamanan Lapis Server
  await wajibPengelola()

  const data = bacaIsianKamar(formData)
  if (!data.nomorKamar) return

  let pesan = 'tersimpan'
  try {
    const sudahAda = await prisma.kamar.findUnique({ where: { nomorKamar: data.nomorKamar } })
    if (sudahAda) {
      pesan = 'ganda'
    } else {
      const foto = await simpanFotoKamar(formData)
      await prisma.kamar.create({ data: { ...data, foto } })
    }
  } catch (error) {
    console.error("Gagal menambah kamar:", error)
    pesan = 'gagal'
  }

  revalidatePath('/edit-kamar')
  redirect(`/edit-kamar?pesan=${pesan}`)
}

// Aturan Diskon Sewa berlaku untuk semua kamar dan hanya diubah oleh Owner
async function simpanBulanDiskonAction(formData: FormData) {
  'use server'
  await wajibOwner()
  const value = String(bacaBulanMulaiDiskon(String(formData.get('bulanMulai') || '')))
  await prisma.setting.upsert({
    where: { key: KUNCI_DISKON_MULAI_BULAN },
    update: { value },
    create: { key: KUNCI_DISKON_MULAI_BULAN, value },
  })
  revalidatePath('/edit-kamar')
  revalidatePath('/tagihan')
  revalidatePath('/penghuni')
  revalidatePath('/portal-penghuni', 'layout')
  redirect('/edit-kamar?pesan=diskon')
}

async function hapusKamarAction(formData: FormData) {
  'use server'
  
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()
  if (userRole !== 'operator' && userRole !== 'owner') throw new Error('Akses ditolak')

  const id = parseInt(formData.get('id') as string)
  if (isNaN(id)) return

  try {
    const kamarCek = await prisma.kamar.findUnique({ 
      where: { id }, 
      include: { penghuni: true } 
    })

    if (kamarCek?.penghuni && kamarCek.penghuni.length > 0) {
      console.warn(`Kamar ${kamarCek.nomorKamar} tidak bisa dihapus karena masih terisi.`)
      return 
    }

    await prisma.kamar.delete({ where: { id } })
    revalidatePath('/edit-kamar')
  } catch (error) {
    console.error("Gagal menghapus kamar:", error)
  }
}

// ==========================================
// KOMPONEN HALAMAN (Mobile-First Card Layout)
// ==========================================
const PESAN: Record<string, string> = {
  tersimpan: 'Kamar berhasil disimpan.',
  ganda: 'Nomor kamar itu sudah ada. Kamar tidak disimpan.',
  gagal: 'Kamar gagal disimpan. Coba lagi.',
  diskon: 'Aturan Diskon Sewa berhasil disimpan.',
}

export default async function DaftarKamarPage({ searchParams }: { searchParams: Promise<{ pesan?: string }> }) {
  const { pesan } = await searchParams
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()

  if (userRole !== 'operator' && userRole !== 'owner') {
    redirect('/')
  }

  const adalahOwner = (await ambilSesi())?.role === 'OWNER'

  const [daftarKamar, mulaiDiskon] = await Promise.all([
    prisma.kamar.findMany({
      include: { penghuni: true },
      orderBy: { nomorKamar: 'asc' }
    }),
    ambilBulanMulaiDiskon(),
  ])

  const fasilitasTersimpan = [...new Set(daftarKamar.flatMap((k) => k.fasilitas))]

  return (
    <main className="p-4 md:p-8 min-h-screen bg-gray-50 text-gray-900">
      
      {/* Header */}
      <div className="border-b border-gray-200 pb-5 mb-6">
        <span className="text-xs uppercase tracking-widest text-emerald-700 font-bold">
          Manajemen Operasional
        </span>
        <h1 className="text-2xl font-bold text-gray-900 mt-1 mb-1 flex items-center gap-2">
          <span className="text-amber-800">🚪</span> Daftar & Pengaturan Kamar
        </h1>
        <p className="text-sm text-gray-600">
          Kelola status unit kamar, fasilitas, dan harga sewa fleksibel secara real-time.
        </p>
      </div>

      {pesan && PESAN[pesan] && (
        <p role="status" className={`mb-4 p-3 rounded-lg border text-sm font-bold ${pesan === 'tersimpan' || pesan === 'diskon' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {PESAN[pesan]}
        </p>
      )}

      {/* Aturan Diskon Sewa (berlaku untuk semua kamar) */}
      <div className="mb-6 bg-white border border-gray-200 rounded-xl p-4 md:p-5 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 m-0">🏷️ Aturan Diskon Sewa</h2>
          <p className="text-xs text-gray-600 m-0 mt-1">
            Berlaku untuk semua kamar, mulai bulan ke-{mulaiDiskon}. Harga diskonnya diisi di tiap kamar.
            Tagihan yang sudah terbit tidak berubah.
          </p>
        </div>
        {adalahOwner ? (
          <form action={simpanBulanDiskonAction} className="flex items-end gap-2 shrink-0">
            <label className="text-xs font-bold text-gray-600">
              Mulai bulan ke-
              <input type="number" name="bulanMulai" min={1} max={60} required key={mulaiDiskon} defaultValue={mulaiDiskon} className="block mt-1 w-24 bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded-lg text-sm outline-none focus:ring-1 focus:ring-teal-600" />
            </label>
            <button type="submit" className="bg-teal-700 hover:bg-teal-800 text-white font-bold py-2 px-4 rounded-lg text-sm cursor-pointer">
              Simpan
            </button>
          </form>
        ) : (
          <p className="text-xs text-gray-600 italic m-0 shrink-0">Hanya Owner yang bisa mengubah.</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* Kolom Kiri: Daftar Kamar */}
        <div className="lg:col-span-2 bg-white border border-gray-200 rounded-xl p-4 md:p-6 shadow-xl">
          <h2 className="text-lg font-bold text-gray-900 mb-4 pb-3 border-b border-gray-200">
            📋 Daftar Unit Kamar
          </h2>

          <p className="text-xs text-gray-600 mb-3">Klik kartu untuk melihat semua informasi.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            {daftarKamar.map((kamar) => {
              const status = infoStatus(kamar.status)
              const rupiah = (n: number | null) => (n ? `Rp ${n.toLocaleString('id-ID')}` : null)

              return (
                <details key={kamar.id} className="bg-gray-50 border border-gray-200 rounded-lg overflow-hidden open:sm:col-span-2 open:border-teal-200">
                  <summary className="cursor-pointer list-none">
                    {kamar.foto ? (
                      <img src={kamar.foto} alt={`Foto kamar ${kamar.nomorKamar}`} loading="lazy" className="w-full h-36 object-cover" />
                    ) : (
                      <div className="w-full h-36 bg-gray-100 flex items-center justify-center text-xs text-gray-600">Belum ada foto</div>
                    )}
                    <div className="p-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-lg text-gray-900">Kamar {kamar.nomorKamar}</h3>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${status.warna}`}>
                          {status.label}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600">{kamar.tipe}</p>
                      <p className="text-sm font-bold text-emerald-700">{rupiah(kamar.harga) ?? 'Rp 0'} <span className="font-normal text-gray-600">/ bulan</span></p>
                    </div>
                  </summary>

                  <div className="border-t border-gray-200 p-3 flex flex-col gap-3 text-sm">
                    <div>
                      <p className="text-[10px] text-gray-600 uppercase tracking-wider mb-1">Fasilitas</p>
                      {kamar.fasilitas.length > 0 ? (
                        <ul className="flex flex-wrap gap-1.5">
                          {kamar.fasilitas.map((f) => (
                            <li key={f} className="px-2 py-1 bg-white border border-gray-200 rounded text-xs">{f}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-gray-600">Belum diisi. Tekan Edit untuk menambahkan.</p>
                      )}
                    </div>
                    <p>Bulan 1 (Dasar): <b>{rupiah(kamar.harga) ?? 'Rp 0'}</b></p>
                    <p>Diskon Sewa (mulai bulan ke-{mulaiDiskon}): <b>{rupiah(kamar.hargaTertib) ?? 'Tidak ada'}</b></p>
                    <p>Harian: <b>{rupiah(kamar.hargaHarian) ?? 'Tidak aktif'}</b></p>
                    <p>Penghuni: <b>{kamar.penghuni.map((p) => p.nama).join(', ') || 'Kosong'}</b></p>

                    <div className="flex gap-2 pt-2 border-t border-gray-200">
                      <Link href={`/edit-kamar/${kamar.id}`} className="flex-1 text-center bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 rounded text-xs font-bold">
                        Edit
                      </Link>
                      <DeleteKamarForm id={kamar.id} hapusAction={hapusKamarAction} />
                    </div>
                  </div>
                </details>
              )
            })}

            {daftarKamar.length === 0 && (
              <div className="text-center p-8 text-gray-600 border border-dashed border-gray-300 rounded-lg sm:col-span-2">
                Belum ada data kamar terdaftar di sistem.
              </div>
            )}
          </div>
        </div>

        {/* Kolom Kanan: Form Tambah Kamar */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 md:p-6 shadow-xl">
          <h2 className="text-lg font-bold text-gray-900 mb-4 pb-3 border-b border-gray-200">
            ➕ Tambah Unit Baru
          </h2>
          
          <form action={tambahKamarAction} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-2">Nomor Kamar</label>
              <input 
                type="text" 
                name="nomorKamar" 
                required 
                placeholder="Contoh: 101" 
                className="w-full p-3 bg-gray-50 border border-gray-300 text-gray-900 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none" 
              />
            </div>
            
            <IsianTambahanKamar fasilitasTersimpan={fasilitasTersimpan} />
            
            <div className="border-t border-gray-200 pt-3">
              <label className="block text-xs font-bold text-gray-600 mb-2">Harga Dasar (Bulan 1)</label>
              <input 
                type="text" 
                name="harga" 
                required 
                placeholder="Contoh: 600.000" 
                className="w-full p-3 bg-gray-50 border border-gray-300 text-gray-900 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none" 
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-2">Diskon Sewa (mulai bulan ke-{mulaiDiskon})</label>
              <input 
                type="text" 
                name="hargaTertib" 
                placeholder="Contoh: 550.000" 
                className="w-full p-3 bg-gray-50 border border-gray-300 text-gray-900 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none" 
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-2">Tarif Sewa Harian (Opsional)</label>
              <input 
                type="text" 
                name="hargaHarian" 
                placeholder="Contoh: 50.000 (Kosongkan jika tidak aktif)" 
                className="w-full p-3 bg-gray-50 border border-gray-300 text-gray-900 rounded-lg text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none" 
              />
            </div>
            
            <div className="pt-2">
              <AddKamarButton />
            </div>
          </form>
        </div>

      </div>
    </main>
  )
}