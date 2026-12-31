import { prisma } from '@/lib/prisma'
import { infoKos } from '@/lib/infoKos'
import BingkaiUmum from '@/components/BingkaiUmum'
import KamarUmum from '@/components/KamarUmum'

const JUDUL = 'text-lg font-bold mt-0 mb-3'
const KOTAK = 'bg-white border border-gray-200 rounded-xl p-4 text-sm text-gray-700'

export default async function BerandaUmum() {
  const info = await infoKos()
  const kamar = await prisma.kamar.findMany({ select: { fasilitas: true } })
  const fasilitas = [...new Set(kamar.flatMap((k) => k.fasilitas))].sort()
  const tautanWa = info.wa
    ? `https://wa.me/${info.wa}?text=${encodeURIComponent('Halo, saya ingin bertanya tentang kamar kos.')}`
    : null

  return (
    <BingkaiUmum nama={info.nama}>
      <section className="bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 py-8">
          <h1 className="text-2xl sm:text-3xl font-bold mt-0 mb-2">Kos nyaman untuk mahasiswa dan karyawan</h1>
          <p className="mt-0 mb-5 text-gray-600">{info.alamat}</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <a href="#kamar" className="text-center bg-teal-700 text-white text-sm font-bold rounded-lg px-5 py-3 no-underline">
              Lihat kamar tersedia
            </a>
            {tautanWa && (
              <a href={tautanWa} target="_blank" rel="noopener noreferrer" className="text-center border border-gray-300 text-gray-900 text-sm font-bold rounded-lg px-5 py-3 no-underline">
                Tanya lewat WhatsApp
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 py-6 flex flex-col gap-8">
        <section>
          <h2 className={JUDUL}>Tentang kos</h2>
          <p className="m-0 text-gray-600 text-sm">{info.profil}</p>
        </section>

        <section id="kamar">
          <h2 className={JUDUL}>Kamar tersedia</h2>
          <KamarUmum />
        </section>

        <section id="fasilitas">
          <h2 className={JUDUL}>Fasilitas kamar</h2>
          {fasilitas.length === 0 ? (
            <p className="m-0 text-gray-600 text-sm">Fasilitas belum dicantumkan.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {fasilitas.map((f) => (
                <span key={f} className="bg-white border border-gray-200 rounded-full px-3 py-1 text-sm">{f}</span>
              ))}
            </div>
          )}
        </section>

        <section id="aturan">
          <h2 className={JUDUL}>Aturan kos</h2>
          <ul className={`${KOTAK} m-0 list-disc pl-8`}>
            {info.aturan.map((a) => <li key={a} className="py-0.5">{a}</li>)}
          </ul>
        </section>

        <section id="kontak">
          <h2 className={JUDUL}>Kontak</h2>
          <div className={KOTAK}>
            <p className="m-0">Alamat: {info.alamat}</p>
            {tautanWa && (
              <p className="mt-2 mb-0">
                WhatsApp: <a href={tautanWa} target="_blank" rel="noopener noreferrer" className="text-teal-700">+{info.wa}</a>
              </p>
            )}
          </div>
        </section>
      </div>
    </BingkaiUmum>
  )
}
