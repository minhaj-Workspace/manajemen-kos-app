import { prisma } from '@/lib/prisma'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import bcrypt from 'bcryptjs'
import { SubmitSettingBtn, DeleteUserForm, UbahPeranForm } from '@/components/SettingsClientActions'
import { ambilSesi, wajibPengelola, wajibOwner } from '@/lib/akses'
import { INFO_KOS_BAWAAN } from '@/lib/infoKos'
import { bacaBulanMulaiDiskon, KUNCI_DISKON_MULAI_BULAN } from '@/lib/tagihan'

// ==========================================
// ENTERPRISE SERVER ACTIONS (SANGAT AMAN & VERCEL READY)
// ==========================================
async function verifyAdminAccess() {
  const cookieStore = await cookies()
  const role = cookieStore.get('user_role')?.value?.trim().toLowerCase()
  if (role !== 'operator' && role !== 'owner') throw new Error('Otoritas Ditolak')
  return role
}

const KUNCI_PENGATURAN = new Set([
  'nama_properti',
  'hotline_darurat',
  'alamat_kos',
  'profil_kos',
  'aturan_kos',
  'wifi_ssid',
  'wifi_password',
  KUNCI_DISKON_MULAI_BULAN,
])

function segarkanHalamanInfoKos() {
  revalidatePath('/settings')
  revalidatePath('/')
  revalidatePath('/katalog-kamar')
  revalidatePath('/edit-kamar')
  revalidatePath('/tagihan')
  revalidatePath('/penghuni')
  revalidatePath('/portal-penghuni', 'layout')
}

async function updateSettingAction(formData: FormData) {
  'use server'
  await wajibPengelola()
  const key = String(formData.get('key') || '').trim()
  let value = String(formData.get('value') || '').trim()
  if (!KUNCI_PENGATURAN.has(key)) return
  if (key === KUNCI_DISKON_MULAI_BULAN) {
    value = String(bacaBulanMulaiDiskon(value))
  }
  await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  segarkanHalamanInfoKos()
  redirect('/settings?pesan=tersimpan')
}

async function simpanInfoKosAction(formData: FormData) {
  'use server'
  await wajibPengelola()
  const pasangan: Array<[string, string]> = [
    ['alamat_kos', String(formData.get('alamat_kos') || '').trim()],
    ['profil_kos', String(formData.get('profil_kos') || '').trim()],
    ['aturan_kos', String(formData.get('aturan_kos') || '').trim()],
  ]
  await prisma.$transaction(
    pasangan.map(([key, value]) =>
      prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
    )
  )
  segarkanHalamanInfoKos()
  redirect('/settings?pesan=info-tersimpan')
}

// Server Action untuk Unggah Foto Profil (Base64 Vercel-Ready)
async function updateProfileAction(formData: FormData) {
  'use server'
  const cookieStore = await cookies()
  const userId = parseInt(cookieStore.get('user_id')?.value || '0', 10)
  if (!userId) return

  const namaLengkap = formData.get('namaLengkap') as string
  const nomorHp = formData.get('nomorHp') as string
  const fileFoto = formData.get('fileFotoProfil') as File | null

  try {
    const updateData: any = {
      namaLengkap: namaLengkap || null,
      nomorHp: nomorHp || null,
    }

    if (fileFoto && fileFoto.size > 0) {
      const MAX_SIZE = 2 * 1024 * 1024 // 2 MB
      if (fileFoto.size > MAX_SIZE) {
        console.error('Gagal: Ukuran foto profil terlalu besar (Maksimal 2 MB)')
        return
      }

      const bytes = await fileFoto.arrayBuffer()
      const buffer = Buffer.from(bytes)
      const base64Flag = `data:${fileFoto.type};base64,`
      updateData.fotoProfil = base64Flag + buffer.toString('base64')
    }

    await prisma.user.update({
      where: { id: userId },
      data: updateData
    })
    revalidatePath('/settings')
  } catch (error) {
    console.error('Gagal memperbarui profil:', error)
  }
}

