import { Keyboard } from '@capacitor/keyboard'
import { useEffect, useState } from 'react'
import { isNativeApp } from './native'

/**
 * Height of the on-screen keyboard in CSS px.
 * - iOS app: from the Keyboard plugin (web view is NOT resized, see capacitor.config.ts)
 * - browser: derived from visualViewport
 */
export function useKeyboardHeight(): number {
  const [h, setH] = useState(0)
  useEffect(() => {
    if (isNativeApp) {
      const subs = [
        Keyboard.addListener('keyboardWillShow', (i) => setH(i.keyboardHeight)),
        Keyboard.addListener('keyboardWillHide', () => setH(0)),
      ]
      return () => {
        subs.forEach((p) => void p.then((s) => s.remove()))
      }
    }
    const vv = window.visualViewport
    if (!vv) return
    const on = () => setH(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    vv.addEventListener('resize', on)
    vv.addEventListener('scroll', on)
    return () => {
      vv.removeEventListener('resize', on)
      vv.removeEventListener('scroll', on)
    }
  }, [])
  return h
}
