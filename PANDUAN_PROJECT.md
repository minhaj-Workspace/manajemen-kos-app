# Panduan Proyek `manajemen-kos-app` (Kos-App Management System)

Dokumen ini merangkum gambaran umum, teknologi, struktur folder, alur kerja fitur utama, riwayat perkembangan terakhir, dan cara menjalankan proyek `manajemen-kos-app` di komputer lokal.

> **Catatan keamanan:** Dokumen ini disusun tanpa membaca isi file `.env` maupun file rahasia lainnya, serta tidak mencantumkan nilai API key, kata sandi, token, atau URL koneksi database.

---

## 1. Gambaran Umum dan Tujuan Website

**Kos-App Management System** (properti bawaan di kode: *Gau' Deceng Property*, berlokasi di Soreang, Kota Parepare) adalah aplikasi web manajemen kos full-stack berbasis Next.js App Router dan PostgreSQL.

Tujuan utama website ini adalah menyatukan tiga kebutuhan dalam satu aplikasi:

1. **Halaman umum (tanpa login)** untuk calon penyewa melihat profil kos, kamar berstatus `TERSEDIA` atau `SEGERA`, fasilitas, aturan kos, serta tombol tanya langsung lewat WhatsApp dan pendaftaran akun.
2. **Portal Penghuni (`TENANT`)** untuk penghuni mandiri memilih kamar (bagi akun baru), melihat tagihan dan mengunggah bukti transfer, memantau kontrak/perpanjangan/pindah kamar, melapor kerusakan fasilitas, membaca pengumuman, serta mengelola profil, kata sandi, KTP, dan melihat info Wi-Fi (setelah sewa disetujui).
3. **Dasbor Pengelola (`OPERATOR` dan `OWNER`)** untuk memantau okupansi dan kas masuk secara langsung, mengelola kamar (status, harga fleksibel, fasilitas, foto), registrasi & check-out penghuni (utama maupun pendamping), menerbitkan dan memverifikasi tagihan, menangani tiket maintenance model Kanban 4 kolom, mencatat pengeluaran & prive owner, menyiarkan pengumuman, serta mengatur hak akses akun dan persetujuan perubahan KTP/peran.

Aplikasi ini juga sudah menyertakan manifest PWA (`public/manifest.json`) dan menu pintasan cepat `Ctrl + K` / `Cmd + K` (`GlobalCommandMenu.tsx`).

---

## 2. Teknologi, Framework, dan Library

Berdasarkan `package.json`, `prisma/schema.prisma`, dan file konfigurasi di root proyek:

### Dependensi Utama (`dependencies`)
| Paket | Versi | Fungsi |
| :--- | :--- | :--- |
| `next` | `16.5.3` | Framework React full-stack (App Router, Server Components, Server Actions, Route Handlers, `proxy.ts`) |
| `react` / `react-dom` | `19.2.8` | Library UI |
| `@prisma/client` | `^5.22.0` | ORM client untuk akses database PostgreSQL |
| `bcryptjs` | `^3.0.3` | Hashing dan verifikasi kata sandi pengguna |

### Dependensi Pengembangan (`devDependencies`)
| Paket | Versi | Fungsi |
| :--- | :--- | :--- |
| `typescript` | `^5` | Pemeriksaan tipe statis (mode `strict: true` di `tsconfig.json`) |
| `tailwindcss` | `^4` | Framework CSS utility-first |
| `@tailwindcss/postcss` | `^4` | Plugin PostCSS untuk Tailwind CSS v4 |
| `prisma` | `^5.22.0` | CLI Prisma untuk generate client dan sinkronisasi skema (`prisma db push`) |
| `eslint` / `eslint-config-next` | `^9` / `16.5.3` | Linter kode (core-web-vitals + TypeScript) |
| `@types/bcryptjs`, `@types/node`, `@types/react`, `@types/react-dom` | terbaru sesuai `package.json` | Definisi tipe TypeScript |

### Database, Penyimpanan & Konfigurasi
- **Database:** PostgreSQL (`provider = "postgresql"` di `prisma/schema.prisma`), menggunakan `DATABASE_URL` dan `DIRECT_URL`. Proyek ini memiliki folder `supabase/.temp/` yang menandakan penggunaan ekosistem Supabase (tidak dibaca isinya).
- **Penyimpanan berkas tertutup:** Supabase Storage (bucket `berkas-rahasia`) diakses via `fetch` REST API di `lib/berkas.ts` untuk folder `ktp`, `bukti`, dan `kamar`.
- **Autentikasi sesi:** Cookie `sesi` bertanda tangan HMAC-SHA256 (`node:crypto`) dengan masa berlaku 7 hari (`lib/sesi.ts`), dipadukan dengan `proxy.ts` untuk verifikasi dan pengalihan rute berdasarkan peran.
- **Tipografi & Gaya:** Font Google `Plus Jakarta Sans` (`app/layout.tsx`) dan tema terang (`app/globals.css`).
- **File konfigurasi penting:**
  - `next.config.ts` — konfigurasi default Next.js.
  - `tsconfig.json` — alias path `@/*` mengarah ke root proyek (`./*`).
  - `eslint.config.mjs` — menggunakan `eslint-config-next/core-web-vitals` dan `eslint-config-next/typescript`.
  - `postcss.config.mjs` — memuat `@tailwindcss/postcss`.
  - `prisma.config.ts` — konfigurasi tambahan Prisma CLI (`skills.agents`).
  - `public/manifest.json` — metadata PWA (`Kos-App Management System`).

---

## 3. Struktur Folder dan Fungsi File Penting

```text
manajemen-kos-app/
├── app/                          # Routing, halaman, layout, Server Actions, & API Routes (Next.js App Router)
│   ├── (operator)/               # Route group khusus OPERATOR & OWNER (tanpa menambah segmen URL)
│   ├── api/                      # Endpoint HTTP (berkas, cron penagihan, export CSV, logout)
│   ├── katalog-kamar/            # Katalog kamar umum & form booking lama
│   ├── login/                    # Halaman masuk akun
│   ├── pembayaran/               # Halaman pembayaran lama (di luar /portal-penghuni)
│   ├── pengguna/                 # Halaman manajemen peran akun (Owner)
│   ├── portal-penghuni/          # Portal mandiri khusus TENANT
│   ├── profil/                   # Halaman profil lama (di luar /portal-penghuni)
│   ├── register/                 # Halaman pendaftaran akun baru (role default: TENANT)
│   ├── tambah-kamar/             # Form tambah kamar terpisah (lama)
│   ├── tambah-tagihan/           # Form tambah tagihan terpisah (lama)
│   ├── globals.css               # Tailwind v4, variabel tema terang, fokus aksesibel, animasi fade-in
│   ├── layout.tsx                # Root layout (Plus Jakarta Sans, PWA meta, GlobalCommandMenu)
│   └── page.tsx                  # Beranda umum (tanpa login) atau pengalihan otomatis sesuai peran
├── components/                   # Komponen UI & form client reusable
├── lib/                          # Utilitas server/bersama (Prisma, sesi, akses, berkas, kamar, infoKos)
├── prisma/
│   ├── schema.prisma             # Skema database lengkap (6 enum, 11 model)
│   └── sql/
│       └── 2.0b-data-kamar.sql   # Skrip SQL additive untuk enum StatusKamar & kolom fasilitas/foto
├── public/                       # Aset statis & manifest.json (PWA)
├── proxy.ts                      # Pengganti middleware: validasi sesi, sanitasi cookie, & proteksi rute
├── AGENTS.md / CLAUDE.md         # Catatan aturan untuk agent coding
└── package.json                  # Skrip npm & daftar dependensi
```

### A. File Inti di Root & `lib/`
| File | Fungsi |
| :--- | :--- |
| `proxy.ts` | Berjalan di hampir semua rute. Memvalidasi cookie `sesi` bertanda tangan, **membuang** cookie `user_id`/`user_role` palsu dari browser lalu mengisinya ulang hanya dari sesi sah, mengalihkan pengguna belum login dari rute privat ke `/login`, mengarahkan `TENANT` ke `/portal-penghuni`, dan mengarahkan `OPERATOR`/`OWNER` keluar dari `/portal-penghuni` ke `/dashboard-operator`. Juga menambahkan header `Cache-Control: no-store`. |
| `lib/prisma.ts` | Singleton `PrismaClient` agar koneksi tidak menumpuk saat hot-reload di development. |
| `lib/sesi.ts` | Membuat dan memvalidasi token cookie `sesi` (HMAC-SHA256 menggunakan `SESSION_SECRET` minimal 32 karakter). Token menyertakan sidik hash password sehingga mengganti kata sandi otomatis membatalkan sesi lama. |
| `lib/akses.ts` | Helper otorisasi Server Actions/API: `ambilSesi()`, `wajibPengelola()`, `wajibOwner()`, `wajibPenghuni()`, dan `penghuniSaya()`. |
| `lib/berkas.ts` | Menyimpan dan mengambil file (`jpg`, `png`, `webp`, `gif`, `heic`, `heif`, `pdf`) dari bucket privat Supabase Storage `berkas-rahasia` (`ktp`, `bukti`, `kamar`). Mengembalikan URL internal `/api/berkas/<folder>/<uuid>.<ext>`. |
| `lib/infoKos.ts` | Membaca pengaturan publik dari tabel `Setting` (`nama_properti`, `hotline_darurat`, `alamat_kos`, `profil_kos`, `aturan_kos`) dengan nilai bawaan. Sengaja **tidak** mengambil kunci Wi-Fi. |
| `lib/kamar.ts` | Konstanta bersama server & client: `STATUS_KAMAR` (`TERSEDIA`, `BOOKING`, `TERISI`, `PERBAIKAN`, `SEGERA`), `STATUS_TIDAK_DISEWAKAN`, `SARAN_TIPE`, `FASILITAS_UMUM`, dan helper `infoStatus()`. |
| `lib/isianKamar.ts` | Parser `FormData` untuk form tambah/edit kamar (`bacaIsianKamar`) dan validator/uploader foto kamar (`simpanFotoKamar`, JPG/PNG/WEBP maks. 900 KB). |

### B. Halaman Umum, Autentikasi, & Rute Bersama
| Path | Fungsi |
| :--- | :--- |
| `app/page.tsx` | Jika belum login menampilkan `BerandaUmum`; jika sudah login mengalihkan `OPERATOR`/`OWNER` ke `/dashboard-operator` dan `TENANT` ke `/portal-penghuni`. |
| `app/katalog-kamar/page.tsx` | Menampilkan daftar kamar publik (`TERSEDIA` & `SEGERA`) menggunakan `BingkaiUmum` dan `KamarUmum`. |
| `app/katalog-kamar/[id]/booking/page.tsx` | Form pengajuan sewa kamar untuk `TENANT` (memerlukan login menurut `proxy.ts`). Catatan: unggah foto KTP di halaman lama ini belum tersambung ke Supabase Storage. |
| `app/login/page.tsx` | Form masuk dengan verifikasi `bcryptjs` dan pembuatan cookie `sesi` `httpOnly`. |
| `app/register/page.tsx` | Form pendaftaran akun baru (role default `TENANT`). |
| `app/pengguna/page.tsx` | Halaman otoritas akun untuk `OWNER` mengubah peran (`TENANT` / `OPERATOR` / `OWNER`). |
| `app/pembayaran/page.tsx`, `app/profil/page.tsx`, `app/tambah-kamar/page.tsx`, `app/tambah-tagihan/page.tsx` | Halaman versi lama/terpisah; alur utama saat ini terpusat di dalam `/portal-penghuni/*` dan `app/(operator)/*`. |

### C. Area Pengelola — `app/(operator)/`
| Path | Fungsi |
| :--- | :--- |
| `layout.tsx` & `OperatorLayoutContent.tsx` | Kerangka sidebar responsif (desktop + drawer mobile), pencarian global ke `/penghuni?search=...`, dropdown profil/pengaturan/logout, dan `<AutoRefresh intervalMs={60000} />`. |
| `dashboard-operator/page.tsx` | Ringkasan operasional: total kas masuk (`LUNAS`), tingkat okupansi, jumlah tagihan menunggu verifikasi & overdue (zona waktu WITA / UTC+8), grid kamar interaktif (`KamarModalGrid`), kontrak aktif terdekat, dan tiket maintenance aktif. |
| `edit-kamar/page.tsx` | Daftar unit kamar dengan kartu `<details>` (foto, tipe, harga dasar/tertib/harian, fasilitas, penghuni) + form tambah kamar baru (`IsianTambahanKamar`). |
| `edit-kamar/[id]/page.tsx` | Form edit data kamar, harga fleksibel, fasilitas, status, dan foto. Mencegah kamar berpenghuni diubah ke `PERBAIKAN` atau `SEGERA`. |
| `penghuni/page.tsx` | Registrasi penghuni baru (utama atau pendamping), upload KTP (maks. 2 MB ke Supabase Storage), integrasi akun `TENANT` yang sudah daftar sendiri, pilihan bayar awal (belum lunas / tunai / transfer), kalkulasi harga tertib otomatis, kirim info via WhatsApp, dan proses check-out. |
| `penghuni/[id]/page.tsx` | Detail lengkap profil penghuni, foto KTP, riwayat kontrak, dan riwayat tagihan pribadi. |
| `tagihan/page.tsx` | CRUD tagihan/invoice manual, statistik pendapatan/menunggu/tunggakan, filter pencarian, pengingat tagihan via WhatsApp, dan form edit invoice tersembunyi (`<details>`). |
| `verifikasi/page.tsx` | Antrean verifikasi pembayaran & audit KTP seluruh penghuni kamar (utama & pendamping) lewat modal pratinjau (`DocumentPreviewModal`). Aksi: Setujui & LUNAS (otomatis mengaktifkan kontrak & set kamar `TERISI`), Tolak Berkas, dan Batalkan Persetujuan (Rollback) di arsip. |
| `laporan-keuangan/page.tsx` | Laba bersih riil, indikator *Safe to Withdraw (Prive)* (`70% × labaBersih - totalPrive`), pencatatan pengeluaran & prive owner (dengan Void/hapus), pengecualian *Pengembalian Deposit* dari beban laba, riwayat tagihan lengkap dengan metode & tautan bukti bayar, serta cetak/PDF (`window.print()`). |
| `maintenance/page.tsx` | Papan Kanban 4 kolom (`PENDING`, `DIPROSES`, `SELESAI`, `RESOLVED`), tambah tiket baru, slide-over detail tiket, penetapan estimasi biaya & tanggung jawab (`Pengelola` → otomatis jadi `Pengeluaran`, `Tenant` → otomatis terbitkan `Invoice` baru saat `RESOLVED`). |
| `settings/page.tsx` | Panel pengaturan: persetujuan pembaruan KTP (`PersetujuanBerkas`), persetujuan perubahan peran (khusus `OWNER`), profil & avatar pengelola, ganti sandi, konfigurasi properti (`nama_properti`, `hotline_darurat`, `wifi_ssid`, `wifi_password`), broadcast pengumuman (`Pengumuman`), dan direktori akun & hak akses. |

### D. Portal Penghuni — `app/portal-penghuni/`
| Path | Fungsi |
| :--- | :--- |
| `layout.tsx` | Sidebar responsif (Dashboard, Keuangan Saya, Kontrak Sewa, Lapor Bantuan, Papan Pengumuman), tombol darurat WhatsApp operator, dan popover profil/logout. *(Terdapat juga `TenantLayoutContent.tsx` sebagai versi layout lama/pendamping.)* |
| `page.tsx` | Dasbor penghuni: banner pengingat jatuh tempo, metrik kamar/sisa kontrak/status tagihan, ringkasan tiket bantuan & pengumuman. Jika akun baru belum punya kamar, menampilkan `DaftarKamarTersedia`. |
| `kontrak/page.tsx` | Adaptif dua mode: (1) `ONBOARDING` mandiri bagi penyewa baru untuk mengisi nama, WhatsApp, NIK, pilih kamar `TERSEDIA`, dan durasi (otomatis mengunci kamar jadi `BOOKING`, membuat kontrak `PENDING`, dan menerbitkan invoice `BELUM_LUNAS`); (2) `PERUBAHAN` untuk perpanjang sewa, pindah unit, atau catatan khusus. |
| `keuangan/page.tsx`, `actions.ts`, `FormUnggahBukti.tsx` | Menampilkan tagihan aktif, unggah bukti transfer (maks. 2 MB ke Supabase Storage, mengubah status ke `MENUNGGU_VERIFIKASI`), dan riwayat pembayaran lunas. |
| `bantuan/page.tsx`, `actions.ts` | Client Component untuk pelaporan kerusakan fasilitas (dengan foto opsional maks. 2 MB) dan daftar status pengerjaan tiket kamar penghuni. |
| `pengumuman/page.tsx` | Papan pengumuman dari tabel `Pengumuman` (dengan fallback teks jika query gagal). |
| `profil/page.tsx`, `FormKtp.tsx` | Edit nama panggilan & nomor WhatsApp, ubah kata sandi, melihat kredensial Wi-Fi (hanya tampil bila ada kontrak `AKTIF`), unggah/ajukan pembaruan KTP (melalui tabel `PersetujuanBerkas` jika KTP lama sudah ada), serta ringkasan tata tertib kos. |

### E. API Routes — `app/api/`
| Endpoint | Method | Fungsi |
| :--- | :--- | :--- |
| `/api/berkas/[folder]/[nama]` | `GET` | Menyajikan file dari Supabase Storage (`berkas-rahasia`). Folder `kamar` bersifat publik (`Cache-Control: public`). Folder `ktp` dan `bukti` wajib login dan hanya dapat diakses pengelola (`OWNER`/`OPERATOR`) atau pemilik berkas/penghuni kamar terkait. |
| `/api/cron/penagihan` | `GET` | Endpoint scheduler (didesain untuk pukul 00:01 WITA). Dilindungi header `Authorization: Bearer <CRON_SECRET>`. Mendeteksi tagihan `BELUM_LUNAS` yang melewati jatuh tempo (WITA) dan menyiapkan log untuk pengingat WhatsApp di masa depan. |
| `/api/export/laporan` | `GET` | Mengekspor seluruh data `Invoice` ke file CSV (dengan BOM UTF-8 agar rapi di Excel Windows). Wajib sesi `OWNER` atau `OPERATOR`. |
| `/api/logout` | `GET` / `POST` | Menghapus cookie `sesi` (serta sisa cookie lama `user_id`, `user_role`) dan mengarahkan ke `/login` (`303`). |

### F. Komponen Bersama — `components/`
| Komponen | Fungsi |
| :--- | :--- |
| `AutoRefresh.tsx` | Memanggil `router.refresh()` secara berkala saat tab browser aktif (`visibilityState === 'visible'`), dipasang terpusat di `(operator)/layout.tsx` dengan interval 60 detik. |
| `BerandaUmum.tsx`, `BingkaiUmum.tsx`, `KamarUmum.tsx` | Tampilan landing page umum tanpa login (header, navigasi bagian, kartu kamar `TERSEDIA`/`SEGERA`, fasilitas, aturan, kontak WhatsApp, footer). |
| `BelumPunyaKamar.tsx`, `DaftarKamarTersedia.tsx` | Tampilan ramah untuk akun `TENANT` baru yang belum memiliki kamar agar tidak terjebak di halaman kosong. |
| `DocumentPreviewModal.tsx` | Modal pratinjau gambar/tautan dokumen (KTP dan bukti transfer) di halaman verifikasi. |
| `GlobalCommandMenu.tsx` | Command palette (`Ctrl+K` / `Cmd+K`) untuk lompat cepat antar menu utama (disembunyikan di halaman umum `/`, `/katalog-kamar`, `/login`, `/register`). |
| `IkonMenu.tsx` | Kumpulan ikon SVG inline ringan untuk sidebar operator dan penghuni tanpa dependensi eksternal. |
| `InputFotoKamar.tsx`, `IsianTambahanKamar.tsx` | Kompresi/resize foto kamar di sisi browser (maks. 1280 px, JPEG ≤ 900 KB) serta input tipe, checklist fasilitas, dan status kamar. |
| `KamarModalGrid.tsx` | Grid kartu kamar interaktif di dasbor operator dengan modal detail unit, foto, fasilitas, dan daftar penghuni lengkap dengan tombol WhatsApp. |
| `*ClientActions.tsx`, `SubmitKamarButton.tsx` | Tombol pending (`useFormStatus`) dan form konfirmasi (`confirm()`) untuk modul kamar, keuangan, maintenance, penghuni, pengaturan, tagihan, dan verifikasi. |
| `SettingsPopover.tsx` | Komponen popover profil/pengaturan/logout versi lama. |

### G. Ringkasan Model Database (`prisma/schema.prisma`)
- **Enum:** `RoleType` (`OWNER`, `OPERATOR`, `TENANT`), `StatusKamar` (`TERSEDIA`, `BOOKING`, `TERISI`, `PERBAIKAN`, `SEGERA`), `StatusKontrak` (`PENDING`, `AKTIF`, `SELESAI`), `StatusInvoice` (`BELUM_LUNAS`, `MENUNGGU_VERIFIKASI`, `LUNAS`), `StatusMaintenance` (`PENDING`, `DIPROSES`, `SELESAI`, `RESOLVED`), `StatusPersetujuan` (`PENDING`, `APPROVED`, `REJECTED`).
- **Model:** `User`, `Kamar`, `Penghuni`, `Kontrak`, `Invoice`, `Maintenance`, `Pengeluaran`, `Pengumuman`, `Setting`, `PersetujuanRole`, `PersetujuanBerkas`.

---

## 4. Alur Kerja Aplikasi

### A. Autentikasi, Sesi, dan Hak Akses
1. Pengguna mendaftar lewat `/register` (membuat `User` dengan role `TENANT` dan password ter-hash `bcryptjs`) atau didaftarkan oleh pengelola di `/penghuni`.
2. Saat login di `/login`, Server Action memeriksa password lalu menulis cookie `sesi` bertanda tangan HMAC-SHA256 (`httpOnly`, `sameSite: 'lax'`, `secure` di produksi).
3. Setiap permintaan melewati `proxy.ts`:
   - `proxy.ts` memverifikasi tanda tangan dan masa berlaku cookie `sesi`, lalu membaca `id` & `role` terbaru langsung dari database.
   - Cookie `user_id` dan `user_role` kiriman browser selalu dihapus dan diisi ulang dari sesi yang sah.
   - Pengunjung belum login hanya boleh membuka halaman umum (`/`, `/katalog-kamar`, `/login`, `/register`, serta `/api/berkas/kamar/...`).
   - `TENANT` diarahkan ke `/portal-penghuni`; `OPERATOR` dan `OWNER` diarahkan ke `/dashboard-operator`.
4. Di dalam Server Actions dan API Routes sensitif, pemeriksaan peran dilakukan kembali menggunakan `lib/akses.ts` (`wajibPengelola`, `wajibOwner`, `wajibPenghuni`, `penghuniSaya`).

### B. Alur Penyewa Baru & Siklus Kontrak–Pembayaran
```text
Pengunjung melihat / atau /katalog-kamar
  → Daftar di /register (role TENANT)
  → Login di /login → masuk /portal-penghuni (DaftarKamarTersedia)
  → Pilih kamar → /portal-penghuni/kontrak?kamar=<id> (Mode ONBOARDING)
  → Submit (transaksi Prisma):
       • Buat/perbarui Penghuni (isAkunUtama = true)
       • Kamar.status = BOOKING
       • Kontrak.status = PENDING
       • Invoice.status = BELUM_LUNAS (jatuh tempo +3 hari)
  → Penghuni unggah bukti bayar di /portal-penghuni/keuangan
       • File disimpan ke Supabase Storage (folder bukti)
       • Invoice.status = MENUNGGU_VERIFIKASI
  → Pengelola meninjau KTP & bukti bayar di /verifikasi
       • Setujui & LUNAS (transaksi Prisma):
            Invoice.status = LUNAS (tanggalBayar diisi)
            Kontrak.status = AKTIF
            Kamar.status   = TERISI
       • Tolak → Invoice.status kembali ke BELUM_LUNAS
  → Setelah Kontrak AKTIF, info Wi-Fi muncul di /portal-penghuni/profil
```

Pengelola juga dapat mendaftarkan penghuni secara langsung dari `/penghuni` (bisa sekaligus menghubungkan akun `TENANT` yang sudah mendaftar sendiri dengan email yang sama, menambah penghuni pendamping `isAkunUtama = false`, menerapkan harga diskon tertib `hargaTertib` untuk bulan ke-2+, dan langsung menandai lunas tunai/transfer).

### C. Alur Maintenance & Otomatisasi Keuangan
1. Penghuni mengajukan laporan di `/portal-penghuni/bantuan` (status awal `PENDING`) atau pengelola membuat tiket di `/maintenance?action=new`.
2. Di papan Kanban `/maintenance`, pengelola memindahkan tiket: `PENDING` → `DIPROSES` → `SELESAI` → `RESOLVED`.
3. Pada panel detail tiket, pengelola menetapkan `estimasiBiaya` dan `tanggungJawab`.
4. Ketika status diubah ke `RESOLVED` dan ada biaya > 0:
   - Jika `Pengelola`: otomatis membuat catatan di tabel `Pengeluaran` (mengurangi laba bersih).
   - Jika `Tenant`: otomatis menerbitkan `Invoice` baru (`BELUM_LUNAS`, jatuh tempo +3 hari) untuk kontrak aktif kamar tersebut.

### D. Alur Penyimpanan & Akses Berkas
- Foto kamar (`kamar`), foto KTP (`ktp`), dan bukti bayar (`bukti`) pada alur utama diunggah melalui `lib/berkas.ts` ke bucket tertutup Supabase Storage dan disajikan ulang melalui `/api/berkas/[folder]/[nama]`.
- Foto kamar dapat diakses publik; KTP dan bukti bayar hanya boleh dibuka pengelola atau penghuni pemiliknya/sekamar.
- Saat penghuni yang sudah memiliki KTP mengunggah KTP baru di `/portal-penghuni/profil`, file masuk ke antrean `PersetujuanBerkas` dan baru menggantikan `fotoKtp` setelah disetujui pengelola di `/settings`.

### E. Ringkasan Perkembangan Git Terakhir
Riwayat 21 commit terbaru menunjukkan urutan pengerjaan proyek (terbaru di atas):
- `54fdff1` — Langkah 2.1a: halaman umum tanpa login (`BerandaUmum`, `BingkaiUmum`, `KamarUmum`, `lib/infoKos.ts`).
- `4f5f9cb` — Langkah 2.1: penyewa baru tidak buntu setelah mendaftar (`BelumPunyaKamar`, `DaftarKamarTersedia`).
- `af20649` — Langkah 2.0b: status kamar baru (`PERBAIKAN`, `SEGERA`), tipe, fasilitas, dan foto kamar (`lib/kamar.ts`, `lib/isianKamar.ts`, `prisma/sql/2.0b-data-kamar.sql`).
- `7f8d1b6` — Langkah 2.0a: ikon menu samping SVG (`components/IkonMenu.tsx`).
- `16da020` — Langkah 4.1: migrasi gaya dasar terang dan efek gerak ringan.
- `2ea4dce` & `d27a8f8` — Langkah 1.4: penyimpanan KTP/bukti bayar ke bucket tertutup Supabase, penghapusan password Wi-Fi dari kode, dan perlambatan auto-refresh ke 60 detik.
- `9135366` — Langkah 1.3: pembaruan Next.js ke `16.5.3` dan tambalan paket.
- `8889c45` & `4592d3c` — Langkah 1.2: pemeriksaan hak akses di tombol/Server Actions/unduhan & aturan ubah peran.
- `b65eb99` — Langkah 1.1: login dan sesi aman bertanda tangan (`lib/sesi.ts`, `proxy.ts`).
- `b974a66` s.d. `89152d8` — Pembangunan awal sistem manajemen kos, portal penghuni, upload KTP, layout responsif, dan modul finansial/maintenance.

### F. Catatan Teknis yang Perlu Diketahui Pengembang
- **Penyimpanan berkas belum seragam di semua modul:** alur utama (`penghuni`, `edit-kamar`, `portal-penghuni/keuangan`, `portal-penghuni/profil`) sudah memakai Supabase Storage (`lib/berkas.ts`), sedangkan `portal-penghuni/bantuan/actions.ts` dan `app/(operator)/settings/page.tsx` (foto profil operator) masih menyimpan Base64 data URL di database, dan `app/profil/page.tsx` (halaman lama) masih menulis ke `public/uploads/`.
- **Halaman kuitansi belum ada:** tautan `/portal-penghuni/keuangan/cetak/[id]` di `app/portal-penghuni/keuangan/page.tsx` belum memiliki file route `page.tsx`.
- **Halaman lama/duplikat masih tersimpan:** `app/profil/page.tsx`, `app/pembayaran/page.tsx`, `app/tambah-kamar/page.tsx`, `app/tambah-tagihan/page.tsx`, `app/portal-penghuni/TenantLayoutContent.tsx`, dan `components/SettingsPopover.tsx` masih ada di repo.
- **Teks label lama:** deskripsi input KTP di `app/(operator)/penghuni/page.tsx` masih tertulis *"Tersimpan aman (Base64) di Database"*, padahal Server Action-nya sudah menyimpan ke Supabase Storage.
- **Endpoint laporan cetak & CSV:** `/laporan-keuangan` menggunakan `window.print()` dengan utility class `print:*`, sedangkan `/api/export/laporan` mengekspor seluruh `Invoice` dalam format CSV.

---

## 5. Cara Menjalankan Proyek di Komputer Lokal

### Prasyarat
- **Node.js** versi 20 atau lebih baru (sesuai `@types/node: ^20` di `package.json`) dan `npm`.
- Instance database **PostgreSQL** (misalnya dari Supabase) yang dapat diakses.
- Project **Supabase Storage** dengan bucket privat bernama `berkas-rahasia` (dibutuhkan untuk upload foto kamar, KTP, dan bukti bayar).

### Langkah-langkah

1. **Masuk ke folder proyek & instal dependensi:**
   ```bash
   cd manajemen-kos-app
   npm install
   ```
   Perintah `postinstall` di `package.json` otomatis menjalankan `prisma generate`.

2. **Siapkan variabel lingkungan (`.env`):**
   Buat atau lengkapi file `.env` di folder utama proyek (**jangan di-commit ke Git**; `.env*` sudah masuk `.gitignore`). Berikut daftar **nama variabel** yang dirujuk oleh kode proyek (isi nilainya sesuai kredensial lokal/staging Anda):

   | Nama Variabel | Dirujuk di | Keterangan |
   | :--- | :--- | :--- |
   | `DATABASE_URL` | `prisma/schema.prisma` | URL koneksi PostgreSQL untuk runtime aplikasi (mis. connection pooler) |
   | `DIRECT_URL` | `prisma/schema.prisma` | URL koneksi PostgreSQL langsung untuk perintah Prisma (`db push`) |
   | `SESSION_SECRET` | `lib/sesi.ts` | String acak rahasia minimal **32 karakter** untuk menandatangani cookie `sesi` |
   | `SUPABASE_URL` | `lib/berkas.ts` | URL dasar project Supabase untuk akses Storage API |
   | `SUPABASE_SECRET_KEY` | `lib/berkas.ts` | Kunci server/secret Supabase untuk unggah & baca bucket privat `berkas-rahasia` |
   | `CRON_SECRET` | `app/api/cron/penagihan/route.ts` | Token rahasia Bearer untuk memanggil endpoint `/api/cron/penagihan` |

3. **Sinkronkan skema database:**
   ```bash
   npm run db:push
   ```
   *(Menjalankan `prisma db push`.)*
   Jika Anda memperbarui database lama dari sebelum Langkah 2.0b, skrip SQL additive tersedia di [2.0b-data-kamar.sql](prisma/sql/2.0b-data-kamar.sql).

4. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` di browser.

5. **Perintah berguna lainnya:**
   ```bash
   npm run lint    # Menjalankan ESLint
   npm run build   # Membangun aplikasi untuk produksi
   npm run start   # Menjalankan hasil build produksi
   ```

6. **Catatan akun awal:**
   Registrasi mandiri di `/register` selalu membuat akun dengan peran `TENANT`. Untuk membuat atau menaikkan akun pertama menjadi `OWNER` atau `OPERATOR`, ubah kolom `role` pada tabel `User` langsung melalui SQL/database manager (mis. Supabase Table Editor atau Prisma Studio) — setelah itu `OWNER` dapat mengatur peran pengguna lain dari menu **Settings** atau `/pengguna`.
