import { prisma } from '@/lib/prisma'
import { simpanBerkas } from '@/lib/berkas'
import { penghuniSaya, wajibPenghuni } from '@/lib/akses'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { writeFile } from 'fs/promises'
import path from 'path'
import { revalidatePath } from 'next/cache'

// Server Action untuk memproses unggah file KTP dari halaman Profil (Tersimpan di tabel Penghuni)
async function uploadKtpAction(formData: FormData) {
  'use server'
  const file = formData.get('fileKtp') as File
  const penghuniId = (await penghuniSaya()).id

  if (!file || file.size === 0) return

  try {
    const alamatKtp = await simpanBerkas(file, 'ktp')

    await prisma.penghuni.update({
      where: { id: penghuniId },
      data: { fotoKtp: alamatKtp }
    })

    revalidatePath('/portal-penghuni/profil')
  } catch (error) {
    console.error('Gagal mengunggah KTP:', error)
  }
}

// Server Action untuk memproses unggah Foto Profil (Tersimpan di tabel User sesuai skema database Anda)
async function uploadFotoProfilAction(formData: FormData) {
  'use server'
  const file = formData.get('fileFotoProfil') as File
  const userId = (await wajibPenghuni()).id

  if (!file || file.size === 0) return

  try {
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const originalName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_')
    const fileName = `profil-user-${userId}-${Date.now()}-${originalName}`
    const filePath = path.join(process.cwd(), 'public', 'uploads', fileName)

    await writeFile(filePath, buffer)

    await prisma.user.update({
      where: { id: userId },
      data: { fotoProfil: `/uploads/${fileName}` }
    })

    revalidatePath('/portal-penghuni/profil')
    revalidatePath('/portal-penghuni')
  } catch (error) {
    console.error('Gagal mengunggah foto profil:', error)
  }
}

// Server Action untuk memperbarui nomor kontak mandiri (Nama Tetap Terkunci / Read-Only)
async function updateKontakAction(formData: FormData) {
  'use server'
  const penghuniId = (await penghuniSaya()).id
  const nomorHp = formData.get('nomorHp') as string

  if (!nomorHp) return

  try {
    await prisma.penghuni.update({
      where: { id: penghuniId },
      data: {
        nomorHp: nomorHp.trim()
      }
    })

    revalidatePath('/portal-penghuni/profil')
    revalidatePath('/portal-penghuni')
  } catch (error) {
    console.error('Gagal memperbarui kontak:', error)
  }
}

