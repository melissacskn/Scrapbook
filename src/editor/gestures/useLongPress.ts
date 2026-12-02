import type Konva from 'konva'
import { useRef } from 'react'
import { haptic } from '../../lib/native'

const DELAY = 480
const SLOP = 7 // px of finger movement allowed before it counts as a drag

/**
 * Long-press on an element → element menu. Cancelled by moving, lifting, or a
 * second finger. While the menu is up the element can't be dragged by the
 * same finger.
 */
export function useLongPress(onFire: (id: string, clientX: number, clientY: number) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const firedRef = useRef(false)
  const cleanup = useRef<(() => void) | null>(null)

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }

  const start = (id: string, e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    cancel()
    cleanup.current?.()
    firedRef.current = false
    const ev = e.evt
    if ('touches' in ev && ev.touches.length > 1) return
    const pt = 'touches' in ev ? ev.touches[0] : ev
    const x0 = pt.clientX
    const y0 = pt.clientY
    const group = e.target.findAncestor('.element', true) as Konva.Node | undefined

    const onMove = (m: PointerEvent) => {
      if (Math.hypot(m.clientX - x0, m.clientY - y0) > SLOP) cancel()
    }
    const onUp = () => {
      cancel()
      if (firedRef.current) group?.draggable(true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      cleanup.current = null
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    cleanup.current = onUp

    timer.current = setTimeout(() => {
      timer.current = null
      firedRef.current = true
      if (group?.isDragging()) group.stopDrag()
      group?.draggable(false)
      haptic()
      onFire(id, x0, y0)
    }, DELAY)
  }

  return { start, cancel, fired: () => firedRef.current }
}
