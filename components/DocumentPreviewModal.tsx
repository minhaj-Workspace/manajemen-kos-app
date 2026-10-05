'use client'

import { useState } from 'react'

interface DocumentPreviewProps {
  title: string
  url: string | null | undefined
  buttonLabel: string
  buttonClass?: string
}

export default function DocumentPreviewModal({ title, url, buttonLabel, buttonClass }: DocumentPreviewProps) {
  const [isOpen, setIsOpen] = useState(false)

  if (!url) {
    return <span className="text-[10px] text-slate-500 italic">Tidak ada berkas</span>
  }

  return (
    <>
      <button 
        type="button" 
        onClick={() => setIsOpen(true)}
        className={buttonClass || "bg-slate-800 hover:bg-slate-700 text-sky-400 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"}
      >
        {buttonLabel}
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            
            {/* Header Modal */}
            <div className="flex justify-between items-center p-4 border-b border-slate-800 bg-slate-950">
              <h3 className="text-sm font-bold text-white m-0 flex items-center gap-2">
                <span>🔍</span> {title}
              </h3>
              <button 
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Body / Isi Berkas (Gambar/PDF) */}
            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-slate-950/50">
              {url.match(/\.(jpeg|jpg|png|webp|gif)/i) || url.startsWith('data:image') ? (
                <img 
                  src={url} 
                  alt={title} 
                  className="max-h-[65vh] w-auto object-contain rounded-lg border border-slate-800 shadow-inner" 
                />
              ) : (
                <div className="text-center p-8">
                  <p className="text-sm text-slate-300 mb-3">Berkas dokumen eksternal terdeteksi.</p>
                  <a 
                    href={url} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-2 rounded-lg text-xs font-bold transition-colors"
                  >
                    Buka Dokumen di Tab Baru ↗
                  </a>
                </div>
              )}
            </div>

            {/* Footer Modal */}
            <div className="p-3 border-t border-slate-800 bg-slate-950 flex justify-end">
              <button 
                onClick={() => setIsOpen(false)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-lg text-xs font-bold transition-colors"
              >
                Tutup Pratinjau
              </button>
            </div>

          </div>
        </div>
      )}
    </>
  )
}