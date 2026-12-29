'use client'

import type { ComponentProps } from 'react'

// Form unggah KTP: menolak berkas lebih dari 2 MB sebelum dikirim ke server
export default function FormKtp(props: ComponentProps<'form'>) {
  return (
    <form
      {...props}
      onSubmit={(e) => {
        const input = e.currentTarget.querySelector<HTMLInputElement>('input[name="fileKtp"]')
        if (input?.files?.[0] && input.files[0].size > 2 * 1024 * 1024) {
          alert('Ukuran file melebihi batas maksimal 2 MB!')
          e.preventDefault()
        }
      }}
    />
  )
}