import { prisma } from '@/lib/prisma'
import { ambilSesi, wajibPenghuni } from '@/lib/akses'
import {
  ambilBulanMulaiDiskon,
  buatTagihanPerBulan,
  formatTanggal,
  formatTanggalInput,
  hitungBulanAwalPerpanjangan,
  parseTanggalInput,
  tambahBulanAman,
} from '@/lib/tagihan'
import { FormBatalPengajuan } from '@/components/TombolBatalPengajuan'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'

class GalatKontrak extends Error {
  kode: string
  constructor(kode: string) {
    super(kode)
    this.kode = kode
  }
}

// ==========================================
// SERVER ACTION: KELOLA KONTRAK & ONBOARDING TERPADU
// ==========================================
async function prosesKontrakAction(formData: FormData) {
  'use server'
  const userId = (await wajibPenghuni()).id

  const mode = String(formData.get('mode') || '') // 'ONBOARDING' atau 'PERUBAHAN'
  const kamarId = parseInt(String(formData.get('kamarId') || ''), 10)
  const durasiBulan = parseInt(String(formData.get('durasiBulan') || ''), 10)
  const jenisPengajuan = String(formData.get('jenisPengajuan') || '')
  const nik = String(formData.get('nik') || '').trim()
  const nama = String(formData.get('nama') || '').trim()
  const nomorHp = String(formData.get('nomorHp') || '').trim()
  const tanggalMulaiInput = parseTanggalInput(String(formData.get('tanggalMulai') || ''))

  const kembali = (kode: string) => redirect(`/portal-penghuni/kontrak?galat=${kode}`)

  if (![1, 3, 6, 12].includes(durasiBulan)) kembali('data')

  const penghuni = await prisma.penghuni.findUnique({
    where: { userId },
    include: {
      kontrak: {
        where: { status: { in: ['PENDING', 'AKTIF'] } },
        orderBy: { createdAt: 'desc' },
      },
      kamar: true,
    },
  })

  if (mode === 'ONBOARDING') {
    if (!penghuni && (!nama || !nomorHp)) kembali('data')
    if (!Number.isFinite(kamarId) || kamarId <= 0) kembali('data')
    if (!tanggalMulaiInput) kembali('tanggal')
    if (penghuni?.kamarId && penghuni.kontrak.length > 0) kembali('sudah')
  } else if (mode === 'PERUBAHAN') {
    if (!penghuni || !penghuni.kamarId || !penghuni.kamar) kembali('data')
    if (!['PERPANJANG', 'PINDAH_KAMAR'].includes(jenisPengajuan)) kembali('data')
    if (jenisPengajuan === 'PINDAH_KAMAR' && (!Number.isFinite(kamarId) || kamarId <= 0)) {
      kembali('kamar-tujuan')
    }
  } else {
    kembali('data')
  }

  let kodeGalat: string | null = null
  try {
    await prisma.$transaction(async (tx) => {
      const mulaiDiskon = await ambilBulanMulaiDiskon(tx)

      if (mode === 'ONBOARDING') {
        const tanggalMulai = tanggalMulaiInput!

        // Cek ulang di dalam transaksi supaya tidak dobel pengajuan
        const cekPenghuni = await tx.penghuni.findUnique({
          where: { userId },
          include: { kontrak: { where: { status: { in: ['PENDING', 'AKTIF'] } } } },
        })
        if (cekPenghuni?.kamarId && cekPenghuni.kontrak.length > 0) {
          throw new GalatKontrak('sudah')
        }

        // Kunci kamar secara atomik: hanya berhasil jika statusnya masih TERSEDIA
        const terkunci = await tx.kamar.updateMany({
          where: { id: kamarId, status: 'TERSEDIA' },
          data: { status: 'BOOKING' },
        })
        if (terkunci.count === 0) throw new GalatKontrak('kamar')

        const kamarPilihan = await tx.kamar.findUnique({ where: { id: kamarId } })
        if (!kamarPilihan) throw new GalatKontrak('kamar')

        const isian = { kamarId: kamarPilihan.id, isAkunUtama: true, tanggalMasuk: tanggalMulai }
        const penyewa = cekPenghuni
          ? await tx.penghuni.update({
              where: { id: cekPenghuni.id },
              data: { ...isian, nik: nik || cekPenghuni.nik },
            })
          : await tx.penghuni.create({
              data: { ...isian, userId, nama, nomorHp, nik: nik || null },
            })

        const kontrakBaru = await tx.kontrak.create({
          data: {
            penghuniId: penyewa.id,
            kamarId: kamarPilihan.id,
            durasiBulan,
            tanggalMulai,
            status: 'PENDING',
          },
        })

        // Jatuh tempo tagihan bulan ke-1: 3 hari dari sekarang agar booking tidak menggantung
        const jatuhTempoPertama = new Date()
        jatuhTempoPertama.setDate(jatuhTempoPertama.getDate() + 3)

        await buatTagihanPerBulan(tx, {
          kamarId: kamarPilihan.id,
          harga: kamarPilihan.harga,
          hargaTertib: kamarPilihan.hargaTertib,
          penghuniId: penyewa.id,
          kontrakId: kontrakBaru.id,
          tanggalMulai,
          durasiBulan,
          bulanAwal: 1,
          mulaiDiskon,
          jatuhTempoPertama,
          statusAwal: 'BELUM_LUNAS',
          metodePembayaran: 'Transfer Bank / QRIS',
        })
      } else if (penghuni && penghuni.kamarId && penghuni.kamar) {
        // Satu pengajuan dalam satu waktu, supaya tagihan tidak terbit dobel
        const masihPending = await tx.kontrak.count({
          where: { penghuniId: penghuni.id, status: 'PENDING' },
        })
        if (masihPending > 0) throw new GalatKontrak('sudah')

        if (jenisPengajuan === 'PINDAH_KAMAR') {
          if (kamarId === penghuni.kamarId) throw new GalatKontrak('kamar-sama')

          const terkunci = await tx.kamar.updateMany({
            where: { id: kamarId, status: 'TERSEDIA' },
            data: { status: 'BOOKING' },
          })
          if (terkunci.count === 0) throw new GalatKontrak('kamar')

          const kamarTujuan = await tx.kamar.findUnique({ where: { id: kamarId } })
          if (!kamarTujuan) throw new GalatKontrak('kamar')

          const kamarLamaId = penghuni.kamarId
          const tanggalMulai = tanggalMulaiInput ?? new Date()

          await tx.penghuni.update({ where: { id: penghuni.id }, data: { kamarId: kamarTujuan.id } })

          const sisaPenghuniLama = await tx.penghuni.count({ where: { kamarId: kamarLamaId } })
          if (sisaPenghuniLama === 0) {
            await tx.kamar.updateMany({
              where: { id: kamarLamaId, status: { in: ['TERISI', 'BOOKING'] } },
              data: { status: 'TERSEDIA' },
            })
          }

          const kontrakBaru = await tx.kontrak.create({
            data: {
              penghuniId: penghuni.id,
              kamarId: kamarTujuan.id,
              durasiBulan,
              tanggalMulai,
              status: 'PENDING',
            },
          })

          const jatuhTempoPertama = new Date()
          jatuhTempoPertama.setDate(jatuhTempoPertama.getDate() + 3)

          await buatTagihanPerBulan(tx, {
            kamarId: kamarTujuan.id,
            harga: kamarTujuan.harga,
            hargaTertib: kamarTujuan.hargaTertib,
            penghuniId: penghuni.id,
            kontrakId: kontrakBaru.id,
            tanggalMulai,
            durasiBulan,
            bulanAwal: 1,
            mulaiDiskon,
            jatuhTempoPertama,
            statusAwal: 'BELUM_LUNAS',
            metodePembayaran: 'Transfer Bank / QRIS',
          })
        } else {
          // PERPANJANG di kamar yang sama: lanjutkan urutan bulan agar Diskon Sewa berlanjut
          const kamarSaatIni = await tx.kamar.findUnique({ where: { id: penghuni.kamarId } })
          if (!kamarSaatIni) throw new GalatKontrak('kamar')

          const bulanAwal = await hitungBulanAwalPerpanjangan(tx, penghuni.id, kamarSaatIni.id)

          const kontrakTerakhir = await tx.kontrak.findFirst({
            where: {
              penghuniId: penghuni.id,
              kamarId: kamarSaatIni.id,
              status: { in: ['AKTIF', 'PENDING'] },
            },
            orderBy: { tanggalMulai: 'desc' },
          })

          const tanggalDefault = kontrakTerakhir
            ? tambahBulanAman(new Date(kontrakTerakhir.tanggalMulai), kontrakTerakhir.durasiBulan)
            : new Date()
          const tanggalMulai = tanggalMulaiInput ?? tanggalDefault

          const kontrakBaru = await tx.kontrak.create({
            data: {
              penghuniId: penghuni.id,
              kamarId: kamarSaatIni.id,
              durasiBulan,
              tanggalMulai,
              status: 'PENDING',
            },
          })

          const jatuhTempoPertama = new Date()
          jatuhTempoPertama.setDate(jatuhTempoPertama.getDate() + 3)

          await buatTagihanPerBulan(tx, {
            kamarId: kamarSaatIni.id,
            harga: kamarSaatIni.harga,
            hargaTertib: kamarSaatIni.hargaTertib,
            penghuniId: penghuni.id,
            kontrakId: kontrakBaru.id,
            tanggalMulai,
            durasiBulan,
            bulanAwal,
            mulaiDiskon,
            jatuhTempoPertama,
            statusAwal: 'BELUM_LUNAS',
            metodePembayaran: 'Transfer Bank / QRIS',
          })
        }
      }
    })

    revalidatePath('/portal-penghuni/kontrak')
    revalidatePath('/portal-penghuni/keuangan')
    revalidatePath('/portal-penghuni')
    revalidatePath('/katalog-kamar')
    revalidatePath('/dashboard-operator')
    revalidatePath('/tagihan')
    revalidatePath('/verifikasi')
    revalidatePath('/penghuni')
  } catch (error) {
    if (error instanceof GalatKontrak) {
      kodeGalat = error.kode
    } else {
      console.error('Gagal memproses aksi kontrak:', error)
      kodeGalat = 'gagal'
    }
  }

  if (kodeGalat) kembali(kodeGalat)
  redirect('/portal-penghuni/keuangan')
}

