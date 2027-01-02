import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import SubmitKamarButton from '@/components/SubmitKamarButton'
import IsianTambahanKamar from '@/components/IsianTambahanKamar'
import { wajibPengelola } from '@/lib/akses'
import { bacaIsianKamar, simpanFotoKamar } from '@/lib/isianKamar'
import { STATUS_TIDAK_DISEWAKAN } from '@/lib/kamar'
import { ambilBulanMulaiDiskon } from '@/lib/tagihan'

// ==========================================
// SERVER ACTION (Aman & Tervalidasi)
// ==========================================
async function editKamarAction(formData: FormData) {
  'use server'

  // 1. Validasi Keamanan: Cek otoritas langsung di dalam Action
  await wajibPengelola()

  const id = parseInt(String(formData.get('id')), 10)
  const data = bacaIsianKamar(formData)

  if (isNaN(id) || !data.nomorKamar) {
    throw new Error('Validasi gagal: ID atau Nomor Kamar tidak valid.')
  }

  // Kamar yang masih ada penghuninya tidak boleh ditandai tidak disewakan
  if (STATUS_TIDAK_DISEWAKAN.includes(data.status)) {
    const jumlah = await prisma.penghuni.count({ where: { kamarId: id } })
    if (jumlah > 0) redirect(`/edit-kamar/${id}?pesan=berpenghuni`)
  }

  let gagal = false
  try {
    const foto = await simpanFotoKamar(formData)
    // Tanpa foto baru, foto lama tetap dipakai
    await prisma.kamar.update({ where: { id }, data: { ...data, ...(foto ? { foto } : {}) } })
  } catch (error) {
    console.error("Database Update Error:", error)
    gagal = true
  }
  if (gagal) redirect(`/edit-kamar/${id}?pesan=gagal`)

  // 4. Hapus Cache Lama: Pastikan pengguna melihat data terbaru
  revalidatePath('/edit-kamar')
  redirect('/edit-kamar?pesan=tersimpan')
}

// ==========================================
// KOMPONEN HALAMAN (Mobile-First dengan Tailwind)
// ==========================================
export default async function EditKamarPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ pesan?: string }>
}) {
  const { pesan } = await searchParams
  // Proteksi Tampilan Halaman
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()

  if (userRole !== 'operator' && userRole !== 'owner') {
    redirect('/')
  }

  // Resolusi Params (Next.js 15) & Jaring Pengaman ID
  const resolvedParams = await params
  const id = parseInt(resolvedParams.id)

  if (isNaN(id)) {
    return (
      <main className="p-4 max-w-lg mx-auto mt-10">
        <div className="bg-red-50 border border-red-600 text-red-800 p-4 rounded-lg text-center">
          Kesalahan URL: ID Kamar tidak valid.
        </div>
      </main>
    )
  }

  // Ambil data (Pre-fill) dengan proteksi error
  let kamar
  try {
    kamar = await prisma.kamar.findUnique({ where: { id } })
  } catch (error) {
    return (
      <main className="p-4 max-w-lg mx-auto mt-10">
        <div className="bg-red-50 border border-red-600 text-red-800 p-4 rounded-lg text-center">
          Gagal terhubung ke database. Coba lagi nanti.
        </div>
      </main>
    )
  }

  if (!kamar) {
    return (
      <main className="p-4 max-w-lg mx-auto mt-10">
        <div className="bg-amber-50 border border-amber-600 text-amber-800 p-4 rounded-lg text-center">
          Data kamar tidak ditemukan.
        </div>
      </main>
    )
  }

  const [semua, mulaiDiskon] = await Promise.all([
    prisma.kamar.findMany({ select: { fasilitas: true } }),
    ambilBulanMulaiDiskon(),
  ])
  const fasilitasTersimpan = [...new Set(semua.flatMap((k) => k.fasilitas))]

  return (
    <main className="p-4 md:p-8 max-w-2xl mx-auto text-gray-900">
      {pesan && (
        <p role="alert" className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-bold">
          {pesan === 'berpenghuni'
            ? 'Kamar ini masih ada penghuninya, jadi belum bisa ditandai Dalam Perbaikan atau Segera Tersedia.'
            : 'Perubahan gagal disimpan. Periksa nomor kamar (tidak boleh sama) lalu coba lagi.'}
        </p>
      )}
      
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold m-0">✏️ Edit Data Kamar</h1>
        <Link 
          href="/edit-kamar" 
          className="text-teal-700 hover:text-teal-700 transition-colors text-sm font-medium"
        >
          &larr; Kembali ke Manajemen
        </Link>
      </div>

      <form 
        action={editKamarAction} 
        className="grid gap-5 bg-gray-100 p-5 md:p-8 rounded-xl border border-gray-300 shadow-2xl"
      >
        <input type="hidden" name="id" value={kamar.id} />

        <div>
          <label className="block mb-2 font-semibold text-sm text-gray-600">Nomor Kamar</label>
          <input 
            type="text" 
            name="nomorKamar" 
            required 
            defaultValue={kamar.nomorKamar}
            className="w-full p-3 rounded-lg border border-gray-300 bg-white text-gray-900 focus:ring-2 focus:ring-teal-600 focus:outline-none transition-all"
          />
        </div>

        {/* INPUT HARGA DIUBAH KE TEXT (Agar memunculkan pre-fill dengan titik angka yg rapi) */}
        <div className="pt-2 border-t border-gray-300">
          <label className="block mb-2 font-semibold text-sm text-gray-600">Harga Dasar (Bulan 1)</label>
          <input 
            type="text" 
            name="harga" 
            required 
            defaultValue={kamar.harga ? kamar.harga.toLocaleString('id-ID') : ''}
            className="w-full p-3 rounded-lg border border-gray-300 bg-white text-gray-900 focus:ring-2 focus:ring-teal-600 focus:outline-none transition-all"
          />
        </div>

        <div>
          <label className="block mb-2 font-semibold text-sm text-gray-600">Diskon Sewa (mulai bulan ke-{mulaiDiskon})</label>
          <input 
            type="text" 
            name="hargaTertib" 
            defaultValue={kamar.hargaTertib ? kamar.hargaTertib.toLocaleString('id-ID') : ''}
            className="w-full p-3 rounded-lg border border-gray-300 bg-white text-gray-900 focus:ring-2 focus:ring-teal-600 focus:outline-none transition-all"
          />
        </div>

        <div>
          <label className="block mb-2 font-semibold text-sm text-gray-600">Tarif Sewa Harian (Opsional)</label>
          <input 
            type="text" 
            name="hargaHarian" 
            defaultValue={kamar.hargaHarian ? kamar.hargaHarian.toLocaleString('id-ID') : ''}
            className="w-full p-3 rounded-lg border border-gray-300 bg-white text-gray-900 focus:ring-2 focus:ring-teal-600 focus:outline-none transition-all"
          />
        </div>

        <IsianTambahanKamar
          tipe={kamar.tipe}
          status={kamar.status}
          fasilitas={kamar.fasilitas}
          fasilitasTersimpan={fasilitasTersimpan}
        />
        {kamar.foto && (
          <img src={kamar.foto} alt="Foto kamar sekarang" className="w-48 rounded-lg border border-gray-200" />
        )}

        <div className="pt-2">
          <SubmitKamarButton />
        </div>
      </form>
    </main>
  )
}