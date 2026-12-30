'use client'

import { useFormStatus } from 'react-dom'

export default function SubmitKamarButton() {
  // Hook ini otomatis mendeteksi apakah Server Action sedang memproses data
  const { pending } = useFormStatus()

  return (
    <button 
      type="submit" 
      disabled={pending}
      className={`
        w-full md:w-auto px-6 py-3 rounded-lg font-bold transition-all mt-4
        ${pending 
          ? 'bg-amber-100 text-white cursor-not-allowed' 
          : 'bg-amber-700 hover:bg-amber-800 text-white shadow-lg'
        }
      `}
    >
      {pending ? 'Menyimpan Perubahan...' : 'Update Kamar'}
    </button>
  )
}