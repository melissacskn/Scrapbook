import { useEffect, useState } from 'react'

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}
export interface Viewport {
  w: number
  h: number
  insets: Insets
}

let probe: HTMLDivElement | null = null
function readInsets(): Insets {
  if (!probe) {
    probe = document.createElement('div')
    probe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);'
    document.body.appendChild(probe)
  }
  const cs = getComputedStyle(probe)
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  }
}

const read = (): Viewport => ({ w: window.innerWidth, h: window.innerHeight, insets: readInsets() })

/** Window size + safe-area insets (notch, home indicator). Debounced on resize/rotation. */
export function useViewport(): Viewport {
  const [vp, setVp] = useState(read)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null
    const on = () => {
      if (t) clearTimeout(t)
      t = setTimeout(() => setVp(read()), 120)
    }
    window.addEventListener('resize', on)
    window.addEventListener('orientationchange', on)
    return () => {
      window.removeEventListener('resize', on)
      window.removeEventListener('orientationchange', on)
    }
  }, [])
  return vp
}
