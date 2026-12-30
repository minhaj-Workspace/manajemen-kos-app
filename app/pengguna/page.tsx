import { prisma } from '@/lib/prisma'
import { wajibOwner, ambilSesi } from '@/lib/akses'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { UbahPeranForm } from '@/components/SettingsClientActions'
import { revalidatePath } from 'next/cache'

// ==========================================
// SERVER ACTION (Enum Mutakhir: TENANT / OPERATOR)
// ==========================================
async function updateRoleAction(formData: FormData) {
  'use server'
  const owner = await wajibOwner()
  const userId = parseInt(formData.get('userId') as string, 10)
  const newRole = formData.get('newRole') as 'TENANT' | 'OPERATOR' | 'OWNER'

  if (!userId || !['TENANT', 'OPERATOR', 'OWNER'].includes(newRole)) return
  if (userId === owner.id) return // Owner tidak bisa menurunkan dirinya sendiri

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { role: newRole } }),
    prisma.persetujuanRole.updateMany({ where: { userId, status: 'PENDING' }, data: { status: 'REJECTED' } })
  ])

  revalidatePath('/pengguna')
}

// ==========================================
// KOMPONEN HALAMAN PENGGUNA
// ==========================================
export default async function PenggunaPage() {
  const cookieStore = await cookies()
  const userRole = cookieStore.get('user_role')?.value?.trim().toUpperCase()

  // Proteksi Akses dengan Enum Kapital
  if (userRole !== 'OPERATOR' && userRole !== 'OWNER') {
    redirect('/')
  }

  const sesi = await ambilSesi()

  // Ambil daftar seluruh user yang terdaftar di sistem
  const daftarUser = await prisma.user.findMany({
    orderBy: { id: 'asc' }
  })

  return (
    <main style={{ padding: '40px', fontFamily: 'inherit', maxWidth: '900px', margin: '0 auto' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 'bold', margin: '0 0 5px 0', color: '#111827' }}>
            👥 Manajemen Otoritas Pengguna
          </h1>
          <p style={{ color: '#4b5563', margin: 0, fontSize: '14px' }}>
            Kelola hak akses akun (TENANT / OPERATOR / OWNER) yang terdaftar di sistem.
          </p>
        </div>
        
        <Link 
          href="/" 
          style={{ backgroundColor: '#e4e7ec', color: '#111827', padding: '10px 14px', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold', fontSize: '13px' }}
        >
          ← Kembali ke Dasbor
        </Link>
      </div>

      {/* Tabel Daftar Pengguna */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', color: '#374151', fontSize: '14px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f2f4f7', color: '#111827', borderBottom: '1px solid #d0d5dd' }}>
                <th style={{ padding: '15px' }}>ID</th>
                <th style={{ padding: '15px' }}>Email Akun</th>
                <th style={{ padding: '15px' }}>Role Saat Ini</th>
                <th style={{ padding: '15px', textAlign: 'center' }}>Aksi Ubah Role</th>
              </tr>
            </thead>
            <tbody>
              {daftarUser.map((user) => {
                const isOperatorOrOwner = user.role === 'OPERATOR' || user.role === 'OWNER'
                const targetRole = isOperatorOrOwner ? 'TENANT' : 'OPERATOR'

                return (
                  <tr key={user.id} style={{ borderBottom: '1px solid #e5e7eb' }}>
                    <td style={{ padding: '15px' }}>{user.id}</td>
                    <td style={{ padding: '15px', fontWeight: 'bold', color: '#111827' }}>{user.email}</td>
                    <td style={{ padding: '15px' }}>
                      <span style={{ 
                        padding: '4px 10px', 
                        borderRadius: '20px', 
                        fontSize: '12px', 
                        fontWeight: 'bold',
                        backgroundColor: isOperatorOrOwner ? '#067647' : '#0f766e',
                        color: isOperatorOrOwner ? '#ffffff' : '#ffffff'
                      }}>
                        {user.role}
                      </span>
                    </td>
                    <td style={{ padding: '15px', textAlign: 'center' }}>
                      {user.id === sesi?.id ? (
                        <span style={{ color: '#4b5563', fontSize: '12px' }}>Akun Anda</span>
                      ) : userRole !== 'OWNER' ? (
                        <span style={{ color: '#4b5563', fontSize: '12px' }}>Hanya Owner</span>
                      ) : (
                      <UbahPeranForm userId={user.id} email={user.email} targetRole={targetRole} namaIsian="newRole" actionFn={updateRoleAction} />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

    </main>
  )
}