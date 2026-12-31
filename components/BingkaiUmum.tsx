import Link from 'next/link'

// Bagian atas dan bawah halaman umum
export default function BingkaiUmum({ nama, children }: { nama: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen text-gray-900">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex justify-between items-center gap-3">
          <Link href="/" className="font-bold text-gray-900 no-underline">{nama}</Link>
          <Link href="/login" className="shrink-0 border border-teal-700 text-teal-700 text-sm font-bold rounded-lg px-4 py-1.5 no-underline">
            Masuk
          </Link>
        </div>
        <nav className="max-w-5xl mx-auto px-4 pb-2 flex justify-between sm:justify-start sm:gap-8 text-sm">
          {[['kamar', 'Kamar'], ['fasilitas', 'Fasilitas'], ['aturan', 'Aturan'], ['kontak', 'Kontak']].map(([id, label]) => (
            <Link key={id} href={`/#${id}`} className="text-gray-600 no-underline">{label}</Link>
          ))}
        </nav>
      </header>
      <main>{children}</main>
      <footer className="text-center text-sm text-gray-600 px-4 py-6">
        Sudah penghuni? <Link href="/login" className="text-teal-700">Masuk</Link>
      </footer>
    </div>
  )
}
