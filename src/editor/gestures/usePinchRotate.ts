import type Konva from 'konva'
import { useEffect, useRef, type RefObject } from 'react'
import { PAGE_W } from '../../model/constants'
import { select, useEditor } from '../../state/editorStore'
import { updateElement } from '../../state/elementOps'
import { getPage } from '../../state/journalStore'

interface Gesture {
  id: string
  node: Konva.Node
  d0: number
  a0: number
  m0: { x: number; y: number }
  x0: number
  y0: number
  r0: number
  s: number
}

/**
 * Two-finger pinch (resize) + twist (rotate) + pan on the selected element.
 * Fingers may be anywhere on the page, which makes small elements easy to
 * handle. If nothing is selected, the element under the first finger is used.
 * The whole gesture is committed as ONE undo step when the fingers lift.
 */
export function usePinchRotate(
  stageRef: RefObject<Konva.Stage | null>,
  enabled: boolean,
  pageId: string,
  onGestureStart: () => void,
) {
  const startCb = useRef(onGestureStart)
  startCb.current = onGestureStart
  useEffect(() => {
    const stage = stageRef.current
    if (!enabled || !stage) return
    const el = stage.container()
    let g: Gesture | null = null
    let locked: Konva.Node | null = null

    const toPage = (t: Touch) => {
      const r = el.getBoundingClientRect()
      const k = PAGE_W / r.width
      return { x: (t.clientX - r.left) * k, y: (t.clientY - r.top) * k }
    }
    const metrics = (ts: TouchList) => {
      const a = toPage(ts[0])
      const b = toPage(ts[1])
      return {
        d: Math.hypot(b.x - a.x, b.y - a.y),
        a: Math.atan2(b.y - a.y, b.x - a.x),
        m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        first: a,
      }
    }
    const findNode = (id: string) => stage.findOne((n: Konva.Node) => n.id() === id)

    const begin = (e: TouchEvent) => {
      const m = metrics(e.touches)
      let id = useEditor.getState().selectedId
      if (!id) {
        const r = el.getBoundingClientRect()
        const hit = stage.getIntersection({
          x: e.touches[0].clientX - r.left,
          y: e.touches[0].clientY - r.top,
        })
        const grp = hit?.findAncestor('.element', true)
        id = grp ? grp.id() : null
        if (id) select(id)
      }
      if (!id || useEditor.getState().textEditId) return
      const node = findNode(id)
      if (!node) return
      startCb.current()
      if (node.isDragging()) node.stopDrag()
      node.draggable(false)
      locked = node
      g = {
        id,
        node,
        d0: Math.max(m.d, 1),
        a0: m.a,
        m0: m.m,
        x0: node.x(),
        y0: node.y(),
        r0: node.rotation(),
        s: 1,
      }
    }

    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault()
        begin(e)
      }
    }

    const onMove = (e: TouchEvent) => {
      if (!g || e.touches.length < 2) return
      e.preventDefault()
      const m = metrics(e.touches)
      const page = getPage(pageId)
      const model = page?.elements.find((x) => x.id === g!.id)
      if (!model) return
      // clamp scale so things can't vanish or explode
      let s = m.d / g.d0
      if (model.type !== 'text') s = Math.min(2600 / model.width, Math.max(30 / model.width, s))
      else s = Math.min(420 / model.fontSize, Math.max(12 / model.fontSize, s))
      g.s = s
      g.node.scale({ x: s, y: s })
      g.node.rotation(g.r0 + ((m.a - g.a0) * 180) / Math.PI)
      g.node.position({ x: g.x0 + (m.m.x - g.m0.x), y: g.y0 + (m.m.y - g.m0.y) })
      const tr = stage.findOne('Transformer') as Konva.Transformer | undefined
      tr?.forceUpdate()
      g.node.getLayer()?.batchDraw()
    }

    const finish = () => {
      if (!g) return
      const { node, s, id } = g
      g = null
      const model = getPage(pageId)?.elements.find((x) => x.id === id)
      const x = node.x()
      const y = node.y()
      const rotation = node.rotation()
      node.scale({ x: 1, y: 1 })
      if (!model) return
      const rotated = Math.abs(rotation - model.rotation) > 0.5
      const scaled = Math.abs(s - 1) > 0.01
      const label = scaled && rotated ? 'Resize & rotate' : scaled ? 'Resize' : rotated ? 'Rotate' : 'Move'
      if (model.type !== 'text') {
        updateElement(pageId, id, { x, y, rotation, width: model.width * s, height: model.height * s }, label)
      } else {
        updateElement(pageId, id, { x, y, rotation, width: model.width * s, fontSize: model.fontSize * s }, label)
      }
    }

    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) finish()
      // keep the element pinned until every finger is up, so the remaining
      // finger doesn't suddenly start dragging it
      if (e.touches.length === 0 && locked) {
        locked.draggable(true)
        locked = null
      }
    }

    // Safari's proprietary gesture events would zoom the whole web view
    const stopGesture = (e: Event) => e.preventDefault()

    el.addEventListener('touchstart', onStart, { passive: false })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    el.addEventListener('gesturestart', stopGesture as EventListener)
    el.addEventListener('gesturechange', stopGesture as EventListener)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
      el.removeEventListener('gesturestart', stopGesture as EventListener)
      el.removeEventListener('gesturechange', stopGesture as EventListener)
    }
  }, [stageRef, enabled, pageId])
}
