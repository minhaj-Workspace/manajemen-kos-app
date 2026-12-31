import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { infoStatus } from '@/lib/kamar'

// Daftar kamar untuk pengunjung tanpa login. Data penghuni sengaja tidak pernah diambil.
export default async function KamarUmum() {
  const daftar = await prisma.kamar.findMany({
    where: { status: { in: ['TERSEDIA', 'SEGERA'] } },
    orderBy: [{ status: 'asc' }, { nomorKamar: 'asc' }],
    select: {
      id: true, nomorKamar: true, tipe: true, status: true,
      harga: true, hargaHarian: true, fasilitas: true, foto: true,
    },
  })

  if (daftar.length === 0) {
    return (
      <p className="m-0 bg-white border border-gray-200 rounded-xl p-5 text-sm text-gray-600">
        Saat ini semua kamar terisi. Hubungi pengelola untuk info kamar berikutnya.
      </p>
    )
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {daftar.map((kamar) => (
        <div key={kamar.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden flex flex-col">
          {kamar.foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={kamar.foto} alt={`Foto kamar ${kamar.nomorKamar}`} loading="lazy" className="w-full h-44 object-cover" />
          ) : (
            <div className="w-full h-44 bg-gray-100 flex items-center justify-center text-sm text-gray-500">Belum ada foto</div>
          )}
          <div className="p-4 flex flex-col gap-2 flex-1">
            <div className="flex justify-between items-start gap-2">
              <h3 className="m-0 text-base font-bold">Kamar {kamar.nomorKamar} · {kamar.tipe}</h3>
              <span className={`shrink-0 text-xs border rounded-full px-2 py-0.5 ${infoStatus(kamar.status).warna}`}>
                {infoStatus(kamar.status).label}
              </span>
            </div>
            <p className="m-0 text-sm font-bold text-emerald-700">
              Rp {kamar.harga.toLocaleString('id-ID')} <span className="text-xs font-normal text-gray-600">/ bulan</span>
            </p>
            {kamar.hargaHarian ? (
              <p className="m-0 text-xs text-gray-600">Harian: Rp {kamar.hargaHarian.toLocaleString('id-ID')}</p>
            ) : null}
            <div className="text-xs text-gray-600 flex-1">
              {kamar.fasilitas.length === 0 ? (
                'Fasilitas belum dicantumkan'
              ) : kamar.fasilitas.length <= 3 ? (
                kamar.fasilitas.join(', ')
              ) : (
                <details>
                  <summary className="cursor-pointer">
                    {kamar.fasilitas.slice(0, 3).join(', ')} <span className="text-teal-700">· lihat semua</span>
                  </summary>
                  <p className="mt-1 mb-0">{kamar.fasilitas.join(', ')}</p>
                </details>
              )}
            </div>
            {kamar.status === 'TERSEDIA' && (
              <Link href="/register" className="block text-center bg-teal-700 text-white text-sm font-bold px-4 py-2 rounded-lg no-underline">
                Daftar untuk sewa
              </Link>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