// ==========================================
// SERVER ACTION: BATALKAN PENGAJUAN PENDING OLEH PENGHUNI
// ==========================================
async function batalkanPengajuanAction(formData: FormData) {
  'use server'
  const userId = (await wajibPenghuni()).id
  const kontrakId = parseInt(String(formData.get('kontrakId') || ''), 10)
  if (!Number.isFinite(kontrakId) || kontrakId <= 0) {
    redirect('/portal-penghuni/kontrak?galat=data')
  }

  let kodeGalat: string | null = null
  try {
    await prisma.$transaction(async (tx) => {
      const penghuni = await tx.penghuni.findUnique({ where: { userId } })
      if (!penghuni) throw new GalatKontrak('data')

      const kontrak = await tx.kontrak.findFirst({
        where: { id: kontrakId, penghuniId: penghuni.id, status: 'PENDING' },
      })
      if (!kontrak) throw new GalatKontrak('batal-gagal')

      // Jangan batalkan otomatis bila sudah ada pembayaran atau bukti transfer yang dikirim
      const sudahAdaBayar = await tx.invoice.count({
        where: {
          kontrakId: kontrak.id,
          status: { in: ['LUNAS', 'MENUNGGU_VERIFIKASI'] },
        },
      })
      if (sudahAdaBayar > 0) throw new GalatKontrak('sudah-bayar')

      await tx.kontrak.update({
        where: { id: kontrak.id },
        data: { status: 'DIBATALKAN' },
      })

      await tx.invoice.updateMany({
        where: { kontrakId: kontrak.id, status: 'BELUM_LUNAS' },
        data: { status: 'DIBATALKAN', keterangan: 'Dibatalkan oleh penghuni' },
      })

      const sisaKontrakBerjalan = await tx.kontrak.count({
        where: {
          penghuniId: penghuni.id,
          kamarId: kontrak.kamarId,
          status: { in: ['AKTIF', 'PENDING'] },
        },
      })

      if (sisaKontrakBerjalan === 0) {
        if (penghuni.kamarId === kontrak.kamarId) {
          // Batal pindah kamar: kembalikan ke kamar dari kontrak yang masih aktif
          const kontrakLama = await tx.kontrak.findFirst({
            where: { penghuniId: penghuni.id, status: 'AKTIF' },
            orderBy: { tanggalMulai: 'desc' },
          })
          await tx.penghuni.update({
            where: { id: penghuni.id },
            data: kontrakLama
              ? { kamarId: kontrakLama.kamarId }
              : { kamarId: null, isAkunUtama: false },
          })
          if (kontrakLama) {
            await tx.kamar.updateMany({
              where: { id: kontrakLama.kamarId, status: 'TERSEDIA' },
              data: { status: 'TERISI' },
            })
          }
        }

        const sisaPenghuni = await tx.penghuni.count({ where: { kamarId: kontrak.kamarId } })
        if (sisaPenghuni === 0) {
          await tx.kamar.updateMany({
            where: { id: kontrak.kamarId, status: 'BOOKING' },
            data: { status: 'TERSEDIA' },
          })
        }
      }
    })

    revalidatePath('/portal-penghuni/kontrak')
    revalidatePath('/portal-penghuni/keuangan')
    revalidatePath('/portal-penghuni')
    revalidatePath('/katalog-kamar')
    revalidatePath('/dashboard-operator')
    revalidatePath('/tagihan')
    revalidatePath('/verifikasi')
    revalidatePath('/penghuni')
  } catch (error) {
    if (error instanceof GalatKontrak) {
      kodeGalat = error.kode
    } else {
      console.error('Gagal membatalkan pengajuan:', error)
      kodeGalat = 'gagal'
    }
  }

  if (kodeGalat) redirect(`/portal-penghuni/kontrak?galat=${kodeGalat}`)
  redirect('/portal-penghuni/kontrak?pesan=dibatalkan')
}

