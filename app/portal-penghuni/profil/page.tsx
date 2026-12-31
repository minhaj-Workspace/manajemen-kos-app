import { prisma } from '@/lib/prisma'
import { simpanBerkas } from '@/lib/berkas'
import { penghuniSaya, wajibPenghuni } from '@/lib/akses'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import BelumPunyaKamar from '@/components/BelumPunyaKamar'
import { revalidatePath } from 'next/cache'
import bcrypt from 'bcryptjs'
import FormKtp from './FormKtp'

// ==========================================
// SERVER ACTIONS (Enhanced with Error Handling & Validation)
// ==========================================

// 1. Action untuk Mengajukan/Mengunggah KTP (Base64 & Approval System)
async function ajukanPembaruanKtpAction(formData: FormData) {
  'use server'
  const file = formData.get('fileKtp') as File
  const penghuniId = (await penghuniSaya()).id
  
  if (!file || file.size === 0) return

  // Proteksi server-side: Batas maksimal ukuran file 2 MB
  const MAX_SIZE = 2 * 1024 * 1024
  if (file.size > MAX_SIZE) {
    console.error('Gagal: Ukuran file KTP terlalu besar (Maksimal 2 MB)')
    return
  }

  try {
    const fileDataUrl = await simpanBerkas(file, 'ktp')

    const penghuni = await prisma.penghuni.findUnique({ where: { id: penghuniId } })

    if (!penghuni?.fotoKtp) {
      await prisma.penghuni.update({
        where: { id: penghuniId },
        data: { fotoKtp: fileDataUrl }
      })
    } else {
      // Masuk ke sistem approval jika KTP sudah ada sebelumnya
      await prisma.persetujuanBerkas.create({
        data: {
          penghuniId: penghuniId,
          fotoKtpBaru: fileDataUrl,
          status: 'PENDING'
        }
      })
    }
  } catch (error) {
    console.error('Gagal memproses file KTP:', error)
  }
  
  revalidatePath('/portal-penghuni/profil')
}

// 2. Action untuk Memperbarui Nama Tampilan Akun & No HP
async function updateProfilTenantAction(formData: FormData) {
  'use server'
  const { id: penghuniId, userId: pemilikId } = await penghuniSaya()
  const userId = pemilikId!
  const namaAkun = formData.get('namaAkun') as string
  const nomorHp = formData.get('nomorHp') as string


  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        namaLengkap: namaAkun ? namaAkun.trim() : null
      }
    })

    await prisma.penghuni.update({
      where: { id: penghuniId },
      data: {
        nomorHp: nomorHp ? nomorHp.trim() : ''
      }
    })
  } catch (error) {
    console.error('Gagal memperbarui profil:', error)
  }

  revalidatePath('/portal-penghuni/profil')
}

// 3. Action untuk Ubah Password Mandiri oleh Tenant (Dilindungi Try-Catch)
async function updatePasswordAction(formData: FormData) {
  'use server'
  const userId = (await wajibPenghuni()).id
  const passwordBaru = formData.get('passwordBaru') as string

  if (!passwordBaru || passwordBaru.length < 6) return

  try {
    const hashedPassword = await bcrypt.hash(passwordBaru, 10)

    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword }
    })
  } catch (error) {
    console.error('Gagal memperbarui kata sandi:', error)
  }

  revalidatePath('/portal-penghuni/profil')
}