async function changePasswordAction(formData: FormData) {
  'use server'
  const cookieStore = await cookies()
  const userId = parseInt(cookieStore.get('user_id')?.value || '0', 10)
  const passwordBaru = formData.get('passwordBaru') as string
  
  if (!userId || !passwordBaru || passwordBaru.length < 6) return

  const hashed = await bcrypt.hash(passwordBaru, 10)
  await prisma.user.update({ where: { id: userId }, data: { password: hashed } })
  revalidatePath('/settings')
}

// Owner mengubah langsung. Operator hanya boleh mengajukan penghuni menjadi Operator.
async function requestRoleChangeAction(formData: FormData) {
  'use server'
  const sesi = await wajibPengelola()

  const targetUserId = parseInt(formData.get('userId') as string, 10)
  const targetRole = formData.get('targetRole') as 'OPERATOR' | 'TENANT'

  if (!targetUserId || !['OPERATOR', 'TENANT'].includes(targetRole)) return
  if (targetUserId === sesi.id) return // tidak ada yang boleh mengubah perannya sendiri

  const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } })
  if (!targetUser) return

  if (sesi.role === 'OWNER') {
    await prisma.$transaction([
      prisma.user.update({ where: { id: targetUserId }, data: { role: targetRole } }),
      prisma.persetujuanRole.updateMany({ where: { userId: targetUserId, status: 'PENDING' }, data: { status: 'REJECTED' } })
    ])
  } else {
    if (targetUser.role !== 'TENANT' || targetRole !== 'OPERATOR') return
    const sudahAda = await prisma.persetujuanRole.findFirst({ where: { userId: targetUserId, status: 'PENDING' } })
    if (!sudahAda) {
      await prisma.persetujuanRole.create({
        data: { userId: targetUserId, targetRole, requestedBy: sesi.id, status: 'PENDING' }
      })
    }
  }
  revalidatePath('/settings')
}

async function approveRoleChangeAction(formData: FormData) {
  'use server'
  const owner = await wajibOwner()

  const requestId = parseInt(formData.get('requestId') as string, 10)
  if (!requestId) return

  // Isi pengajuan diambil dari database, bukan dari isian formulir
  const pengajuan = await prisma.persetujuanRole.findUnique({ where: { id: requestId } })
  if (!pengajuan || pengajuan.status !== 'PENDING' || pengajuan.userId === owner.id) return

  await prisma.$transaction([
    prisma.user.update({ where: { id: pengajuan.userId }, data: { role: pengajuan.targetRole } }),
    prisma.persetujuanRole.updateMany({ where: { userId: pengajuan.userId, status: 'PENDING' }, data: { status: 'APPROVED' } })
  ])
  revalidatePath('/settings')
}

async function rejectRoleChangeAction(formData: FormData) {
  'use server'
  await wajibOwner()

  const requestId = parseInt(formData.get('requestId') as string, 10)
  if (!requestId) return

  const pengajuan = await prisma.persetujuanRole.findUnique({ where: { id: requestId } })
  if (!pengajuan) return

  // Tolak sekaligus semua pengajuan ganda untuk akun yang sama
  await prisma.persetujuanRole.updateMany({ where: { userId: pengajuan.userId, status: 'PENDING' }, data: { status: 'REJECTED' } })
  revalidatePath('/settings')
}

// PERBAIKAN FATAL: Mencegah Crash Database akibat Foreign Key Constraint
async function deleteUserAction(formData: FormData) {
  'use server'
  const currentUserRole = await verifyAdminAccess()
  const userId = parseInt(formData.get('userId') as string, 10)
  if (!userId || userId === (await wajibPengelola()).id) return

  try {
    const targetUser = await prisma.user.findUnique({ 
      where: { id: userId },
      include: { penghuni: true } 
    })
    if (!targetUser) return
    
    if (currentUserRole === 'operator' && targetUser.role !== 'TENANT') return

    await prisma.$transaction(async (tx) => {
      // PERBAIKAN TypeScript: Relasi 1-to-1 adalah object tunggal, bukan array, jadi cukup cek eksistensinya
      if (targetUser.penghuni) {
        await tx.penghuni.updateMany({
          where: { userId: userId },
          data: { userId: null }
        })
      }
      // Hapus catatan pengajuan yang pernah dibuat akun ini
      await tx.persetujuanRole.deleteMany({ where: { requestedBy: userId } })
      // Setelah aman dari constraint, hapus kredensial portalnya
      await tx.user.delete({ where: { id: userId } })
    })

    revalidatePath('/settings')
  } catch (error) {
    console.error('Gagal menghapus pengguna:', error)
  }
}

