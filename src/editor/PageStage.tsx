import type Konva from 'konva'
import { useEffect, useMemo, useRef } from 'react'
import { Layer, Stage, Transformer } from 'react-konva'
import { PAGE_H, PAGE_W } from '../model/constants'
import type { Page, PageElement, TextElement } from '../model/types'
import { select, useEditor } from '../state/editorStore'
import { updateElement } from '../state/elementOps'
import { PaperLayer } from './PaperLayer'
import { useLongPress } from './gestures/useLongPress'
import { usePinchRotate } from './gestures/usePinchRotate'
import { PhotoNode } from './nodes/PhotoNode'
import { StickerNode } from './nodes/StickerNode'
import { TextNode } from './nodes/TextNode'
import type { NodeHandlers } from './nodes/types'

const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

interface Props {
  page: Page
  /** Rendered width in CSS px; height follows the page ratio */
  widthPx: number
  interactive: boolean
  /** Canvas pixel ratio (offscreen snapshot renders use 1 to save memory) */
  pixelRatio?: number
  /** A new text element that exists only while it is first being typed */
  draft?: TextElement | null
  hiddenIds?: string[]
  hideTitle?: boolean
  onReady?: (stage: Konva.Stage) => void
  onTitleTap?: () => void
  onDateTap?: () => void
  onEditText?: (id: string) => void
  onElementMenu?: (id: string, clientX: number, clientY: number) => void
}

export function PageStage(props: Props) {
  const { page, widthPx, interactive, pixelRatio, draft, hiddenIds, onReady } = props
  const stageRef = useRef<Konva.Stage>(null)
  const trRef = useRef<Konva.Transformer>(null)
  const scale = widthPx / PAGE_W
  const selectedId = useEditor((s) => (interactive ? s.selectedId : null))
  const textEditId = useEditor((s) => s.textEditId)

  const elements: PageElement[] = draft ? [...page.elements, draft] : page.elements
  const selected = elements.find((e) => e.id === selectedId)

  // ---- readiness (offscreen snapshots) ----
  useEffect(() => {
    const st = stageRef.current
    if (!st) return
    if (pixelRatio) for (const l of st.getLayers()) l.getCanvas().setPixelRatio(pixelRatio)
    onReady?.(st)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- transformer follows the selection ----
  useEffect(() => {
    const tr = trRef.current
    const st = stageRef.current
    if (!tr || !st) return
    const node = selected && !textEditId ? st.findOne((n: Konva.Node) => n.id() === selected.id) : null
    tr.nodes(node ? [node] : [])
    tr.getLayer()?.batchDraw()
  }, [selected, textEditId])

  const commit = (id: string, patch: Partial<PageElement>, label: string) =>
    updateElement(page.id, id, patch, label)

  // handlers below are cached per element; always call the latest callbacks
  const propsRef = useRef(props)
  propsRef.current = props
  const longPress = useLongPress((id, x, y) => propsRef.current.onElementMenu?.(id, x, y))
  usePinchRotate(stageRef, interactive, page.id, longPress.cancel)

  // ---- per-element pointer handlers ----
  const wasSelected = useRef(false)
  const handlersFor = useMemo(() => {
    const cache = new Map<string, NodeHandlers>()
    return (el: PageElement): NodeHandlers => {
      const hit = cache.get(el.id)
      if (hit) return hit
      const down = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
        wasSelected.current = useEditor.getState().selectedId === el.id
        if (!wasSelected.current) select(el.id)
        e.cancelBubble = true
        longPress.start(el.id, e)
      }
      const editText = () => {
        const cur = useEditor.getState()
        if (cur.selectedId === el.id) propsRef.current.onEditText?.(el.id)
      }
      const h: NodeHandlers = {
        onMouseDown: (e) => {
          if (e.evt.button !== 0) return
          down(e)
        },
        onTouchStart: (e) => down(e),
        onDragStart: (e) => {
          longPress.cancel()
          if (longPress.fired()) e.target.stopDrag()
        },
        onDragEnd: (e) => {
          const n = e.target
          commit(el.id, { x: n.x(), y: n.y() }, 'Move')
        },
        onClick: () => {
          if (wasSelected.current && !longPress.fired()) maybeEdit()
        },
        onTap: () => {
          if (wasSelected.current && !longPress.fired()) maybeEdit()
        },
        onDblClick: () => editText(),
        onDblTap: () => editText(),
        onContextMenu: (e) => {
          e.evt.preventDefault()
          select(el.id)
          propsRef.current.onElementMenu?.(el.id, e.evt.clientX, e.evt.clientY)
        },
      }
      // second tap on an already-selected text opens the keyboard
      function maybeEdit() {
        const page = useEditor.getState()
        if (page.selectedId === el.id && el.type === 'text') propsRef.current.onEditText?.(el.id)
      }
      cache.set(el.id, h)
      return h
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id])

  const isText = selected?.type === 'text'

  return (
    <Stage
      ref={stageRef}
      width={widthPx}
      height={(widthPx * PAGE_H) / PAGE_W}
      scaleX={scale}
      scaleY={scale}
      listening={interactive}
      style={{ touchAction: 'none' }}
    >
      <PaperLayer
        page={page}
        interactive={interactive}
        hideTitle={props.hideTitle}
        onTitleTap={props.onTitleTap}
        onDateTap={props.onDateTap}
        onBackgroundTap={() => {
          const st = useEditor.getState()
          if (st.sheet) useEditor.setState({ sheet: null })
          if (st.selectedId) select(null)
        }}
      />
      <Layer
        listening={interactive}
        clipX={0}
        clipY={0}
        clipWidth={PAGE_W}
        clipHeight={PAGE_H}
      >
        {elements.map((el) => {
          const hidden = hiddenIds?.includes(el.id)
          const common = {
            interactive,
            hidden,
            handlers: interactive ? handlersFor(el) : undefined,
          }
          if (el.type === 'photo')
            return <PhotoNode key={el.id} el={el} {...common} onCommit={(p, l) => commit(el.id, p, l)} />
          if (el.type === 'sticker')
            return <StickerNode key={el.id} el={el} {...common} onCommit={(p, l) => commit(el.id, p, l)} />
          return <TextNode key={el.id} el={el} {...common} onCommit={(p, l) => commit(el.id, p, l)} />
        })}
        {interactive && (
          <Transformer
            ref={trRef}
            flipEnabled={false}
            rotationSnaps={[0, 90, 180, 270]}
            rotationSnapTolerance={4}
            anchorSize={coarse ? 22 : 12}
            anchorCornerRadius={20}
            anchorStroke="#b5476a"
            anchorStrokeWidth={1.5}
            anchorFill="#fffaf3"
            borderStroke="#b5476a"
            borderStrokeWidth={1.2}
            borderDash={[6, 4]}
            rotateAnchorOffset={coarse ? 38 : 28}
            rotateAnchorCursor="grab"
            padding={6}
            keepRatio
            ignoreStroke
            enabledAnchors={
              isText
                ? ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'middle-left', 'middle-right']
                : ['top-left', 'top-right', 'bottom-left', 'bottom-right']
            }
            boundBoxFunc={(oldBox, newBox) =>
              Math.abs(newBox.width) < 24 || Math.abs(newBox.height) < 16 ? oldBox : newBox
            }
          />
        )}
      </Layer>
    </Stage>
  )
}