// ==========================================
// KOMPONEN UTAMA (ADAPTIVE UI)
// ==========================================
const PESAN_GALAT: Record<string, string> = {
  data: 'Isian belum lengkap. Periksa nama, nomor WhatsApp, kamar, dan durasi.',
  tanggal: 'Tanggal mulai sewa tidak valid. Silakan pilih tanggal dari kalender.',
  kamar: 'Kamar itu baru saja dipesan orang lain atau sudah tidak tersedia. Silakan pilih kamar lain.',
  'kamar-tujuan': 'Silakan pilih kamar tujuan terlebih dahulu jika ingin pindah kamar.',
  'kamar-sama': 'Kamar tujuan harus berbeda dari kamar Anda saat ini.',
  sudah: 'Anda sudah punya kamar atau pengajuan yang sedang berjalan.',
  'sudah-bayar': 'Pengajuan ini sudah memiliki pembayaran atau bukti bayar yang sedang dicek. Hubungi pengelola jika ingin membatalkan.',
  'batal-gagal': 'Pengajuan tidak ditemukan atau sudah diproses.',
  gagal: 'Pengajuan gagal disimpan. Silakan coba lagi.',
}

const WARNA_STATUS_KONTRAK: Record<string, { bg: string; warna: string; border: string; label: string }> = {
  AKTIF: { bg: '#ecfdf3', warna: '#067647', border: '#abefc6', label: 'Aktif' },
  PENDING: { bg: '#fffaeb', warna: '#93370d', border: '#fedf89', label: 'Menunggu Pembayaran' },
  SELESAI: { bg: '#f2f4f7', warna: '#374151', border: '#d0d5dd', label: 'Selesai' },
  DIBATALKAN: { bg: '#fef3f2', warna: '#b42318', border: '#fecdca', label: 'Dibatalkan' },
}

