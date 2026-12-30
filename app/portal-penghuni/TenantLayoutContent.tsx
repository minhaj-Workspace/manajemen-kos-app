'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useRef, useEffect } from 'react'

function SettingsPopover({ userName, userRole }: { userName: string, userRole: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = () => {
    window.location.href = '/api/logout'
  }

  return (
    <div style={{ position: 'relative', width: '100%' }} ref={menuRef}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#0f766e', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '14px', flexShrink: 0 }}>
            {userName ? userName.charAt(0).toUpperCase() : 'T'}
          </div>
          <div style={{ overflow: 'hidden' }}>
            <p style={{ margin: 0, fontSize: '13px', fontWeight: 'bold', color: '#111827', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{userName}</p>
            <p style={{ margin: 0, fontSize: '11px', color: '#4b5563' }}>{userRole}</p>
          </div>
        </div>

        <button 
          onClick={() => setIsOpen(!isOpen)} 
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#4b5563', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px' }}
          title="Pengaturan Akun"
        >
          <span style={{ fontSize: '18px' }}>⚙️</span>
        </button>
      </div>

      {isOpen && (
        <div style={{
          position: 'absolute',
          bottom: '100%',
          left: 0,
          right: 0,
          marginBottom: '8px',
          backgroundColor: '#ffffff',
          border: '1px solid #d0d5dd',
          borderRadius: '8px',
          boxShadow: '0 10px 25px rgba(16,24,40,0.12)',
          overflow: 'hidden',
          zIndex: 50,
          display: 'flex',
          flexDirection: 'column',
          padding: '4px'
        }}>
          <Link 
            href="/portal-penghuni/profil" 
            onClick={() => setIsOpen(false)}
            style={{ padding: '10px 12px', color: '#111827', fontSize: '12px', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '8px', borderRadius: '6px' }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f2f4f7'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            ⚙️ Pengaturan & Profil
          </Link>

          <div style={{ height: '1px', backgroundColor: '#f2f4f7', margin: '4px 0' }}></div>

          <button 
            onClick={handleLogout}
            style={{ width: '100%', textAlign: 'left', padding: '10px 12px', background: 'transparent', border: 'none', color: '#b42318', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', borderRadius: '6px' }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(248, 113, 113, 0.1)'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            🚪 Keluar Sesi
          </button>
        </div>
      )}
    </div>
  )
}

export default function TenantLayoutContent({ 
  children, 
  namaTenant, 
  nomorDarurat 
}: { 
  children: React.ReactNode, 
  namaTenant: string, 
  nomorDarurat?: string 
}) {
  const pathname = usePathname()
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)

  // Menutup sidebar otomatis saat berpindah halaman di HP/Tablet
  useEffect(() => {
    setIsMobileSidebarOpen(false)
  }, [pathname])

  // EFEK UTAMA: Mematikan scroll global pada body browser khusus saat berada di Portal Tenant
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    const originalHeight = document.body.style.height;

    document.body.style.overflow = 'hidden';
    document.body.style.height = '100vh';

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.height = originalHeight;
    };
  }, []);

  const navItems = [
    { name: 'Dashboard', path: '/portal-penghuni' },
    { name: 'Keuangan Saya', path: '/portal-penghuni/keuangan' },
    { name: 'Kontrak Sewa', path: '/portal-penghuni/kontrak' },
    { name: 'Lapor Bantuan', path: '/portal-penghuni/bantuan' },
    { name: 'Papan Pengumuman', path: '/portal-penghuni/pengumuman' },
  ]

  const hotlineWa = nomorDarurat || '6280000000000'

  return (
    <div style={{ 
      position: 'fixed', 
      top: 0, 
      left: 0, 
      width: '100vw', 
      height: '100vh', 
      display: 'flex', 
      backgroundColor: '#f6f7f9', 
      color: '#111827', 
      fontFamily: 'inherit', 
      overflow: 'hidden',
      zIndex: 9999 
    }}>
      
      {/* CSS RESPONSIF UNTUK TABLET & HP */}
      <style jsx global>{`
        @media (max-width: 1024px) {
          .tenant-sidebar {
            transform: translateX(-100%);
            transition: transform 0.3s ease-in-out;
          }
          .tenant-sidebar.mobile-open {
            transform: translateX(0) !important;
          }
          .tenant-main-wrapper {
            margin-left: 0 !important;
            width: 100vw !important;
          }
          .tenant-mobile-btn {
            display: flex !important;
          }
        }
        @media (min-width: 1025px) {
          .tenant-mobile-btn {
            display: none !important;
          }
          .tenant-menu-overlay {
            display: none !important;
          }
        }
      `}</style>

      {/* OVERLAY GELAP SAAT SIDEBAR MOBILE DIBUKA */}
      {isMobileSidebarOpen && (
        <div 
          className="tenant-menu-overlay"
          onClick={() => setIsMobileSidebarOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(16,24,40,0.45)',
            zIndex: 40,
          }}
        />
      )}
      
      {/* SIDEBAR KIRI (RESPONSIF) */}
      <aside 
        className={`tenant-sidebar ${isMobileSidebarOpen ? 'mobile-open' : ''}`}
        style={{ 
          width: '260px', 
          backgroundColor: '#f9fafb', 
          borderRight: '1px solid #e5e7eb', 
          display: 'flex', 
          flexDirection: 'column', 
          flexShrink: 0, 
          height: '100vh',
          position: 'fixed',
          top: 0,
          left: 0,
          zIndex: 50,
          overflow: 'hidden',
          transition: 'transform 0.3s ease-in-out'
        }}
      >
        
        <div style={{ height: '70px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', borderBottom: '1px solid #e5e7eb', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px', color: '#111827' }}>✦</span>
            <span style={{ fontSize: '16px', fontWeight: 'bold', color: '#111827', letterSpacing: '0.5px' }}>
              Kos-App <span style={{ backgroundColor: '#0f766e', color: '#ffffff', fontSize: '10px', padding: '3px 6px', borderRadius: '4px', verticalAlign: 'middle', fontWeight: 'bold' }}>TENANT</span>
            </span>
          </div>
          {/* Tombol Tutup Sidebar di Mobile */}
          <button 
            onClick={() => setIsMobileSidebarOpen(false)}
            style={{ background: 'none', border: 'none', color: '#4b5563', fontSize: '18px', cursor: 'pointer' }}
            className="lg:hidden"
          >
            ✕
          </button>
        </div>

        <nav style={{ padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, overflowY: 'auto' }}>
          {navItems.map((item) => {
            const isActive = pathname === item.path
            return (
              <Link key={item.name} href={item.path} style={{
                display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: '8px', 
                textDecoration: 'none', fontSize: '14px', fontWeight: isActive ? '600' : '500', 
                color: isActive ? '#0b5f58' : '#4b5563', 
                backgroundColor: isActive ? '#e6f4f1' : 'transparent',
                border: `1px solid ${isActive ? '#e6f4f1' : 'transparent'}`,
                transition: 'all 0.2s'
              }}>
                <span className="titik-menu" />
                {item.name}
              </Link>
            )
          })}
        </nav>

        <div style={{ padding: '16px', flexShrink: 0 }}>
          <a 
            href={`https://wa.me/${hotlineWa}?text=Halo%20Operator,%20saya%20penghuni%20ingin%20melaporkan%20keadaan%20darurat%20di%20kamar.`} 
            target="_blank" 
            rel="noopener noreferrer"
            style={{ 
              display: 'flex', alignItems: 'center', gap: '10px', 
              backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', 
              padding: '10px 12px', borderRadius: '8px', textDecoration: 'none'
            }}
          >
            <span style={{ fontSize: '16px' }}>🚨</span>
            <div>
              <p style={{ margin: '0 0 2px 0', color: '#b42318', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase' }}>Darurat / Hotline</p>
              <p style={{ margin: 0, color: '#111827', fontSize: '12px', fontWeight: '500' }}>WhatsApp Operator</p>
            </div>
          </a>
        </div>

        <div style={{ padding: '16px', borderTop: '1px solid #e5e7eb', flexShrink: 0 }}>
          <SettingsPopover userName={namaTenant} userRole="TENANT AKTIF" />
        </div>
      </aside>

      {/* AREA KANAN (RESPONSIF DENGAN MARGIN KIRI DI DESKTOP DAN FULL WIDTH DI HP) */}
      <main 
        className="tenant-main-wrapper"
        style={{ 
          marginLeft: '260px',
          flex: 1, 
          display: 'flex', 
          flexDirection: 'column', 
          height: '100vh', 
          overflowY: 'auto', 
          backgroundColor: '#f6f7f9', 
          minWidth: 0,
          width: 'calc(100vw - 260px)'
        }}
      >
        
        {/* HEADER DENGAN TOMBOL HAMBURGER MOBILE */}
        <header style={{ height: '70px', borderBottom: '1px solid #e5e7eb', backgroundColor: '#f9fafb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 24px', position: 'sticky', top: 0, zIndex: 30, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Tombol Menu Hamburger khusus Mobile/Tablet */}
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="tenant-mobile-btn"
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
            >
              <span>☰ Menu</span>
            </button>

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', padding: '8px 16px', borderRadius: '8px', display: 'flex', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', color: '#4b5563' }}>🔍 Portal Tenant Kos-App</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '8px', height: '8px', backgroundColor: '#067647', borderRadius: '50%' }}></div>
            <span style={{ fontSize: '13px', color: '#4b5563', fontWeight: '500' }}>Penghuni Aktif</span>
          </div>
        </header>

        <div style={{ flex: 1, width: '100%', boxSizing: 'border-box', padding: '24px' }}>
          {children}
        </div>

      </main>

    </div>
  )
}