export default async function ProfilPenghuniPage() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  if (!userId || userRole !== 'TENANT') {
    redirect('/')
  }

  const idUser = parseInt(userId, 10)
  if (isNaN(idUser)) {
    redirect('/')
  }

  // Mengambil data User beserta relasi Penghuni, Kamar, dan Kontrak
  const userData = await prisma.user.findUnique({
    where: { id: idUser },
    include: {
      penghuni: {
        include: {
          kamar: true,
          kontrak: {
            orderBy: { createdAt: 'desc' },
            take: 1
          }
        }
      }
    }
  })

  if (!userData || !userData.penghuni) redirect('/')
  const penghuni = userData.penghuni

  const wifi = await prisma.setting.findMany({ where: { key: { in: ['wifi_ssid', 'wifi_password'] } } })
  const wifiSsid = wifi.find(s => s.key === 'wifi_ssid')?.value || 'Belum diatur'
  const wifiPassword = wifi.find(s => s.key === 'wifi_password')?.value || 'Belum diatur'

  return (
    <div style={{ backgroundColor: '#f9fafb', color: '#111827', minHeight: '100vh', padding: '30px', fontFamily: 'inherit', boxSizing: 'border-box' }}>
      <div style={{ maxWidth: '900px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* HEADER */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#0f766e', fontWeight: 'bold' }}>TENANT SELF-SERVICE PORTAL</span>
            <h1 style={{ fontSize: '26px', fontWeight: 'bold', color: '#111827', margin: '4px 0 6px 0' }}>⚙️ Profil & Tata Tertib Hunian</h1>
            <p style={{ color: '#4b5563', fontSize: '14px', margin: 0 }}>Kelola foto profil akun, nomor kontak, dokumen KTP, dan pelajari aturan hunian.</p>
          </div>
          <div>
            <Link href="/portal-penghuni" style={{ backgroundColor: '#f2f4f7', color: '#0f766e', border: '1px solid #d0d5dd', padding: '10px 16px', borderRadius: '8px', fontSize: '13px', textDecoration: 'none', fontWeight: 'bold' }}>
              ← Kembali ke Dasbor
            </Link>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px' }}>
          
          {/* KOLOM KIRI: FOTO PROFIL, KONTAK, & KTP */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* UPLOAD FOTO PROFIL CARD */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '24px', display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{ width: '70px', height: '70px', borderRadius: '50%', backgroundColor: '#0f766e', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '24px', overflow: 'hidden', flexShrink: 0, border: '2px solid #d0d5dd' }}>
                {userData.fotoProfil ? (
                  <img src={userData.fotoProfil} alt="Foto Profil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  penghuni.nama ? penghuni.nama.charAt(0).toUpperCase() : 'T'
                )}
              </div>

              <div style={{ flex: 1 }}>
                <h3 style={{ fontSize: '15px', color: '#111827', margin: '0 0 4px 0' }}>Foto Profil Akun</h3>
                <p style={{ fontSize: '12px', color: '#4b5563', margin: '0 0 12px 0' }}>Unggah foto diri terbaik Anda untuk identitas akun portal.</p>
                
                <form action={uploadFotoProfilAction} encType="multipart/form-data" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input type="hidden" name="userId" value={userData.id} />
                  <input type="file" name="fileFotoProfil" accept="image/*" required style={{ fontSize: '11px', color: '#374151' }} />
                  <button type="submit" style={{ backgroundColor: '#f2f4f7', color: '#0f766e', border: '1px solid #d0d5dd', padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', width: 'fit-content' }}>
                    📷 Perbarui Foto Profil
                  </button>
                </form>
              </div>
            </div>

            {/* FORM KONTAK (NAMA LENGKAP TERKUNCI / READ-ONLY) */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '24px' }}>
              <h2 style={{ fontSize: '16px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px' }}>📋 Informasi Administratif</h2>
              
              <form action={updateKontakAction} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <input type="hidden" name="penghuniId" value={penghuni.id} />

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#4b5563', fontWeight: 'bold', marginBottom: '6px' }}>Nama Lengkap Resmi (Terkunci Sesuai Kontrak)</label>
                  <input 
                    type="text" 
                    value={penghuni.nama} 
                    disabled 
                    style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f6f7f9', border: '1px solid #e5e7eb', color: '#4b5563', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', cursor: 'not-allowed' }} 
                  />
                  <span style={{ fontSize: '11px', color: '#4b5563', marginTop: '4px', display: 'block' }}>Perubahan nama lengkap wajib melalui persetujuan operator.</span>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#4b5563', fontWeight: 'bold', marginBottom: '6px' }}>No. WhatsApp / Telepon Aktif</label>
                  <input 
                    type="text" 
                    name="nomorHp" 
                    defaultValue={penghuni.nomorHp} 
                    required 
                    style={{ width: '100%', boxSizing: 'border-box', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', outline: 'none' }} 
                  />
                </div>

                <div style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', padding: '10px 14px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#4b5563', fontSize: '12px' }}>Kamar Terdaftar</span>
                  <span style={{ color: '#067647', fontSize: '12px', fontWeight: 'bold' }}>Kamar {penghuni.kamar?.nomorKamar || '-'}</span>
                </div>

                <button type="submit" style={{ backgroundColor: '#0f766e', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px', marginTop: '4px' }}>
                  💾 Simpan Kontak WhatsApp
                </button>
              </form>
            </div>

            {/* UPLOAD KTP CARD */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: penghuni.fotoKtp ? '#067647' : '#b54708' }}></div>
              <h2 style={{ fontSize: '16px', color: '#111827', margin: '0 0 16px 0' }}>📁 Dokumen Identitas (KTP)</h2>
              
              {penghuni.fotoKtp ? (
                <div style={{ backgroundColor: '#f9fafb', border: '1px solid #abefc6', padding: '16px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <p style={{ margin: '0 0 4px 0', color: '#067647', fontSize: '14px', fontWeight: 'bold' }}>✅ Terverifikasi</p>
                    <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>KTP sudah diunggah ke sistem.</p>
                  </div>
                  <a href={penghuni.fotoKtp} target="_blank" rel="noopener noreferrer" style={{ backgroundColor: '#067647', color: '#ffffff', padding: '8px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', textDecoration: 'none' }}>
                    Lihat KTP
                  </a>
                </div>
              ) : (
                <form action={uploadKtpAction} encType="multipart/form-data" style={{ backgroundColor: '#f9fafb', border: '1px dashed #d0d5dd', padding: '16px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <p style={{ margin: 0, color: '#374151', fontSize: '13px' }}>Anda belum mengunggah foto KTP. Hal ini wajib untuk administrasi hunian.</p>
                  <input type="hidden" name="penghuniId" value={penghuni.id} />
                  <input type="file" name="fileKtp" accept="image/*,.pdf" required style={{ backgroundColor: '#f2f4f7', color: '#111827', padding: '8px', borderRadius: '6px', fontSize: '12px', border: '1px solid #d0d5dd', cursor: 'pointer' }} />
                  <button type="submit" style={{ backgroundColor: '#067647', color: '#ffffff', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}>
                    ⬆️ Unggah KTP Sekarang
                  </button>
                </form>
              )}
            </div>

          </div>

          {/* KOLOM KANAN: WIFI & TATA TERTIB */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            
            {/* FASILITAS WIFI CARD */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#0f766e' }}></div>
              <h2 style={{ fontSize: '16px', color: '#111827', margin: '0 0 12px 0' }}>📶 Akses Fasilitas (WiFi)</h2>
              <p style={{ color: '#4b5563', fontSize: '13px', margin: '0 0 16px 0', lineHeight: '1.5' }}>
                Password WiFi diperbarui setiap awal bulan demi keamanan bersama. Akses ini khusus untuk penghuni aktif.
              </p>
              <div style={{ backgroundColor: '#f9fafb', border: '1px solid #99d5cc', padding: '16px', borderRadius: '8px' }}>
                <p style={{ margin: '0 0 4px 0', color: '#0f766e', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>SSID Jaringan</p>
                <p style={{ margin: '0 0 12px 0', color: '#111827', fontSize: '16px', fontWeight: 'bold' }}>{wifiSsid}</p>
                <p style={{ margin: '0 0 4px 0', color: '#0f766e', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Kata Sandi Saat Ini</p>
                <p style={{ margin: 0, color: '#067647', fontSize: '16px', fontFamily: 'monospace', fontWeight: 'bold' }}>{wifiPassword}</p>
              </div>
            </div>

            {/* TATA TERTIB CARD */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '24px' }}>
              <h2 style={{ fontSize: '16px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px' }}>📜 Peraturan Kos (House Rules)</h2>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '20px' }}>🌙</span>
                  <div>
                    <h4 style={{ margin: '0 0 4px 0', color: '#111827', fontSize: '14px' }}>Jam Malam Tamu</h4>
                    <p style={{ margin: 0, color: '#4b5563', fontSize: '13px', lineHeight: '1.5' }}>Tamu lawan jenis dilarang berada di dalam kamar melebihi pukul 22.00 WITA.</p>
                  </div>
                </div>
                
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '20px' }}>🧹</span>
                  <div>
                    <h4 style={{ margin: '0 0 4px 0', color: '#111827', fontSize: '14px' }}>Kebersihan Lingkungan</h4>
                    <p style={{ margin: 0, color: '#4b5563', fontSize: '13px', lineHeight: '1.5' }}>Wajib menjaga kebersihan area dapur umum dan lorong depan kamar masing-masing.</p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '20px' }}>⚡</span>
                  <div>
                    <h4 style={{ margin: '0 0 4px 0', color: '#111827', fontSize: '14px' }}>Penghematan Energi</h4>
                    <p style={{ margin: 0, color: '#4b5563', fontSize: '13px', lineHeight: '1.5' }}>Harap mematikan AC dan lampu saat meninggalkan kamar dalam waktu lama.</p>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  )
}