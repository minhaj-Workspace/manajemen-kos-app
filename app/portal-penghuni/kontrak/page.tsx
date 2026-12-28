import { prisma } from '@/lib/prisma'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'

// ==========================================
// SERVER ACTION: KELOLA KONTRAK & ONBOARDING TERPADU
// ==========================================
async function prosesKontrakAction(formData: FormData) {
  'use server'
  const cookieStore = await cookies()
  const userIdStr = cookieStore.get('user_id')?.value
  if (!userIdStr) return
  const userId = parseInt(userIdStr, 10)

  const mode = formData.get('mode') as string // 'ONBOARDING' atau 'PERUBAHAN'
  const kamarId = parseInt(formData.get('kamarId') as string, 10)
  const durasiBulan = parseInt(formData.get('durasiBulan') as string, 10)
  const jenisPengajuan = formData.get('jenisPengajuan') as string
  const nik = formData.get('nik') as string
  const catatan = formData.get('catatan') as string

  if (!durasiBulan) return

  try {
    const penghuni = await prisma.penghuni.findUnique({
      where: { userId },
      include: { kontrak: true, kamar: true }
    })

    if (!penghuni) return

    if (mode === 'ONBOARDING') {
      if (!kamarId) return
      const kamarPilihan = await prisma.kamar.findUnique({ where: { id: kamarId } })
      if (!kamarPilihan || kamarPilihan.status !== 'TERSEDIA') return

      const nominalTagihan = kamarPilihan.harga * durasiBulan

      await prisma.$transaction(async (tx) => {
        await tx.penghuni.update({
          where: { id: penghuni.id },
          data: { kamarId: kamarPilihan.id, nik: nik || penghuni.nik, isAkunUtama: true }
        })
        await tx.kamar.update({
          where: { id: kamarPilihan.id },
          data: { status: 'BOOKING' }
        })
        const kontrakBaru = await tx.kontrak.create({
          data: {
            penghuniId: penghuni.id,
            kamarId: kamarPilihan.id,
            durasiBulan,
            tanggalMulai: new Date(),
            status: 'PENDING'
          }
        })
        const jatuhTempo = new Date()
        jatuhTempo.setDate(jatuhTempo.getDate() + 3)

        await tx.invoice.create({
          data: {
            kamarId: kamarPilihan.id,
            penghuniId: penghuni.id,
            kontrakId: kontrakBaru.id,
            jumlah: nominalTagihan,
            jatuhTempo,
            status: 'BELUM_LUNAS',
            metodePembayaran: 'Transfer Bank / QRIS'
          }
        })
      })
    } else {
      // MODE PERUBAHAN / PERPANJANGAN / PINDAH UNIT
      const targetKamarId = jenisPengajuan === 'PINDAH_KAMAR' && kamarId ? kamarId : penghuni.kamarId
      if (!targetKamarId) return

      const hargaDasar = penghuni.kamar?.harga || 1000000
      const nominalTagihan = hargaDasar * durasiBulan
      const catatanLengkap = `[Pengajuan: ${jenisPengajuan}] ${catatan || ''}`

      await prisma.$transaction(async (tx) => {
        if (jenisPengajuan === 'PINDAH_KAMAR' && kamarId && kamarId !== penghuni.kamarId) {
          if (penghuni.kamarId) {
            await tx.kamar.update({ where: { id: penghuni.kamarId }, data: { status: 'TERSEDIA' } })
          }
          await tx.penghuni.update({ where: { id: penghuni.id }, data: { kamarId } })
          await tx.kamar.update({ where: { id: kamarId }, data: { status: 'BOOKING' } })
        }

        const kontrakBaru = await tx.kontrak.create({
          data: {
            penghuniId: penghuni.id,
            kamarId: targetKamarId,
            durasiBulan,
            tanggalMulai: new Date(),
            status: 'PENDING'
          }
        })

        const jatuhTempo = new Date()
        jatuhTempo.setDate(jatuhTempo.getDate() + 3)

        await tx.invoice.create({
          data: {
            kamarId: targetKamarId,
            penghuniId: penghuni.id,
            kontrakId: kontrakBaru.id,
            jumlah: nominalTagihan,
            jatuhTempo,
            status: 'BELUM_LUNAS',
            metodePembayaran: 'Transfer Bank / QRIS'
          }
        })
      })
    }

    revalidatePath('/portal-penghuni/kontrak')
    revalidatePath('/portal-penghuni/keuangan')
  } catch (error) {
    console.error('Gagal memproses aksi kontrak:', error)
  }

  redirect('/portal-penghuni/keuangan')
}