// ==========================================
// HALAMAN PENGATURAN / PROFIL TENANT (ENTERPRISE EDITION)
// ==========================================
export default async function ProfilPenghuniPage() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  if (!userId || userRole !== 'TENANT') redirect('/')

  const parsedUserId = parseInt(userId, 10)

  const penghuni = await prisma.penghuni.findUnique({
    where: { userId: parsedUserId },
    include: { kamar: true, user: true }
  })
  if (!penghuni) return <BelumPunyaKamar judul="Profil Saya" />

  const pengajuanAktif = await prisma.persetujuanBerkas.findFirst({
    where: { penghuniId: penghuni.id, status: 'PENDING' },
    orderBy: { createdAt: 'desc' }
  })

  // Wi-Fi hanya untuk sewa yang sudah disetujui, bukan yang baru memesan
  const sewaAktif = penghuni.kamarId
    ? await prisma.kontrak.findFirst({ where: { penghuniId: penghuni.id, status: 'AKTIF' } })
    : null

  const settingsList = await prisma.setting.findMany({
    where: {
      key: { in: ['wifi_ssid', 'wifi_password'] }
    }
  })
  const wifiSsid = settingsList.find(s => s.key === 'wifi_ssid')?.value || 'Belum diatur'
  const wifiPassword = settingsList.find(s => s.key === 'wifi_password')?.value || 'Belum diatur'

  return (
    <div style={{ padding: '24px 30px', fontFamily: 'inherit', backgroundColor: '#f9fafb', minHeight: '100vh', color: '#111827', boxSizing: 'border-box' }}>
      
      {/* HEADER UTAMA */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#0f766e', fontWeight: 'bold' }}>TENANT SELF-SERVICE PORTAL</span>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', color: '#111827', margin: '4px 0 4px 0' }}>⚙️ Pengaturan Akun & Profil Mandiri</h1>
          <p style={{ color: '#4b5563', fontSize: '13px', margin: 0 }}>Kelola data personal, keamanan kredensial akun, serta akses fasilitas hunian Anda dalam satu tempat terpadu.</p>
        </div>
      </div>

      {/* GRID KONTEN UTAMA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px', alignItems: 'start' }}>
        
        {/* KOLOM KIRI */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* KOTAK 1: EDIT DATA AKUN & KONTAK */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#0f766e' }}></div>
            <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
              📋 Informasi Personal & Akun
            </h2>

            <form action={updateProfilTenantAction} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <input type="hidden" name="penghuniId" value={penghuni.id} />
              <input type="hidden" name="userId" value={parsedUserId} />

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#4b5563', marginBottom: '6px', fontWeight: 'bold' }}>Nama Lengkap Resmi (Sesuai Kontrak/KTP)</label>
                <input 
                  type="text" 
                  value={penghuni.nama} 
                  disabled 
                  style={{ width: '100%', backgroundColor: '#f2f4f7', border: '1px solid #d0d5dd', color: '#4b5563', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', boxSizing: 'border-box', outline: 'none', cursor: 'not-allowed' }} 
                />
                <span style={{ fontSize: '11px', color: '#4b5563', marginTop: '4px', display: 'block' }}>*Data hukum resmi tidak dapat diubah sendiri.</span>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#4b5563', marginBottom: '6px', fontWeight: 'bold' }}>Nama Panggilan / Nama Tampilan Akun</label>
                <input 
                  type="text" 
                  name="namaAkun" 
                  defaultValue={penghuni.user?.namaLengkap || ''} 
                  placeholder="Contoh: Rahmat S." 
                  style={{ width: '100%', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }} 
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#4b5563', marginBottom: '6px', fontWeight: 'bold' }}>Nomor WhatsApp Aktif</label>
                <input 
                  type="text" 
                  name="nomorHp" 
                  defaultValue={penghuni.nomorHp || ''} 
                  placeholder="Contoh: 081234567890" 
                  style={{ width: '100%', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', backgroundColor: '#f9fafb', borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '13px' }}>
                <span style={{ color: '#4b5563' }}>Kamar Terdaftar</span>
                <span style={{ color: '#067647', fontWeight: 'bold' }}>{penghuni.kamar ? `Kamar ${penghuni.kamar.nomorKamar} (${penghuni.kamar.tipe})` : 'Belum Terikat'}</span>
              </div>

              <button 
                type="submit" 
                style={{ backgroundColor: '#0f766e', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px', alignSelf: 'flex-start', marginTop: '4px' }}
              >
                Simpan Perubahan Profil
              </button>
            </form>
          </div>

          {/* KOTAK 2: KEAMANAN AKUN (UBAH PASSWORD) */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#b54708' }}></div>
            <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
              🔒 Keamanan & Sandi Akses
            </h2>
            
            <form action={updatePasswordAction} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <input type="hidden" name="userId" value={parsedUserId} />
              
              <p style={{ margin: 0, fontSize: '12px', color: '#4b5563', lineHeight: '1.4' }}>
                Gunakan sandi yang kuat (minimal 6 karakter) untuk mengamankan akses login portal penghuni Anda.
              </p>

              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#4b5563', marginBottom: '6px', fontWeight: 'bold' }}>Kata Sandi Baru</label>
                <input 
                  type="password" 
                  name="passwordBaru" 
                  required 
                  minLength={6}
                  placeholder="••••••••" 
                  style={{ width: '100%', backgroundColor: '#f9fafb', border: '1px solid #d0d5dd', color: '#111827', padding: '10px 12px', borderRadius: '8px', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }} 
                />
              </div>

              <button 
                type="submit" 
                style={{ backgroundColor: '#b54708', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px', alignSelf: 'flex-start' }}
              >
                Perbarui Kata Sandi
              </button>
            </form>
          </div>

        </div>

        {/* KOLOM KANAN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* KOTAK 3: AKSES FASILITAS (WIFI) */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: '#067647' }}></div>
            <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', fontWeight: 'bold' }}>📶 Akses Jaringan Wi-Fi Khusus Penghuni</h2>
            {sewaAktif ? (
              <div style={{ backgroundColor: '#f9fafb', border: '1px solid #abefc6', padding: '16px', borderRadius: '8px' }}>
                <p style={{ margin: '0 0 2px 0', color: '#067647', fontSize: '11px', textTransform: 'uppercase', fontWeight: 'bold' }}>SSID Jaringan</p>
                <p style={{ margin: '0 0 12px 0', color: '#111827', fontSize: '15px', fontWeight: 'bold' }}>{wifiSsid}</p>
                <p style={{ margin: '0 0 2px 0', color: '#067647', fontSize: '11px', textTransform: 'uppercase', fontWeight: 'bold' }}>Kata Sandi Wi-Fi</p>
                <p style={{ margin: 0, color: '#067647', fontSize: '15px', fontFamily: 'monospace', fontWeight: 'bold' }}>{wifiPassword}</p>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '13px', color: '#4b5563' }}>Muncul setelah pembayaran pertama Anda disetujui pengelola.</p>
            )}
          </div>

          {/* KOTAK 4: DOKUMEN IDENTITAS (KTP) */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', backgroundColor: penghuni.fotoKtp ? '#067647' : '#b54708' }}></div>
            <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', fontWeight: 'bold' }}>📁 Berkas Identitas KTP</h2>
            
            {penghuni.fotoKtp ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ backgroundColor: '#f9fafb', border: '1px solid rgba(74, 222, 128, 0.3)', padding: '14px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <p style={{ margin: '0 0 2px 0', color: '#067647', fontSize: '13px', fontWeight: 'bold' }}>✅ Berkas Terverifikasi</p>
                    <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>Scan KTP Anda sudah tersimpan di arsip.</p>
                  </div>
                  <a href={penghuni.fotoKtp} target="_blank" rel="noopener noreferrer" style={{ backgroundColor: '#067647', color: '#ffffff', padding: '8px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold', textDecoration: 'none' }}>Lihat KTP</a>
                </div>

                {pengajuanAktif ? (
                  <div style={{ backgroundColor: 'rgba(234, 179, 8, 0.1)', border: '1px solid rgba(234, 179, 8, 0.3)', padding: '12px', borderRadius: '8px' }}>
                    <p style={{ margin: 0, color: '#93370d', fontSize: '12px', fontWeight: 'bold' }}>⏳ Pengajuan Perubahan KTP Sedang Ditinjau</p>
                    <p style={{ margin: '4px 0 0 0', color: '#4b5563', fontSize: '11px' }}>Berkas baru Anda sedang menunggu persetujuan dari pengelola/owner kos.</p>
                  </div>
                ) : (
                  <FormKtp action={ajukanPembaruanKtpAction} style={{ backgroundColor: '#f9fafb', border: '1px dashed #d0d5dd', padding: '14px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input type="hidden" name="penghuniId" value={penghuni.id} />
                    <p style={{ margin: 0, fontSize: '11px', color: '#374151' }}>Ingin memperbarui data KTP? Ajukan file baru ke pengelola:</p>
                    <span style={{ fontSize: '10px', color: '#4b5563' }}>* Format gambar (JPG/PNG), Maksimal ukuran 2 MB.</span>
                    <input type="file" name="fileKtp" accept="image/jpeg,image/png" required style={{ backgroundColor: '#f2f4f7', color: '#111827', padding: '6px', borderRadius: '6px', fontSize: '11px', border: '1px solid #d0d5dd', cursor: 'pointer' }} />
                    <button type="submit" style={{ backgroundColor: '#0f766e', color: '#ffffff', border: 'none', padding: '6px 12px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '11px', alignSelf: 'flex-start' }}>Ajukan Pembaruan KTP</button>
                  </FormKtp>
                )}
              </div>
            ) : (
              <FormKtp action={ajukanPembaruanKtpAction} style={{ backgroundColor: '#f9fafb', border: '1px dashed #d0d5dd', padding: '16px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <input type="hidden" name="penghuniId" value={penghuni.id} />
                <p style={{ margin: 0, fontSize: '12px', color: '#374151' }}>Unggah foto/scan KTP Anda untuk keperluan validasi hukum sewa:</p>
                <span style={{ fontSize: '10px', color: '#4b5563' }}>* Format gambar (JPG/PNG), Maksimal ukuran 2 MB.</span>
                <input type="file" name="fileKtp" accept="image/jpeg,image/png" required style={{ backgroundColor: '#f2f4f7', color: '#111827', padding: '8px', borderRadius: '6px', fontSize: '12px', border: '1px solid #d0d5dd', cursor: 'pointer' }} />
                <button type="submit" style={{ backgroundColor: '#067647', color: '#ffffff', border: 'none', padding: '8px 14px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px', alignSelf: 'flex-start' }}>Unggah KTP Sekarang</button>
              </FormKtp>
            )}
          </div>

          {/* KOTAK 5: PERATURAN KOS */}
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '24px' }}>
            <h2 style={{ fontSize: '15px', color: '#111827', margin: '0 0 16px 0', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', fontWeight: 'bold' }}>
              📜 Tata Tertib & Peraturan Kos
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
              <div>
                <h4 style={{ margin: '0 0 4px 0', color: '#111827', fontWeight: 'bold' }}>🌙 Kebijakan Jam Malam Tamu</h4>
                <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>Tamu non-penghuni/lawan jenis di area kamar maksimal pukul 22.00 WITA demi kenyamanan bersama.</p>
              </div>
              <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '12px' }}>
                <h4 style={{ margin: '0 0 4px 0', color: '#111827', fontWeight: 'bold' }}>🧹 Kebersihan & Fasilitas Bersama</h4>
                <p style={{ margin: 0, color: '#4b5563', fontSize: '12px' }}>Wajib menjaga kebersihan dapur bersama, membuang sampah pada tempatnya, dan merawat fasilitas unit.</p>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  )
}