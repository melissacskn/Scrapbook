import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

export const isNativeApp = Capacitor.isNativePlatform()

export function haptic(style: 'light' | 'medium' = 'light') {
  if (isNativeApp) {
    void Haptics.impact({ style: style === 'light' ? ImpactStyle.Light : ImpactStyle.Medium }).catch(() => {})
  } else {
    navigator.vibrate?.(12)
  }
}

/** iPhone-sized screen → single-page layout everywhere. */
export const isPhoneSized = () => Math.min(window.innerWidth, window.innerHeight) < 600

/** iPadOS reports itself as a Mac, so check for touch too. */
export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
