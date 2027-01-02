import { prisma } from '@/lib/prisma'
import { ambilSesi } from '@/lib/akses'
import { infoKos } from '@/lib/infoKos'
import MenuPenghuni from './MenuPenghuni'

export default async function PortalPenghuniLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [sesi, info] = await Promise.all([ambilSesi(), infoKos()])

  let namaTenant = 'Penghuni Kos'
  let labelPeran = 'TENANT'

  if (sesi) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: sesi.id },
        select: {
          email: true,
          namaLengkap: true,
          penghuni: {
            select: {
              nama: true,
              kamarId: true,
            },
          },
        },
      })

      if (user) {
        namaTenant =
          user.namaLengkap?.trim() ||
          user.penghuni?.nama?.trim() ||
          user.email.split('@')[0]
        labelPeran = user.penghuni?.kamarId ? 'TENANT AKTIF' : 'CALON PENGHUNI'
      }
    } catch (error) {
      console.error('Gagal memuat data penghuni untuk menu:', error)
    }
  }

  return (
    <MenuPenghuni
      nomorDarurat={info.wa}
      namaTenant={namaTenant}
      labelPeran={labelPeran}
    >
      {children}
    </MenuPenghuni>
  )
}
