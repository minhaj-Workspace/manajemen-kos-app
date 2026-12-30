'use client' // Kita ubah menjadi Client Component untuk UX yang lebih baik (validasi & loading)

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'

// (ASUMSI: Fungsi Server Action 'ajukanTiketAction' dan fungsi fetch data dipindahkan ke file terpisah, 
// misalnya: app/portal-penghuni/bantuan/actions.ts, agar Client Component tetap bersih)
import { ajukanTiketAction, getTiketPenghuni, getPenghuniData } from './actions'

export default function BantuanPenghuniPage() {
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  
  // State Data
  const [penghuni, setPenghuni] = useState<any>(null)
  const [daftarTiket, setDaftarTiket] = useState<any[]>([])
  const [isLoadingData, setIsLoadingData] = useState(true)

  // Fetch Data Awal
  useEffect(() => {
    const fetchData = async () => {
      try {
        const dataPenghuni = await getPenghuniData()
        if (!dataPenghuni) {
            router.push('/')
            return
        }
        setPenghuni(dataPenghuni)

        if (dataPenghuni.kamarId) {
          const tiket = await getTiketPenghuni(dataPenghuni.kamarId)
          setDaftarTiket(tiket)
        }
      } catch (error) {
        console.error("Gagal memuat data:", error)
      } finally {
        setIsLoadingData(false)
      }
    }
    fetchData()
  }, [router])


  // Validasi Client & Submit
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    setErrorMsg('')
    setSuccessMsg('')

    const form = e.currentTarget
    const fileInput = form.elements.namedItem('fotoFile') as HTMLInputElement
    const file = fileInput?.files?.[0]

    // 1. Validasi Ukuran File di Client (Mencegah Error 413 Payload Too Large)
    if (file) {
      const MAX_SIZE = 2 * 1024 * 1024 // 2 MB
      if (file.size > MAX_SIZE) {
        setErrorMsg('Gagal: Ukuran foto maksimal 2 MB. Silakan kompres atau pilih foto lain.')
        setIsSubmitting(false)
        return
      }
    }

    try {
      const formData = new FormData(form)
      // Panggil Server Action
      const result = await ajukanTiketAction(formData)
      
      if (result?.error) {
          setErrorMsg(result.error)
      } else {
          setSuccessMsg('Laporan kendala berhasil dikirim! Operator akan segera meninjaunya.')
          form.reset() // Kosongkan form
          
          // Refresh daftar tiket
          if (penghuni?.kamarId) {
             const updatedTiket = await getTiketPenghuni(penghuni.kamarId)
             setDaftarTiket(updatedTiket)
          }
      }
    } catch (error) {
      setErrorMsg('Terjadi kesalahan sistem saat mengirim laporan.')
      console.error(error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status.toUpperCase()) {
      case 'SELESAI':
      case 'RESOLVED':
        return { bg: 'rgba(74, 222, 128, 0.1)', color: '#067647', border: 'rgba(74, 222, 128, 0.3)', label: '✅ Selesai Dikerjakan' }
      case 'IN_PROGRESS':
      case 'PROSES':
        return { bg: 'rgba(56, 189, 248, 0.1)', color: '#0f766e', border: 'rgba(56, 189, 248, 0.3)', label: '🛠️ Sedang Ditangani Teknisi' }
      case 'DISEPAKATI':
      case 'TRIAGED':
        return { bg: 'rgba(96, 165, 250, 0.1)', color: '#0f766e', border: 'rgba(96, 165, 250, 0.3)', label: '🔍 Ditinjau Operator' }
      default:
        return { bg: 'rgba(250, 204, 21, 0.1)', color: '#93370d', border: 'rgba(250, 204, 21, 0.3)', label: '⏳ Menunggu Antrean (Pending)' }
    }
  }

  if (isLoadingData) {
      return <div style={{ padding: '40px', color: '#111827', textAlign: 'center' }}>Memuat data...</div>
  }

  return (
    <div style={{ padding: '24px 30px', fontFamily: 'inherit', backgroundColor: '#f9fafb', minHeight: '100vh', color: '#111827', boxSizing: 'border-box' }}>
      
      {/* HEADER UTAMA */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#93370d', fontWeight: 'bold' }}>HELP & MAINTENANCE PORTAL</span>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', color: '#111827', margin: '4px 0 4px 0' }}>Lapor Perbaikan & Layanan Kamar</h1>
          <p style={{ color: '#4b5563', fontSize: '13px', margin: 0 }}>Ajukan tiket kendala fasilitas dan pantau estimasi penanganan oleh operator/teknisi secara live.</p>
        </div>
        {penghuni?.kamar && (
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', padding: '8px 16px', borderRadius: '8px', fontSize: '13px', color: '#0f766e', fontWeight: 'bold' }}>
            Unit Aktif: Kamar {penghuni.kamar.nomorKamar}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px' }}>
        
        {/* KOLOM KIRI: FORM PENGAJUAN */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#b54708' }}></div>
          <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
            📝 Form Pelaporan Kendala
          </h2>

          {/* Notifikasi Error/Success */}
          {errorMsg && (
            <div style={{ backgroundColor: 'rgba(248, 113, 113, 0.1)', color: '#b42318', border: '1px solid rgba(248, 113, 113, 0.3)', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px' }}>
              ❌ {errorMsg}
            </div>
          )}
          {successMsg && (
            <div style={{ backgroundColor: 'rgba(74, 222, 128, 0.1)', color: '#067647', border: '1px solid rgba(74, 222, 128, 0.3)', padding: '12px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px' }}>
              ✅ {successMsg}
            </div>
          )}
          
          {penghuni?.kamarId ? (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <input type="hidden" name="kamarId" value={penghuni.kamarId} />

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Kategori Kerusakan / Fasilitas</label>
                <select 
                  name="kategori" 
                  required 
                  disabled={isSubmitting}
                  style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }}
                >
                  <option value="AC / Pendingin">❄️ AC / Pendingin Ruangan</option>
                  <option value="Plumbing / Pipa Air">🚿 Plumbing / Air & Wastafel</option>
                  <option value="Kelistrikan & Lampu">💡 Kelistrikan / Saklar / Lampu</option>
                  <option value="Mebel & Kunci Kamar">🔑 Kunci / Pintu / Lemari / Kasur</option>
                  <option value="Lainnya">⚠️ Kebersihan & Kendala Lainnya</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#4b5563', fontWeight: 'bold' }}>Detail Kendala Fasilitas</label>
                <textarea 
                  name="deskripsi" 
                  required 
                  rows={4} 
                  disabled={isSubmitting}
                  placeholder="Jelaskan kendala secara spesifik, misalnya: AC bocor meneteskan air ke lantai sejak semalam..." 
                  style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '12px', borderRadius: '8px', fontSize: '13px', outline: 'none', resize: 'vertical' }}
                ></textarea>
              </div>

              {/* UNGGAH FOTO */}
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', color: '#0f766e', fontWeight: 'bold' }}>Unggah Foto Kerusakan (Opsional)</label>
                <input 
                  type="file" 
                  name="fotoFile" 
                  accept="image/jpeg, image/png, image/jpg"
                  disabled={isSubmitting}
                  style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#374151', padding: '10px 12px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '11px', color: '#4b5563', marginTop: '4px', display: 'block' }}>* Format gambar (JPG/PNG), Maksimal ukuran 2 MB.</span>
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting}
                style={{ 
                    backgroundColor: isSubmitting ? '#98a2b3' : '#b54708', 
                    color: '#ffffff', 
                    border: 'none', 
                    padding: '12px 18px', 
                    borderRadius: '8px', 
                    fontWeight: 'bold', 
                    cursor: isSubmitting ? 'not-allowed' : 'pointer', 
                    fontSize: '13px', 
                    alignSelf: 'flex-start', 
                    transition: '0.2s',
                    opacity: isSubmitting ? 0.7 : 1
                }}>
                {isSubmitting ? '⏳ Mengirim Laporan...' : '🚨 Kirim Laporan ke Operator'}
              </button>
            </form>
          ) : (
            <div style={{ backgroundColor: '#f2f4f7', padding: '16px', borderRadius: '8px', color: '#b42318', fontSize: '13px' }}>
              ⚠️ Anda belum terikat pada kamar aktif untuk mengajukan pemeliharaan. Silakan hubungi pengelola kos.
            </div>
          )}
        </div>

        {/* KOLOM KANAN: RIWAYAT TIKET */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px' }}>
          <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
            📋 Status Pengerjaan Teknisi ({daftarTiket.length})
          </h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {daftarTiket.length === 0 ? (
              <p style={{ color: '#4b5563', fontSize: '13px', margin: 0, padding: '12px 0' }}>Belum ada tiket pemeliharaan yang diajukan.</p>
            ) : (
              daftarTiket.map(t => {
                const badge = getStatusBadge(t.status)

                return (
                  <div key={t.id} style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', padding: '16px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <span style={{ color: '#93370d', fontSize: '12px', fontWeight: 'bold' }}>Tiket #{t.id}</span>
                      <span style={{ color: badge.color, fontSize: '11px', backgroundColor: badge.bg, border: `1px solid ${badge.border}`, padding: '4px 10px', borderRadius: '12px', fontWeight: 'bold' }}>
                        {badge.label}
                      </span>
                    </div>

                    <p style={{ margin: 0, color: '#111827', fontSize: '13px', lineHeight: '1.5' }}>{t.deskripsi}</p>

                    {t.fotoUrl && (
                      <div>
                        <a href={t.fotoUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '12px', color: '#0f766e', textDecoration: 'none', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          📷 Lihat Foto Bukti Kerusakan
                        </a>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#ffffff', padding: '10px 12px', borderRadius: '6px', fontSize: '12px', border: '1px solid #e5e7eb', flexWrap: 'wrap', gap: '8px' }}>
                      <span style={{ color: '#4b5563' }}>
                        Diajukan: {t.createdAt ? new Date(t.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '-'}
                      </span>
                      {t.estimasiBiaya ? (
                        <span style={{ color: '#0f766e', fontWeight: 'bold' }}>
                          Biaya: Rp {t.estimasiBiaya.toLocaleString('id-ID')} ({t.tanggungJawab === 'Pengelola' ? 'Ditanggung Pengelola' : 'Ditagihkan ke Tenant'})
                        </span>
                      ) : (
                        <span style={{ color: '#4b5563', fontStyle: 'italic' }}>Biaya: Menunggu Tinjauan</span>
                      )}
                    </div>

                  </div>
                )
              })
            )}
          </div>
        </div>

      </div>
    </div>
  )
}