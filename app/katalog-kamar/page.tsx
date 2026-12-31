import BingkaiUmum from '@/components/BingkaiUmum'
import KamarUmum from '@/components/KamarUmum'
import { infoKos } from '@/lib/infoKos'

// Selalu baca database terbaru, jangan disimpan saat build
export const dynamic = 'force-dynamic'

export default async function KatalogKamarPage() {
  const info = await infoKos()

  return (
    <BingkaiUmum nama={info.nama}>
      <div className="max-w-5xl mx-auto px-4 py-6">
        <h1 className="text-2xl font-bold mt-0 mb-4">Kamar tersedia</h1>
        <KamarUmum />
      </div>
    </BingkaiUmum>
  )
}
