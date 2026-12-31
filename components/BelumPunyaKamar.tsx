import Link from 'next/link'

// Ditampilkan di menu portal untuk akun baru yang belum pernah memesan kamar.
export default function BelumPunyaKamar({ judul }: { judul: string }) {
  return (
    <div className="max-w-xl mx-auto mt-6 bg-white border border-gray-200 rounded-xl p-6 text-center">
      <h1 className="text-lg font-bold text-gray-900 m-0 mb-2">{judul}</h1>
      <p className="text-sm text-gray-600 m-0 mb-4">
        Menu ini terisi setelah Anda memesan kamar. Lihat dulu kamar yang tersedia.
      </p>
      <Link href="/portal-penghuni" className="inline-block bg-teal-700 text-white text-sm font-bold px-4 py-2 rounded-lg no-underline">
        Lihat kamar tersedia
      </Link>
    </div>
  )
}