export default async function KontrakPenghuniPage({
  searchParams,
}: {
  searchParams: Promise<{ kamar?: string; galat?: string; pesan?: string }>
}) {
  const { kamar: kamarDipilih, galat, pesan } = await searchParams
  const sesi = await ambilSesi()
  if (!sesi || sesi.role !== 'TENANT') redirect('/')

  const [penghuni, mulaiDiskon, kamarTersedia] = await Promise.all([
    prisma.penghuni.findUnique({
      where: { userId: sesi.id },
      include: {
        kamar: true,
        kontrak: {
          orderBy: { createdAt: 'desc' },
          include: {
            kamar: true,
            invoices: {
              select: { id: true, status: true },
            },
          },
        },
      },
    }),
    ambilBulanMulaiDiskon(),
    prisma.kamar.findMany({
      where: { status: 'TERSEDIA' },
      orderBy: { nomorKamar: 'asc' },
    }),
  ])

  const daftarKontrak = penghuni?.kontrak || []
  const kontrakBerjalan =
    daftarKontrak.find((k) => k.status === 'AKTIF') ??
    daftarKontrak.find((k) => k.status === 'PENDING') ??
    null

  const belumPunyaKamar = !penghuni || !penghuni.kamarId || !kontrakBerjalan
  const hariIniInput = formatTanggalInput(new Date())

  let tanggalMulaiFormatted = '-'
  let tanggalSelesaiFormatted = '-'
  if (kontrakBerjalan) {
    const tglMulai = new Date(kontrakBerjalan.tanggalMulai)
    const tglSelesai = tambahBulanAman(tglMulai, kontrakBerjalan.durasiBulan || 1)
    tanggalMulaiFormatted = formatTanggal(tglMulai)
    tanggalSelesaiFormatted = formatTanggal(tglSelesai)
  }

  return (
    <div style={{ padding: '24px 30px', fontFamily: 'inherit', backgroundColor: '#f9fafb', minHeight: '100vh', color: '#111827', boxSizing: 'border-box' }}>
      {/* HEADER UTAMA */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#0f766e', fontWeight: 'bold' }}>LEGAL & LEASE SELF-SERVICE PORTAL</span>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', color: '#111827', margin: '4px 0 4px 0' }}>Manajemen Kontrak & Pilihan Unit</h1>
          <p style={{ color: '#4b5563', fontSize: '13px', margin: 0 }}>Kelola dokumen kontrak hunian, booking unit mandiri, perpanjangan sewa, dan tagihan bulanan.</p>
        </div>
        {penghuni?.kamar && !belumPunyaKamar && (
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', padding: '8px 16px', borderRadius: '8px', fontSize: '13px', color: '#067647', fontWeight: 'bold' }}>
            Unit Aktif: Kamar {penghuni.kamar.nomorKamar}
          </div>
        )}
      </div>

      {galat && PESAN_GALAT[galat] && (
        <p role="alert" style={{ backgroundColor: '#fef3f2', border: '1px solid #fecdca', color: '#b42318', borderRadius: '8px', padding: '12px 16px', fontSize: '13px', marginTop: 0 }}>
          {PESAN_GALAT[galat]}
        </p>
      )}

      {pesan === 'dibatalkan' && (
        <p role="status" style={{ backgroundColor: '#ecfdf3', border: '1px solid #abefc6', color: '#067647', borderRadius: '8px', padding: '12px 16px', fontSize: '13px', marginTop: 0 }}>
          Pengajuan kontrak berhasil dibatalkan. Tagihan yang belum dibayar juga dibatalkan dan kamar kembali tersedia.
        </p>
      )}

      {/* KONDISI 1: BELUM PUNYA KAMAR / TENANT BARU (ONBOARDING MANDIRI) */}
      {belumPunyaKamar ? (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '28px', maxWidth: '850px', margin: '0 auto', boxShadow: '0 10px 25px -5px rgba(16,24,40,0.12)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
            <span style={{ fontSize: '28px' }}>🚀</span>
            <div>
              <h2 style={{ fontSize: '18px', color: '#111827', margin: 0, fontWeight: 'bold' }}>Pendaftaran & Pemilihan Unit Kamar Mandiri</h2>
              <p style={{ color: '#4b5563', fontSize: '12px', margin: '2px 0 0 0' }}>Pilih kamar tersedia, tentukan tanggal mulai & durasi, dan tagihan akan diterbitkan per bulan secara otomatis.</p>
            </div>
          </div>

          {kamarTersedia.length === 0 ? (
            <div style={{ backgroundColor: '#f2f4f7', padding: '24px', borderRadius: '8px', textAlign: 'center', color: '#b42318', fontSize: '13px' }}>
              Maaf, saat ini belum ada unit kamar yang berstatus <strong>TERSEDIA</strong>. Silakan hubungi operator properti.
            </div>
          ) : (
            <form action={prosesKontrakAction} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <input type="hidden" name="mode" value="ONBOARDING" />

              {!penghuni && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
                  <label style={{ fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>
                    Nama Lengkap (sesuai KTP) *
                    <input type="text" name="nama" required maxLength={100} autoComplete="name" style={{ display: 'block', marginTop: '6px', width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px' }} />
                  </label>
                  <label style={{ fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>
                    Nomor WhatsApp *
                    <input type="tel" name="nomorHp" required maxLength={20} autoComplete="tel" placeholder="081234567890" style={{ display: 'block', marginTop: '6px', width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px' }} />
                  </label>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Pilih Unit Kamar Tersedia *</label>
                  <select name="kamarId" required defaultValue={kamarTersedia.some((k) => String(k.id) === kamarDipilih) ? kamarDipilih : ''} style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                    <option value="">-- Pilih Kamar Tersedia --</option>
                    {kamarTersedia.map((k) => (
                      <option key={k.id} value={k.id}>
                        Kamar {k.nomorKamar} - {k.tipe} (Rp {k.harga.toLocaleString('id-ID')}/bln
                        {k.hargaTertib && k.hargaTertib > 0 ? `, Diskon Rp ${k.hargaTertib.toLocaleString('id-ID')} bln ${mulaiDiskon}+` : ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Tanggal Mulai Sewa *</label>
                  <input type="date" name="tanggalMulai" required defaultValue={hariIniInput} style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }} />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Durasi Kontrak Awal *</label>
                  <select name="durasiBulan" required style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                    <option value="1">1 Bulan</option>
                    <option value="3">3 Bulan (Triwulan)</option>
                    <option value="6">6 Bulan (Semester)</option>
                    <option value="12">12 Bulan (1 Tahun - Rekomendasi)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Nomor Induk Kependudukan (NIK KTP)</label>
                <input type="text" name="nik" defaultValue={penghuni?.nik || ''} placeholder="Masukkan 16 digit NIK..." style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }} />
              </div>

              <div style={{ backgroundColor: 'rgba(15, 118, 110, 0.08)', border: '1px solid rgba(15, 118, 110, 0.25)', padding: '12px 16px', borderRadius: '8px', fontSize: '12px', color: '#0f766e', lineHeight: 1.5 }}>
                <strong>Info Tagihan & Diskon Sewa:</strong> Tagihan diterbitkan <strong>per bulan</strong> di menu Keuangan. Jika kamar memiliki harga Diskon Sewa, potongan otomatis berlaku mulai <strong>bulan ke-{mulaiDiskon}</strong> (berlanjut saat kontrak diperpanjang; bulan yang melanggar aturan memakai harga normal).
              </div>

              <button type="submit" style={{ backgroundColor: '#0f766e', color: '#ffffff', border: 'none', padding: '12px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', alignSelf: 'flex-start' }}>
                🚀 Kirim Pendaftaran & Terbitkan Tagihan
              </button>
            </form>
          )}
        </div>
      ) : (
        /* KONDISI 2: SUDAH PUNYA KAMAR / KONTRAK BERJALAN */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* KARTU STATUS KONTRAK BERJALAN */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: kontrakBerjalan.status === 'AKTIF' ? '#067647' : '#b54708' }}></div>
              <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
                📜 Status Kontrak Berjalan
              </h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                  <span style={{ color: '#4b5563' }}>Unit Kamar</span>
                  <span style={{ color: '#067647', fontWeight: 'bold' }}>Kamar {penghuni.kamar?.nomorKamar} ({penghuni.kamar?.tipe})</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                  <span style={{ color: '#4b5563' }}>Status</span>
                  <span style={{ color: kontrakBerjalan.status === 'AKTIF' ? '#067647' : '#93370d', fontWeight: 'bold' }}>
                    {WARNA_STATUS_KONTRAK[kontrakBerjalan.status]?.label ?? kontrakBerjalan.status}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                  <span style={{ color: '#4b5563' }}>Durasi Kesepakatan</span>
                  <span style={{ color: '#111827', fontWeight: 'bold' }}>{kontrakBerjalan.durasiBulan} Bulan</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                  <span style={{ color: '#4b5563' }}>Mulai Sewa</span>
                  <span style={{ color: '#111827', fontWeight: 'bold' }}>{tanggalMulaiFormatted}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
                  <span style={{ color: '#4b5563' }}>Estimasi Berakhir</span>
                  <span style={{ color: '#93370d', fontWeight: 'bold' }}>{tanggalSelesaiFormatted}</span>
                </div>

                {penghuni.kamar?.hargaTertib && penghuni.kamar.hargaTertib > 0 ? (
                  <div style={{ padding: '10px 12px', backgroundColor: '#ecfdf3', borderRadius: '8px', border: '1px solid #abefc6', color: '#067647', fontSize: '12px' }}>
                    Diskon Sewa <strong>Rp {penghuni.kamar.hargaTertib.toLocaleString('id-ID')}/bln</strong> berlaku mulai <strong>bulan ke-{mulaiDiskon}</strong> (berlanjut saat diperpanjang).
                  </div>
                ) : null}
              </div>
            </div>

            {/* FORM LAYANAN MANDIRI PERUBAHAN / PERPANJANGAN / PINDAH UNIT */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#0f766e' }}></div>
              <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
                ⚡ Perpanjang atau Pindah Kamar
              </h2>

              <form action={prosesKontrakAction} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <input type="hidden" name="mode" value="PERUBAHAN" />

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Jenis Pengajuan</label>
                  <select name="jenisPengajuan" required style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                    <option value="PERPANJANG">🔄 Perpanjang Sewa (Diskon berlanjut)</option>
                    <option value="PINDAH_KAMAR">🏠 Pindah ke Unit Kamar Lain ({kamarTersedia.length} Tersedia)</option>
                  </select>
                </div>

                {kamarTersedia.length > 0 && (
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Pilih Kamar Tujuan (Jika Pindah Unit)</label>
                    <select name="kamarId" style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                      <option value="">-- Pilih Kamar Lain (Kosongkan jika perpanjang) --</option>
                      {kamarTersedia.map((k) => (
                        <option key={k.id} value={k.id}>
                          Kamar {k.nomorKamar} - {k.tipe} (Rp {k.harga.toLocaleString('id-ID')}/bln)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Durasi Tambahan</label>
                    <select name="durasiBulan" required style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                      <option value="1">1 Bulan</option>
                      <option value="3">3 Bulan (Triwulan)</option>
                      <option value="6">6 Bulan (Semester)</option>
                      <option value="12">12 Bulan (1 Tahun)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Tanggal Mulai (Opsional)</label>
                    <input type="date" name="tanggalMulai" style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }} />
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: '11px', color: '#4b5563' }}>
                  Jika tanggal mulai dikosongkan saat perpanjang, sistem otomatis melanjutkan dari akhir kontrak sebelumnya.
                </p>

                <button type="submit" style={{ backgroundColor: '#0f766e', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', alignSelf: 'flex-start' }}>
                  🚀 Kirim Pengajuan & Terbitkan Tagihan
                </button>
              </form>
            </div>
          </div>

          {/* KOLOM KANAN: RIWAYAT DOKUMEN KONTRAK */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px' }}>
            <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
              📚 Riwayat Dokumen Kontrak ({daftarKontrak.length})
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {daftarKontrak.length === 0 ? (
                <p style={{ color: '#4b5563', fontSize: '13px', margin: 0 }}>Belum ada riwayat dokumen kontrak.</p>
              ) : (
                daftarKontrak.map((k) => {
                  const info = WARNA_STATUS_KONTRAK[k.status] ?? {
                    bg: '#f2f4f7',
                    warna: '#374151',
                    border: '#d0d5dd',
                    label: k.status,
                  }
                  const bisaBatal =
                    k.status === 'PENDING' &&
                    !k.invoices.some((inv) => inv.status === 'LUNAS' || inv.status === 'MENUNGGU_VERIFIKASI')

                  return (
                    <div key={k.id} style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', padding: '14px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                          <span style={{ color: '#0f766e', fontSize: '12px', fontWeight: 'bold' }}>Kontrak #{k.id}</span>
                          <span style={{ backgroundColor: info.bg, color: info.warna, fontSize: '10px', padding: '2px 8px', borderRadius: '10px', fontWeight: 'bold', border: `1px solid ${info.border}` }}>
                            {info.label}
                          </span>
                        </div>
                        <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>
                          Kamar {k.kamar.nomorKamar} • {k.durasiBulan} Bulan • Mulai{' '}
                          {formatTanggal(k.tanggalMulai, 'short')}
                        </p>
                      </div>
                      {bisaBatal ? (
                        <FormBatalPengajuan kontrakId={k.id} actionFn={batalkanPengajuanAction} />
                      ) : (
                        <div style={{ backgroundColor: '#f2f4f7', color: '#374151', padding: '6px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', border: '1px solid #d0d5dd' }}>
                          Arsip
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
