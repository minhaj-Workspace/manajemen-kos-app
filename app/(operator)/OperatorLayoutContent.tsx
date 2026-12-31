'use client'

import Link from 'next/link'
import IkonMenu from '@/components/IkonMenu'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useRef, useEffect } from 'react'

export default function OperatorLayoutContent({
  children,
  initialName,
  initialRole,
}: {
  children: React.ReactNode
  initialName: string
  initialRole: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // 1. Menutup dropdown profil atau sidebar mobile jika mengklik di luar atau menekan tombol ESC
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false)
        setIsMobileSidebarOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  // Menutup sidebar mobile otomatis saat berpindah halaman
  useEffect(() => {
    setIsMobileSidebarOpen(false)
  }, [pathname])

  // Fungsi pengatur gaya menu aktif secara dinamis
  const getMenuStyle = (path: string) => {
    const isActive = pathname === path
    return {
      padding: '12px 16px',
      borderRadius: '8px',
      textDecoration: 'none',
      fontSize: '14px',
      fontWeight: isActive ? '600' : '500',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      backgroundColor: isActive ? '#e6f4f1' : 'transparent',
      color: isActive ? '#0b5f58' : '#4b5563',
      border: `1px solid ${isActive ? '#e6f4f1' : 'transparent'}`,
      transition: 'all 0.2s ease-in-out',
    }
  }

  // Aksi submit pencarian global
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!searchQuery.trim()) return

    setIsSearching(true)
    router.push(`/penghuni?search=${encodeURIComponent(searchQuery.trim())}`)
    
    setTimeout(() => {
      setIsSearching(false)
    }, 500)
  }

  const inisialNama = initialName ? initialName.charAt(0).toUpperCase() : 'M'

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f6f7f9', color: '#111827', fontFamily: 'inherit', position: 'relative', overflowX: 'hidden' }}>
      
      {/* CSS RESPONSIF UNTUK MEDIA QUERIES (TABLET & MOBILE) */}
      <style jsx global>{`
        @media (max-width: 1024px) {
          .desktop-sidebar {
            transform: translateX(-100%);
            transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          }
          .desktop-sidebar.mobile-open {
            transform: translateX(0) !important;
          }
          .main-content-wrapper {
            margin-left: 0 !important;
            width: 100% !important;
          }
          .mobile-top-bar {
            display: flex !important;
          }
        }
        @media (min-width: 1025px) {
          .mobile-top-bar {
            display: none !important;
          }
          .mobile-menu-overlay {
            display: none !important;
          }
        }
      `}</style>

      {/* OVERLAY GELAP SAAT SIDEBAR MOBILE DIBUKA */}
      {isMobileSidebarOpen && (
        <div 
          className="mobile-menu-overlay"
          onClick={() => setIsMobileSidebarOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(16,24,40,0.45)',
            backdropFilter: 'blur(2px)',
            zIndex: 40,
            transition: 'opacity 0.3s ease',
          }}
        />
      )}

      {/* SIDEBAR UTAMA (RESPONSIF UNTUK DESKTOP, TABLET, & HP) */}
      <aside 
        className={`desktop-sidebar ${isMobileSidebarOpen ? 'mobile-open' : ''}`}
        style={{ 
          width: '260px', 
          backgroundColor: '#f9fafb', 
          borderRight: '1px solid #e5e7eb', 
          display: 'flex', 
          flexDirection: 'column', 
          position: 'fixed', 
          top: 0, 
          bottom: 0, 
          left: 0, 
          zIndex: 50,
          transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      >
        <div style={{ padding: '28px 24px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#111827', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            ✦ Kos-App <span style={{ fontSize: '10px', backgroundColor: '#0f766e', color: '#ffffff', padding: '3px 6px', borderRadius: '4px', fontWeight: '800' }}>PRO</span>
          </h2>
          {/* Tombol Close khusus tampilan Mobile/Tablet */}
          <button 
            onClick={() => setIsMobileSidebarOpen(false)}
            style={{ background: 'none', border: 'none', color: '#4b5563', fontSize: '18px', cursor: 'pointer', padding: '4px' }}
            className="lg:hidden"
            aria-label="Tutup Menu"
          >
            ✕
          </button>
        </div>

        {/* DAFTAR MENU NAVIGASI */}
        <nav style={{ padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, overflowY: 'auto' }}>
          <Link href="/dashboard-operator" style={getMenuStyle('/dashboard-operator')}><IkonMenu nama="dashboard" />Dashboard</Link>
          <Link href="/penghuni" style={getMenuStyle('/penghuni')}><IkonMenu nama="penghuni" />Kelola Penghuni</Link>
          <Link href="/edit-kamar" style={getMenuStyle('/edit-kamar')}><IkonMenu nama="kamar" />Manajemen Kamar</Link>
          <Link href="/tagihan" style={getMenuStyle('/tagihan')}><IkonMenu nama="tagihan" />Tagihan & Invoice</Link>
          <Link href="/verifikasi" style={getMenuStyle('/verifikasi')}><IkonMenu nama="verifikasi" />Verifikasi Bayar</Link>
          <Link href="/laporan-keuangan" style={getMenuStyle('/laporan-keuangan')}><IkonMenu nama="laporan" />Laporan Keuangan</Link>
          <Link href="/maintenance" style={getMenuStyle('/maintenance')}><IkonMenu nama="maintenance" />Maintenance</Link>
        </nav>

        {/* PROFIL & POPUP DROPDOWN */}
        <div ref={menuRef} style={{ padding: '16px', borderTop: '1px solid #e5e7eb', position: 'relative' }}>
          
          {isMenuOpen && (
            <div style={{
              position: 'absolute',
              bottom: '70px',
              left: '16px',
              right: '16px',
              backgroundColor: '#ffffff',
              border: '1px solid #d0d5dd',
              borderRadius: '10px',
              boxShadow: '0 10px 25px rgba(16,24,40,0.12)',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              zIndex: 100,
              animation: 'fadeIn 0.15s ease-out'
            }}>
              <div style={{ padding: '10px 12px', borderBottom: '1px solid #e5e7eb', marginBottom: '4px' }}>
                <p style={{ margin: '0 0 2px 0', fontSize: '13px', fontWeight: 'bold', color: '#111827' }}>{initialName}</p>
                <p style={{ margin: 0, fontSize: '11px', color: '#0f766e', fontWeight: '600' }}>{initialRole}</p>
              </div>

              <Link 
                href="/settings" 
                onClick={() => setIsMenuOpen(false)}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '6px', color: '#374151', textDecoration: 'none', fontSize: '13px', transition: 'background 0.2s' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f2f4f7'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <span>⚙️</span> Pengaturan Sistem
              </Link>

              <div style={{ height: '1px', backgroundColor: '#f2f4f7', margin: '4px 0' }}></div>

              <form action="/api/logout" method="POST">
                <button 
                  type="submit" 
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '6px', background: 'none', border: 'none', color: '#b42318', fontSize: '13px', cursor: 'pointer', textAlign: 'left', fontWeight: 'bold', transition: 'background 0.2s' }}
                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f2f4f7'}
                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                >
                  <span>⎋</span> Keluar Sesi
                </button>
              </form>
            </div>
          )}

          <button 
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: isMenuOpen ? '#f2f4f7' : '#ffffff',
              border: '1px solid #e5e7eb',
              padding: '10px 12px',
              borderRadius: '8px',
              cursor: 'pointer',
              color: '#111827',
              transition: 'all 0.2s'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#0f766e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '13px', color: '#ffffff', flexShrink: 0 }}>
                {inisialNama}
              </div>
              <div style={{ textAlign: 'left', overflow: 'hidden' }}>
                <p style={{ margin: 0, fontSize: '13px', fontWeight: '600', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{initialName}</p>
                <p style={{ margin: 0, fontSize: '10px', color: '#4b5563' }}>{initialRole}</p>
              </div>
            </div>
            <span style={{ fontSize: '12px', color: '#4b5563', transform: isMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>▼</span>
          </button>

        </div>
      </aside>

      {/* AREA KONTEN UTAMA */}
      <div 
        className="main-content-wrapper"
        style={{ marginLeft: '260px', flex: 1, display: 'flex', flexDirection: 'column', minHeight: '100vh', backgroundColor: '#f6f7f9', width: 'calc(100% - 260px)', boxSizing: 'border-box' }}
      >
        
        {/* HEADER ATAS DENGAN HAMBURGER MENU KHUSUS MOBILE & TABLET */}
        <header style={{ height: '70px', borderBottom: '1px solid #e5e7eb', backgroundColor: '#f9fafb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 20px', position: 'sticky', top: 0, zIndex: 30, boxSizing: 'border-box' }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, maxWidth: '400px' }}>
            {/* Tombol Hamburger Menu untuk Tablet & HP */}
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="mobile-top-bar"
              style={{
                background: '#f2f4f7',
                border: '1px solid #d0d5dd',
                borderRadius: '8px',
                color: '#111827',
                padding: '8px 12px',
                cursor: 'pointer',
                alignItems: 'center',
                gap: '8px',
                fontSize: '14px',
                fontWeight: 'bold',
                flexShrink: 0
              }}
              aria-label="Buka Menu Navigasi"
            >
              <span>☰ Menu</span>
            </button>

            {/* Kolom Pencarian */}
            <form onSubmit={handleSearchSubmit} style={{ display: 'flex', alignItems: 'center', backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '6px 12px', width: '100%', gap: '8px', boxSizing: 'border-box' }}>
              <span style={{ color: '#4b5563', fontSize: '14px' }}>🔍</span>
              <input 
                type="text" 
                placeholder={isSearching ? "Mencari..." : "Cari data penghuni..."} 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ background: 'transparent', border: 'none', color: '#111827', fontSize: '13px', outline: 'none', width: '100%' }}
              />
            </form>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '10px' }}>
            <div style={{ width: '8px', height: '8px', backgroundColor: '#067647', borderRadius: '50%', boxShadow: '0 0 6px rgba(74, 222, 128, 0.6)' }}></div>
            <span style={{ fontSize: '12px', color: '#4b5563', fontWeight: '500' }}>{initialRole}</span>
          </div>
        </header>

        <main style={{ flex: 1, padding: '24px', boxSizing: 'border-box', width: '100%', overflowX: 'hidden' }}>
          {children}
        </main>
      </div>

    </div>
  )
}