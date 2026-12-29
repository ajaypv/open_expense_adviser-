import { useEffect, useState } from 'react'

/**
 * Whether the on-screen keyboard is up: the visible part of the page is much shorter than the window. The bottom bar is hidden while it is, so
 * the box being typed in is the only thing above the keys.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const vv = window.visualViewport
    let base = Math.max(window.innerHeight, vv?.height ?? 0)
    const check = () => {
      const h = vv?.height ?? window.innerHeight
      // The window can also shrink with the keyboard (Android "resize"), so the tallest height seen is the one without it.
      base = Math.max(base, window.innerHeight, h)
      const el = document.activeElement
      const typing = !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || (el as HTMLElement).isContentEditable)
      setOpen(typing && h < base * 0.8)
    }
    const later = () => void window.setTimeout(check, 50)
    vv?.addEventListener('resize', check)
    window.addEventListener('resize', check)
    document.addEventListener('focusin', check)
    document.addEventListener('focusout', later)
    return () => {
      vv?.removeEventListener('resize', check)
      window.removeEventListener('resize', check)
      document.removeEventListener('focusin', check)
      document.removeEventListener('focusout', later)
    }
  }, [])
  return open
}
