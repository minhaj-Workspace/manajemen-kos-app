// Ikon garis untuk menu samping. Digambar langsung sebagai SVG (tanpa paket tambahan).
const GAMBAR = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  penghuni: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4" /><path d="M18 14.3a6.5 6.5 0 0 1 3.5 5.7" /></>,
  kamar: <><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17" /><path d="M3 21h18" /><path d="M15 12h.01" /></>,
  tagihan: <><path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21z" /><path d="M9 8h6" /><path d="M9 12h6" /></>,
  verifikasi: <><path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  laporan: <><path d="M4 4v16h16" /><path d="M8 16v-4" /><path d="M12 16V8" /><path d="M16 16v-6" /></>,
  maintenance: <path d="M15 6a4.5 4.5 0 0 0-5.7 5.7L3.5 17.5a2 2 0 0 0 3 3l5.8-5.8A4.5 4.5 0 0 0 18 9l-3 3-3-3 3-3z" />,
  keuangan: <><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M3 10h18" /><path d="M16 15h.01" /><path d="M6 6l10-3 1 3" /></>,
  kontrak: <><path d="M6 3h8l5 5v13H6z" /><path d="M14 3v5h5" /><path d="M9 13h7" /><path d="M9 17h5" /></>,
  bantuan: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" /><path d="M5.6 5.6l3.9 3.9" /><path d="M14.5 14.5l3.9 3.9" /><path d="M18.4 5.6l-3.9 3.9" /><path d="M9.5 14.5l-3.9 3.9" /></>,
  pengumuman: <><path d="M4 10v4h3l9 5V5l-9 5z" /><path d="M19 9a4 4 0 0 1 0 6" /><path d="M7 14l1.5 6h2.5l-1.3-5" /></>,
}

export type NamaIkon = keyof typeof GAMBAR

export default function IkonMenu({ nama }: { nama: NamaIkon }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {GAMBAR[nama]}
    </svg>
  )
}