async function approveKtpAction(formData: FormData) {
  'use server'
  await verifyAdminAccess()
  const reqId = parseInt(formData.get('reqId') as string, 10)
  if (!reqId) return

  // Diambil dari database, bukan dari isian formulir
  const pengajuan = await prisma.persetujuanBerkas.findUnique({ where: { id: reqId } })
  if (!pengajuan || pengajuan.status !== 'PENDING') return

  await prisma.$transaction([
    prisma.penghuni.update({ where: { id: pengajuan.penghuniId }, data: { fotoKtp: pengajuan.fotoKtpBaru } }),
    prisma.persetujuanBerkas.update({ where: { id: reqId }, data: { status: 'APPROVED' } })
  ])
  revalidatePath('/settings')
}

async function rejectKtpAction(formData: FormData) {
  'use server'
  await verifyAdminAccess()
  const reqId = parseInt(formData.get('reqId') as string, 10)
  if (!reqId) return
  await prisma.persetujuanBerkas.update({ where: { id: reqId }, data: { status: 'REJECTED' } })
  revalidatePath('/settings')
}

async function buatPengumumanAction(formData: FormData) {
  'use server'
  await verifyAdminAccess()
  const judul = formData.get('judul') as string
  const kategori = formData.get('kategori') as string
  const prioritas = formData.get('prioritas') as string
  const isi = formData.get('isi') as string

  if (!judul || !isi) return

  await prisma.pengumuman.create({
    data: { judul, kategori: kategori || 'Umum', prioritas: prioritas || 'Informasi', isi }
  })
  revalidatePath('/settings')
  revalidatePath('/portal-penghuni/pengumuman')
}

async function hapusPengumumanAction(formData: FormData) {
  'use server'
  await verifyAdminAccess()
  const pengumumanId = parseInt(formData.get('pengumumanId') as string, 10)
  if (!pengumumanId) return
  await prisma.pengumuman.delete({ where: { id: pengumumanId } })
  revalidatePath('/settings')
  revalidatePath('/portal-penghuni/pengumuman')
}