// ==========================================
// KOMPONEN UTAMA (ADAPTIVE UI)
// ==========================================
export default async function KontrakPenghuniPage() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  if (!userId || userRole !== 'TENANT') redirect('/')
  const idUser = parseInt(userId, 10)

  const penghuni = await prisma.penghuni.findUnique({
    where: { userId: idUser },
    include: {
      kamar: true,
      kontrak: { orderBy: { createdAt: 'desc' } }
    }
  })

  if (!penghuni) redirect('/')

  const daftarKontrak = penghuni.kontrak || []
  const kontrakAktif = daftarKontrak[0]
  
  // Penentu status adaptif standar industri
  const belumPunyaKamar = !penghuni.kamarId || !kontrakAktif || kontrakAktif.status === 'SELESAI'

  // Ambil kamar tersedia secara real-time
  const kamarTersedia = await prisma.kamar.findMany({
    where: { status: 'TERSEDIA' }
  })

  // Hitung estimasi tanggal selesai kontrak aktif
  let tanggalSelesaiFormatted = '-'
  if (kontrakAktif) {
    const tglMulai = new Date(kontrakAktif.createdAt)
    tglMulai.setMonth(tglMulai.getMonth() + (kontrakAktif.durasiBulan || 1))
    tanggalSelesaiFormatted = tglMulai.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  }

  return (
    <div style={{ padding: '24px 30px', fontFamily: 'sans-serif', backgroundColor: '#090d16', minHeight: '100vh', color: '#f8fafc', boxSizing: 'border-box' }}>
      
      {/* HEADER UTAMA */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #1e293b', paddingBottom: '20px', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#38bdf8', fontWeight: 'bold' }}>LEGAL & LEASE SELF-SERVICE PORTAL</span>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', color: '#fff', margin: '4px 0 4px 0' }}>Manajemen Kontrak & Pilihan Unit</h1>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: 0 }}>Kelola dokumen hukum hunian, pendaftaran unit mandiri, perpanjangan sewa, dan sinkronisasi finansial.</p>
        </div>
        {penghuni.kamar && (
          <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', padding: '8px 16px', borderRadius: '8px', fontSize: '13px', color: '#4ade80', fontWeight: 'bold' }}>
            Unit Aktif: Kamar {penghuni.kamar.nomorKamar}
          </div>
        )}
      </div>

      {/* KONDISI 1: BELUM PUNYA KAMAR / TENANT BARU (ONBOARDING MANDIRI) */}
      {belumPunyaKamar ? (
        <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '28px', maxWidth: '850px', margin: '0 auto', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '20px', borderBottom: '1px solid #1e293b', paddingBottom: '16px' }}>
            <span style={{ fontSize: '28px' }}>🚀</span>
            <div>
              <h2 style={{ fontSize: '18px', color: '#fff', margin: 0, fontWeight: 'bold' }}>Pendaftaran & Pemilihan Unit Kamar Mandiri</h2>
              <p style={{ color: '#94a3b8', fontSize: '12px', margin: '2px 0 0 0' }}>Pilih unit hunian yang tersedia, lengkapi data identitas, dan sistem akan menerbitkan tagihan awal secara otomatis.</p>
            </div>
          </div>

          {kamarTersedia.length === 0 ? (
            <div style={{ backgroundColor: '#1e293b', padding: '24px', borderRadius: '8px', textAlign: 'center', color: '#f87171', fontSize: '13px' }}>
              Maaf, saat ini belum ada unit kamar yang berstatus <strong>TERSEDIA</strong>. Silakan hubungi operator properti.
            </div>
          ) : (
            <form action={prosesKontrakAction} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <input type="hidden" name="mode" value="ONBOARDING" />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Pilih Unit Kamar Tersedia *</label>
                  <select name="kamarId" required style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                    <option value="">-- Pilih Kamar Tersedia --</option>
                    {kamarTersedia.map(k => (
                      <option key={k.id} value={k.id}>
                        Kamar {k.nomorKamar} - Tipe {k.tipe} (Rp {k.harga.toLocaleString('id-ID')}/bln)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Durasi Kontrak Awal *</label>
                  <select name="durasiBulan" required style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                    <option value="1">1 Bulan</option>
                    <option value="3">3 Bulan (Triwulan)</option>
                    <option value="6">6 Bulan (Semester)</option>
                    <option value="12">12 Bulan (1 Tahun - Rekomendasi)</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Nomor Induk Kependudukan (NIK KTP)</label>
                <input type="text" name="nik" defaultValue={penghuni.nik || ''} placeholder="Masukkan 16 digit NIK..." style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }} />
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Catatan / Permintaan Khusus</label>
                <textarea name="catatan" rows={2} placeholder="Misal: Estimasi tanggal masuk, membawa kendaraan..." style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none', resize: 'vertical' }}></textarea>
              </div>

              <div style={{ backgroundColor: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.3)', padding: '12px 16px', borderRadius: '8px', fontSize: '12px', color: '#38bdf8' }}>
                💡 <strong>Integrasi Otomatis:</strong> Pengiriman formulir ini akan langsung mengunci unit kamar pilihan Anda, membuat dokumen kontrak berstatus *PENDING*, dan menerbitkan tagihan pembayaran awal ke tab Keuangan.
              </div>

              <button type="submit" style={{ backgroundColor: '#0ea5e9', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', alignSelf: 'flex-start' }}>
                🚀 Kirim Pendaftaran & Terbitkan Tagihan Awal
              </button>
            </form>
          )}
        </div>
      ) : (
        /* KONDISI 2: SUDAH PUNYA KAMAR / KONTRAK AKTIF (STABLE CODE + INTERACTIVE EXTENSION/MOVE) */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px' }}>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* KARTU STATUS KONTRAK BERJALAN */}
            <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#4ade80' }}></div>
              <h2 style={{ fontSize: '15px', color: '#fff', margin: '0 0 16px 0', borderBottom: '1px solid #1e293b', paddingBottom: '12px', fontWeight: 'bold' }}>
                📜 Status Kontrak Berjalan
              </h2>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#090d16', borderRadius: '8px', border: '1px solid #1e293b' }}>
                  <span style={{ color: '#64748b' }}>Unit Kamar</span>
                  <span style={{ color: '#4ade80', fontWeight: 'bold' }}>Kamar {penghuni.kamar?.nomorKamar} ({penghuni.kamar?.tipe})</span>
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#090d16', borderRadius: '8px', border: '1px solid #1e293b' }}>
                  <span style={{ color: '#64748b' }}>Durasi Kesepakatan</span>
                  <span style={{ color: '#f8fafc', fontWeight: 'bold' }}>{kontrakAktif?.durasiBulan} Bulan</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#090d16', borderRadius: '8px', border: '1px solid #1e293b' }}>
                  <span style={{ color: '#64748b' }}>Mulai Sewa</span>
                  <span style={{ color: '#f8fafc', fontWeight: 'bold' }}>{kontrakAktif ? new Date(kontrakAktif.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-'}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#090d16', borderRadius: '8px', border: '1px solid #1e293b' }}>
                  <span style={{ color: '#64748b' }}>Estimasi Berakhir</span>
                  <span style={{ color: '#facc15', fontWeight: 'bold' }}>{tanggalSelesaiFormatted}</span>
                </div>
              </div>
            </div>

            {/* FORM LAYANAN MANDIRI PERUBAHAN / PERPANJANGAN / PINDAH UNIT */}
            <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#38bdf8' }}></div>
              <h2 style={{ fontSize: '15px', color: '#fff', margin: '0 0 16px 0', borderBottom: '1px solid #1e293b', paddingBottom: '12px', fontWeight: 'bold' }}>
                ⚡ Layanan Mandiri Perubahan Kontrak
              </h2>

              <form action={prosesKontrakAction} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <input type="hidden" name="mode" value="PERUBAHAN" />

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Jenis Pengajuan</label>
                  <select name="jenisPengajuan" required style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                    <option value="PERPANJANG">🔄 Perpanjang Sewa (Tetap di Kamar Ini)</option>
                    <option value="PINDAH_KAMAR">🏠 Pindah ke Unit Kamar Lain ({kamarTersedia.length} Kamar Tersedia)</option>
                    <option value="UPDATE_DATA">📝 Pembaruan Klausul / Catatan Khusus</option>
                  </select>
                </div>

                {kamarTersedia.length > 0 && (
                  <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Pilih Kamar Tujuan (Jika Pindah Unit)</label>
                    <select name="kamarId" style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                      <option value="">-- Pilih Kamar Lain (Opsional jika perpanjang) --</option>
                      {kamarTersedia.map(k => (
                        <option key={k.id} value={k.id}>Kamar {k.nomorKamar} - Tipe {k.tipe} (Rp {k.harga.toLocaleString('id-ID')})</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Pilihan Durasi Perpanjangan</label>
                  <select name="durasiBulan" required style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}>
                    <option value="1">1 Bulan (Bulanan)</option>
                    <option value="3">3 Bulan (Triwulan)</option>
                    <option value="6">6 Bulan (Semester)</option>
                    <option value="12">12 Bulan (1 Tahun - Rekomendasi)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#94a3b8', fontWeight: 'bold' }}>Catatan / Permintaan Tambahan</label>
                  <textarea name="catatan" rows={3} placeholder="Misal: Meminta diskon pembayaran tahunan..." style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#090d16', border: '1px solid #334155', color: '#fff', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none', resize: 'vertical' }}></textarea>
                </div>

                <button type="submit" style={{ backgroundColor: '#0284c7', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', alignSelf: 'flex-start' }}>
                  🚀 Kirim Pengajuan ke Operator
                </button>
              </form>
            </div>

          </div>

          {/* KOLOM KANAN: RIWAYAT DOKUMEN KONTRAK */}
          <div style={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px', padding: '24px' }}>
            <h2 style={{ fontSize: '15px', color: '#fff', margin: '0 0 16px 0', borderBottom: '1px solid #1e293b', paddingBottom: '12px', fontWeight: 'bold' }}>
              📚 Riwayat Dokumen Kontrak ({daftarKontrak.length})
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {daftarKontrak.length === 0 ? (
                <p style={{ color: '#64748b', fontSize: '13px', margin: 0 }}>Belum ada riwayat dokumen kontrak.</p>
              ) : (
                daftarKontrak.map((k, index) => (
                  <div key={k.id} style={{ backgroundColor: '#090d16', border: '1px solid #1e293b', padding: '14px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <span style={{ color: '#38bdf8', fontSize: '12px', fontWeight: 'bold' }}>Kontrak #{k.id}</span>
                        {index === 0 && (
                          <span style={{ backgroundColor: 'rgba(74, 222, 128, 0.1)', color: '#4ade80', fontSize: '10px', padding: '2px 8px', borderRadius: '10px', fontWeight: 'bold', border: '1px solid rgba(74, 222, 128, 0.3)' }}>Aktif</span>
                        )}
                      </div>
                      <p style={{ margin: 0, color: '#94a3b8', fontSize: '12px' }}>
                        Durasi: {k.durasiBulan} Bulan • Status: {k.status}
                      </p>
                    </div>
                    <div style={{ backgroundColor: '#1e293b', color: '#cbd5e1', padding: '6px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', border: '1px solid #334155' }}>
                      Arsip Sah
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      )}

    </div>
  )
} 