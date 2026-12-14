import { useEffect } from 'react'

// Al abrirse el teclado, desplaza el campo enfocado al centro de la zona visible.
export default function useEnfocarCampoVisible(activo) {
  useEffect(() => {
    if (!activo) return undefined
    function alEnfocar(e) {
      const el = e.target
      if (!el?.matches?.('input, textarea, [contenteditable="true"]')) return
      if (!el.closest('[role="dialog"]')) return
      setTimeout(() => el.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 300)
    }
    document.addEventListener('focusin', alEnfocar)
    const vv = window.visualViewport
    function alRedimensionar() {
      const el = document.activeElement
      if (el?.matches?.('input, textarea') && el.closest('[role="dialog"]')) {
        el.scrollIntoView?.({ block: 'center' })
      }
    }
    vv?.addEventListener('resize', alRedimensionar)
    return () => {
      document.removeEventListener('focusin', alEnfocar)
      vv?.removeEventListener('resize', alRedimensionar)
    }
  }, [activo])
}
