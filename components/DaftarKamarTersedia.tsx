import Link from 'next/link'
import { prisma } from '@/lib/prisma'

// Daftar kamar kosong untuk akun yang belum punya kamar.
export default async function DaftarKamarTersedia() {
  const daftar = await prisma.kamar.findMany({
    where: { status: 'TERSEDIA' },
    orderBy: { nomorKamar: 'asc' },
  })

  return (
    <div className="text-gray-900">
      <div className="border-b border-gray-200 pb-4 mb-5">
        <h1 className="text-2xl font-bold m-0 mb-1">Selamat datang di Kos-App</h1>
        <p className="text-sm text-gray-600 m-0">
          Anda belum punya kamar. Pilih salah satu kamar di bawah untuk mengajukan sewa.
        </p>
      </div>

      {daftar.length === 0 ? (
        <p className="bg-white border border-gray-200 rounded-xl p-6 text-sm text-gray-600">
          Saat ini belum ada kamar yang tersedia. Silakan hubungi pengelola kos.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {daftar.map((kamar) => (
            <div key={kamar.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden flex flex-col">
              {kamar.foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={kamar.foto} alt={`Foto kamar ${kamar.nomorKamar}`} className="w-full h-40 object-cover" />
              ) : (
                <div className="w-full h-40 bg-gray-100 flex items-center justify-center text-sm text-gray-500">Belum ada foto</div>
              )}
              <div className="p-4 flex flex-col gap-2 flex-1">
                <h2 className="text-base font-bold m-0">
                  Kamar {kamar.nomorKamar} <span className="text-xs font-normal text-gray-600">({kamar.tipe})</span>
                </h2>
                <p className="m-0 text-sm font-bold text-emerald-700">
                  Rp {kamar.harga.toLocaleString('id-ID')} <span className="text-xs font-normal text-gray-600">/ bulan</span>
                </p>
                <p className="m-0 text-xs text-gray-600 flex-1">
                  {kamar.fasilitas.length > 0 ? kamar.fasilitas.join(', ') : 'Fasilitas belum dicantumkan'}
                </p>
                <Link
                  href={`/portal-penghuni/kontrak?kamar=${kamar.id}`}
                  className="block text-center bg-teal-700 text-white text-sm font-bold px-4 py-2 rounded-lg no-underline"
                >
                  Pilih kamar ini
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