// ==========================================
// ENTERPRISE SETTINGS COMPONENT (TAILWIND)
// ==========================================
export default async function SettingPage({
  searchParams,
}: {
  searchParams: Promise<{ pesan?: string }>
}) {
  const { pesan } = await searchParams
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value?.trim().toLowerCase()

  if (!userId || (userRole !== 'operator' && userRole !== 'owner')) redirect('/')

  const currentUser = await prisma.user.findUnique({ where: { id: parseInt(userId, 10) } })

  const settingsList = await prisma.setting.findMany()
  const hotlineSetting = settingsList.find(s => s.key === 'hotline_darurat')?.value || ''
  const propertyNameSetting = settingsList.find(s => s.key === 'nama_properti')?.value || INFO_KOS_BAWAAN.nama_properti
  const alamatKosSetting = settingsList.find(s => s.key === 'alamat_kos')?.value || INFO_KOS_BAWAAN.alamat_kos
  const profilKosSetting = settingsList.find(s => s.key === 'profil_kos')?.value || INFO_KOS_BAWAAN.profil_kos
  const aturanKosSetting = settingsList.find(s => s.key === 'aturan_kos')?.value || INFO_KOS_BAWAAN.aturan_kos
  const wifiSsidSetting = settingsList.find(s => s.key === 'wifi_ssid')?.value || ''
  const wifiPasswordSetting = settingsList.find(s => s.key === 'wifi_password')?.value || ''
  const diskonMulaiBulanSetting = bacaBulanMulaiDiskon(
    settingsList.find(s => s.key === KUNCI_DISKON_MULAI_BULAN)?.value
  )

  const users = await prisma.user.findMany({
    include: { penghuni: { include: { kamar: true } } },
    orderBy: { createdAt: 'desc' }
  })

  const pendingRequests = userRole === 'owner' ? await prisma.persetujuanRole.findMany({
    where: { status: 'PENDING' },
    include: { user: true },
    orderBy: { createdAt: 'desc' }
  }) : []

  // Satu baris per akun, walaupun ada pengajuan ganda dari sebelumnya
  const daftarPengajuan = pendingRequests.filter((r, i) => pendingRequests.findIndex(x => x.userId === r.userId) === i)

  const sesi = await ambilSesi()
  const menunggu = await prisma.persetujuanRole.findMany({ where: { status: 'PENDING' }, select: { userId: true } })

  const pendingKtpRequests = await prisma.persetujuanBerkas.findMany({
    where: { status: 'PENDING' },
    include: { penghuni: { include: { kamar: true } } },
    orderBy: { createdAt: 'desc' }
  })

  let daftarPengumuman: any[] = []
  try {
    daftarPengumuman = await prisma.pengumuman.findMany({ orderBy: { createdAt: 'desc' } })
  } catch (e) { daftarPengumuman = [] }

  return (
    <main className="p-4 md:p-6 lg:p-8 min-h-screen bg-gray-50 text-gray-900 flex flex-col gap-6">
      
      {/* ENTERPRISE HEADER */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end border-b border-gray-200 pb-5 gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase tracking-widest text-emerald-700 font-bold">Enterprise Control Panel</span>
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[9px] font-bold">SECURE v2.4</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900 m-0">⚙️ Sistem & Manajemen Akses</h1>
          <p className="text-sm text-gray-600 mt-1">Kelola identitas properti, jaringan Wi-Fi, papan pengumuman, dan tata kelola korporat.</p>
        </div>
      </div>

      <div className="flex flex-col gap-6">

        {(pesan === 'tersimpan' || pesan === 'info-tersimpan') && (
          <p role="status" className="m-0 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-bold">
            {pesan === 'info-tersimpan'
              ? 'Info kos berhasil disimpan dan langsung diperbarui di halaman umum serta tata tertib penghuni.'
              : 'Pengaturan berhasil disimpan.'}
          </p>
        )}
        
        {/* KOTAK PERSETUJUAN KTP */}
        {pendingKtpRequests.length > 0 && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 shadow-lg">
            <h2 className="text-sm text-emerald-700 font-bold border-b border-emerald-200 pb-3 mb-4">
              📁 Verifikasi Pembaruan KTP ({pendingKtpRequests.length} Menunggu)
            </h2>
            <div className="flex flex-col gap-3">
              {pendingKtpRequests.map(req => (
                <div key={req.id} className="flex flex-col sm:flex-row justify-between sm:items-center bg-white p-4 rounded-lg gap-4 border border-gray-200">
                  <div>
                    <p className="text-sm font-bold text-gray-900 m-0">
                      {req.penghuni.nama} {req.penghuni.kamar ? `(Kamar ${req.penghuni.kamar.nomorKamar})` : ''}
                    </p>
                    <p className="text-xs text-gray-600 m-0 mt-1">Mengajukan pembaruan dokumen KTP.</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <a href={req.fotoKtpBaru} target="_blank" rel="noopener noreferrer" className="bg-teal-700 hover:bg-teal-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">Lihat KTP Baru</a>
                    <form action={approveKtpAction} className="m-0">
                      <input type="hidden" name="reqId" value={req.id} />
                      <input type="hidden" name="penghuniId" value={req.penghuniId} />
                      <button type="submit" className="bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">Setujui</button>
                    </form>
                    <form action={rejectKtpAction} className="m-0">
                      <input type="hidden" name="reqId" value={req.id} />
                      <button type="submit" className="bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">Tolak</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* KOTAK OWNER: PERSETUJUAN ROLE */}
        {userRole === 'owner' && daftarPengajuan.length > 0 && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-5 shadow-lg">
            <h2 className="text-sm text-indigo-700 font-bold border-b border-indigo-200 pb-3 mb-4">
              🔔 Persetujuan Akses Korporat ({daftarPengajuan.length} Menunggu)
            </h2>
            <div className="flex flex-col gap-3">
              {daftarPengajuan.map(req => (
                <div key={req.id} className="flex flex-col sm:flex-row justify-between sm:items-center bg-white p-4 rounded-lg gap-4 border border-gray-200">
                  <div className="text-sm text-gray-700">
                    Akun <span className="font-bold text-gray-900">{req.user.email}</span> mengajukan role ke <span className="text-teal-700 font-bold">{req.targetRole}</span>
                  </div>
                  <div className="flex gap-2">
                    <form action={approveRoleChangeAction} className="m-0">
                      <input type="hidden" name="requestId" value={req.id} />
                      <button type="submit" className="bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">Setujui</button>
                    </form>
                    <form action={rejectRoleChangeAction} className="m-0">
                      <input type="hidden" name="requestId" value={req.id} />
                      <button type="submit" className="bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">Tolak</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GRID PENGATURAN (Bento Layout) */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          
          {/* 1. PROFIL PENGGUNA */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 relative overflow-hidden shadow-xl">
            <div className="absolute top-0 left-0 w-1 h-full bg-emerald-700"></div>
            <h2 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-3 mb-4">👤 Identitas Profil</h2>
            {currentUser && (
              <form action={updateProfileAction} method="POST" encType="multipart/form-data" className="flex flex-col gap-4">
                <div className="flex items-center gap-4 mb-2">
                  <div className="w-12 h-12 rounded-full bg-gray-100 border-2 border-emerald-600 flex items-center justify-center overflow-hidden text-emerald-700 font-bold text-lg shrink-0">
                    {currentUser.fotoProfil ? <img src={currentUser.fotoProfil} alt="Avatar" className="w-full h-full object-cover" /> : (currentUser.namaLengkap ? currentUser.namaLengkap[0] : currentUser.email[0]).toUpperCase()}
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest">{currentUser.role} Account</span>
                    <p className="text-xs text-gray-600 m-0">{currentUser.email}</p>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">Unggah Foto Profil Baru</label>
                  <span className="text-[10px] text-gray-600 block mb-1">* Format gambar (JPG/PNG), Maksimal 2 MB.</span>
                  <input type="file" name="fileFotoProfil" accept="image/*" className="w-full bg-gray-50 border border-gray-200 text-gray-700 p-2 rounded-lg text-xs outline-none cursor-pointer file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-bold file:bg-emerald-700 file:text-white hover:file:bg-emerald-800" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">Nama Lengkap</label>
                  <input type="text" name="namaLengkap" defaultValue={currentUser.namaLengkap || ''} className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2.5 rounded-lg text-xs focus:ring-1 focus:ring-emerald-600 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">Nomor Telepon</label>
                  <input type="text" name="nomorHp" defaultValue={currentUser.nomorHp || ''} className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2.5 rounded-lg text-xs focus:ring-1 focus:ring-emerald-600 outline-none" />
                </div>
                <SubmitSettingBtn text="Simpan Profil" />
              </form>
            )}
          </div>

          {/* 2. KEAMANAN */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 relative overflow-hidden shadow-xl">
            <div className="absolute top-0 left-0 w-1 h-full bg-amber-700"></div>
            <h2 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-3 mb-4">🔒 Keamanan Sandi</h2>
            <form action={changePasswordAction} className="flex flex-col gap-4">
              <p className="text-xs text-gray-600 m-0 leading-relaxed">Perbarui kata sandi akun Anda secara berkala untuk menjaga keamanan sistem operasional kos.</p>
              <div className="mt-2">
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Kata Sandi Baru (Min. 6 Karakter)</label>
                <input type="password" name="passwordBaru" required placeholder="••••••••" className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2.5 rounded-lg text-xs focus:ring-1 focus:ring-amber-600 outline-none" />
              </div>
              <button type="submit" className="bg-amber-700 hover:bg-amber-800 text-white p-2.5 rounded-lg text-sm font-bold mt-auto transition-colors shadow-lg cursor-pointer">Perbarui Sandi</button>
            </form>
          </div>

          {/* 3. KONFIGURASI PROPERTI */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 relative overflow-hidden shadow-xl">
            <div className="absolute top-0 left-0 w-1 h-full bg-teal-700"></div>
            <h2 className="text-sm font-bold text-gray-900 border-b border-gray-200 pb-3 mb-4">🏢 Konfigurasi Properti</h2>
            <div className="flex flex-col gap-4">
              <form action={updateSettingAction} className="flex flex-col gap-1.5">
                <input type="hidden" name="key" value="nama_properti" />
                <label className="text-[10px] font-bold text-gray-600 uppercase">Nama Bisnis</label>
                <div className="flex gap-2">
                  <input type="text" name="value" defaultValue={propertyNameSetting} required className="flex-1 bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded-lg text-xs outline-none" />
                  <SubmitSettingBtn />
                </div>
              </form>
              <form action={updateSettingAction} className="flex flex-col gap-1.5">
                <input type="hidden" name="key" value="hotline_darurat" />
                <label className="text-[10px] font-bold text-gray-600 uppercase">Hotline Darurat / WhatsApp</label>
                <div className="flex gap-2">
                  <input type="text" name="value" defaultValue={hotlineSetting} placeholder="Contoh: 081234567890" required className="flex-1 bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded-lg text-xs outline-none" />
                  <SubmitSettingBtn />
                </div>
                <span className="text-[11px] text-gray-600">Dipakai untuk tombol WhatsApp halaman umum dan tombol Darurat penghuni.</span>
              </form>
              <form action={updateSettingAction} className="flex flex-col gap-1.5">
                <input type="hidden" name="key" value="wifi_ssid" />
                <label className="text-[10px] font-bold text-gray-600 uppercase">Wi-Fi SSID</label>
                <div className="flex gap-2">
                  <input type="text" name="value" defaultValue={wifiSsidSetting} placeholder="Isi nama Wi-Fi" required className="flex-1 bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded-lg text-xs outline-none" />
                  <SubmitSettingBtn />
                </div>
              </form>
              <form action={updateSettingAction} className="flex flex-col gap-1.5">
                <input type="hidden" name="key" value="wifi_password" />
                <label className="text-[10px] font-bold text-gray-600 uppercase">Wi-Fi Password</label>
                <div className="flex gap-2">
                  <input type="text" name="value" defaultValue={wifiPasswordSetting} placeholder="Isi password Wi-Fi" required className="flex-1 bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded-lg text-xs outline-none" />
                  <SubmitSettingBtn />
                </div>
              </form>
              <form action={updateSettingAction} className="flex flex-col gap-1.5 border-t border-gray-200 pt-3">
                <input type="hidden" name="key" value={KUNCI_DISKON_MULAI_BULAN} />
                <label className="text-[10px] font-bold text-gray-600 uppercase">Diskon Sewa mulai bulan ke-</label>
                <div className="flex gap-2">
                  <input type="number" name="value" min={1} max={60} defaultValue={diskonMulaiBulanSetting} required className="flex-1 bg-gray-50 border border-gray-200 text-gray-900 p-2 rounded-lg text-xs outline-none" />
                  <SubmitSettingBtn />
                </div>
                <span className="text-[11px] text-gray-600">Contoh: isi 2 berarti bulan ke-1 harga normal, mulai bulan ke-2 dapat Diskon Sewa (berlanjut saat perpanjang).</span>
              </form>
            </div>
          </div>
        </div>

        {/* 4. INFO KOS (HALAMAN UMUM & TATA TERTIB) */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 left-0 w-1 h-full bg-teal-700"></div>
          <h2 className="text-lg font-bold text-gray-900 border-b border-gray-200 pb-3 mb-2">🏠 Info Kos (Halaman Umum & Tata Tertib)</h2>
          <p className="text-xs text-gray-600 mt-0 mb-5">
            Ubah alamat, profil singkat, dan aturan kos. Perubahan tampil otomatis di halaman depan (tanpa login) dan bagian Tata Tertib di Profil penghuni.
          </p>

          <form action={simpanInfoKosAction} className="flex flex-col gap-4">
            <div>
              <label htmlFor="alamat_kos" className="block text-xs font-bold text-gray-600 mb-1.5">Alamat Kos</label>
              <input
                id="alamat_kos"
                type="text"
                name="alamat_kos"
                defaultValue={alamatKosSetting}
                maxLength={200}
                placeholder="Contoh: Soreang, Kota Parepare"
                className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2.5 rounded-lg text-sm outline-none focus:ring-1 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="profil_kos" className="block text-xs font-bold text-gray-600 mb-1.5">Profil Singkat Kos</label>
              <textarea
                id="profil_kos"
                name="profil_kos"
                rows={3}
                defaultValue={profilKosSetting}
                maxLength={1000}
                placeholder="Ceritakan singkat tentang kos Anda..."
                className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2.5 rounded-lg text-sm outline-none focus:ring-1 focus:ring-teal-600 resize-y"
              ></textarea>
            </div>

            <div>
              <label htmlFor="aturan_kos" className="block text-xs font-bold text-gray-600 mb-1.5">Aturan / Tata Tertib Kos</label>
              <textarea
                id="aturan_kos"
                name="aturan_kos"
                rows={5}
                defaultValue={aturanKosSetting}
                maxLength={2000}
                placeholder="Tulis satu aturan per baris..."
                className="w-full bg-gray-50 border border-gray-200 text-gray-900 p-2.5 rounded-lg text-sm outline-none focus:ring-1 focus:ring-teal-600 resize-y"
              ></textarea>
              <span className="block text-[11px] text-gray-600 mt-1">Tulis satu aturan per baris (tekan Enter untuk menambah poin baru).</span>
            </div>

            <div className="pt-1">
              <SubmitSettingBtn text="Simpan Info Kos" />
            </div>
          </form>
        </div>

        {/* 5. MANAJEMEN PENGUMUMAN */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
          <h2 className="text-lg font-bold text-gray-900 border-b border-gray-200 pb-3 mb-5">📢 Manajemen Broadcast & Pengumuman</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            <form action={buatPengumumanAction} className="flex flex-col gap-4 bg-gray-50 p-5 rounded-xl border border-gray-200">
              <p className="text-xs font-bold text-amber-800 m-0 uppercase tracking-widest">Kirim Broadcast Baru</p>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Judul Pengumuman</label>
                <input type="text" name="judul" required placeholder="Contoh: Jadwal Pembersihan Tandon" className="w-full bg-white border border-gray-300 text-gray-900 p-2.5 rounded-lg text-xs outline-none focus:ring-1 focus:ring-amber-600" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">Kategori</label>
                  <select name="kategori" className="w-full bg-white border border-gray-300 text-gray-900 p-2.5 rounded-lg text-xs outline-none appearance-none">
                    <option value="Maintenance">Maintenance</option>
                    <option value="Keuangan">Keuangan</option>
                    <option value="Umum">Umum</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">Prioritas</label>
                  <select name="prioritas" className="w-full bg-white border border-gray-300 text-gray-900 p-2.5 rounded-lg text-xs outline-none appearance-none">
                    <option value="Informasi">Informasi</option>
                    <option value="Penting">⚠️ Penting</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Isi Informasi</label>
                <textarea name="isi" required rows={3} placeholder="Tuliskan isi pengumuman..." className="w-full bg-white border border-gray-300 text-gray-900 p-2.5 rounded-lg text-xs outline-none resize-y"></textarea>
              </div>
              <button type="submit" className="bg-amber-700 hover:bg-amber-800 text-white p-2.5 rounded-lg text-xs font-bold shadow-lg transition-colors mt-2 cursor-pointer">🚀 Publikasikan Pengumuman</button>
            </form>

            <div className="flex flex-col gap-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
              <p className="text-xs font-bold text-gray-600 uppercase tracking-widest m-0 mb-1">Riwayat Pengumuman Aktif ({daftarPengumuman.length})</p>
              {daftarPengumuman.length === 0 ? (
                <p className="text-xs text-gray-600 italic">Belum ada pengumuman.</p>
              ) : (
                daftarPengumuman.map(item => (
                  <div key={item.id} className="bg-gray-50 border border-gray-200 p-4 rounded-xl flex flex-col gap-2 relative group hover:border-gray-300 transition-colors">
                    <div className="flex gap-2 items-center">
                      <span className="text-[9px] bg-gray-100 text-teal-700 px-2 py-0.5 rounded font-bold uppercase">{item.kategori}</span>
                      <span className="text-[10px] text-gray-600">{new Date(item.createdAt).toLocaleDateString('id-ID')}</span>
                    </div>
                    <h4 className="text-sm text-gray-900 font-bold m-0">{item.judul}</h4>
                    <p className="text-xs text-gray-600 m-0 leading-relaxed line-clamp-2">{item.isi}</p>
                    <form action={hapusPengumumanAction} className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity m-0">
                      <input type="hidden" name="pengumumanId" value={item.id} />
                      <button type="submit" className="text-[10px] bg-red-50 hover:bg-red-100 text-red-700 px-2 py-1 rounded font-bold cursor-pointer">Hapus</button>
                    </form>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* 6. DIREKTORI B2B & Otoritas */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 md:p-6 shadow-xl">
          <h2 className="text-lg font-bold text-gray-900 border-b border-gray-200 pb-3 mb-4">👥 Direktori Akun & Hak Akses</h2>
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left text-sm text-gray-700 min-w-[600px]">
              <thead className="text-[10px] uppercase tracking-wider text-gray-600 border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="p-4 font-semibold">Akun (Email)</th>
                  <th className="p-4 font-semibold">Identitas</th>
                  <th className="p-4 font-semibold">Role</th>
                  <th className="p-4 font-semibold text-center">Tindakan Otoritas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {users.map(u => {
                  const isOwnerTarget = u.role === 'OWNER'
                  const isPrivileged = u.role === 'OPERATOR' || u.role === 'OWNER'
                  const targetRole = isPrivileged ? 'TENANT' : 'OPERATOR'

                  return (
                    <tr key={u.id} className="hover:bg-gray-100 transition-colors">
                      <td className="p-4">
                        <div className="font-bold text-gray-900">{u.email}</div>
                        <div className="text-[10px] text-gray-600 mt-1">ID: #{u.id}</div>
                      </td>
                      <td className="p-4">
                        <div className="text-gray-700">{u.namaLengkap || 'Belum diatur'}</div>
                        <div className="text-xs text-gray-600 mt-0.5">{u.nomorHp || 'No HP -'}</div>
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${
                          u.role === 'OWNER' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                          u.role === 'OPERATOR' ? 'bg-teal-50 text-teal-700 border border-teal-200' :
                          'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex gap-2 justify-center flex-wrap">
                          {u.id === sesi?.id ? (
                            <span className="text-[10px] text-gray-600 italic px-3 py-1.5">Akun Anda</span>
                          ) : userRole === 'owner' ? (
                            <>
                              <UbahPeranForm userId={u.id} email={u.email} targetRole={targetRole} actionFn={requestRoleChangeAction} />
                              <DeleteUserForm userId={u.id} actionFn={deleteUserAction} />
                            </>
                          ) : u.role === 'TENANT' ? (
                            <>
                              {menunggu.some(m => m.userId === u.id) ? (
                                <span className="text-[10px] text-amber-800 italic px-3 py-1.5">Menunggu persetujuan Owner</span>
                              ) : (
                                <UbahPeranForm userId={u.id} email={u.email} targetRole="OPERATOR" ajukan actionFn={requestRoleChangeAction} />
                              )}
                              <DeleteUserForm userId={u.id} actionFn={deleteUserAction} />
                            </>
                          ) : (
                            <span className="text-[10px] text-gray-600 italic px-3 py-1.5 bg-white rounded-lg">{isOwnerTarget ? 'Protected Owner' : 'Diatur oleh Owner'}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </main>
  )
}