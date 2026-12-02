import type Konva from 'konva'
import { useMemo, useRef } from 'react'
import { Group, Shape } from 'react-konva'
import { seeded } from '../../lib/rng'
import { TEXT_PAD, layoutText, type TextLayout } from '../../lib/textLayout'
import type { TextElement } from '../../model/types'
import { readTransform, transformLabel, type NodeProps } from './types'

type Ctx = CanvasRenderingContext2D

/** A hand-drawn marker stroke behind one line: slanted ends, wobbly edges. */
function drawHighlight(c: Ctx, x: number, top: number, w: number, lh: number, size: number, color: string, seed: string) {
  const r = seeded(seed)
  const padX = size * 0.16
  const y1 = top + lh * 0.36 + (r() - 0.5) * size * 0.06
  const y2 = top + lh * 0.92 + (r() - 0.5) * size * 0.06
  const x1 = x - padX + (r() - 0.5) * size * 0.1
  const x2 = x + w + padX + (r() - 0.5) * size * 0.1
  const slant = size * 0.12
  c.save()
  c.globalAlpha = 0.62
  c.fillStyle = color
  c.beginPath()
  c.moveTo(x1 + slant * r(), y1)
  const steps = Math.max(2, Math.round((x2 - x1) / (size * 1.4)))
  for (let i = 1; i <= steps; i++) {
    const px = x1 + ((x2 - x1) * i) / steps
    c.lineTo(px, y1 + (r() - 0.5) * size * 0.05)
  }
  c.lineTo(x2 - slant * r() * 0.5, y2)
  for (let i = steps - 1; i >= 0; i--) {
    const px = x1 + ((x2 - x1) * i) / steps
    c.lineTo(px, y2 + (r() - 0.5) * size * 0.05)
  }
  c.closePath()
  c.fill()
  // a second, thinner pass for the slightly uneven ink density of a real marker
  c.globalAlpha = 0.18
  c.fillRect(x1 + (x2 - x1) * 0.1, y1 + (y2 - y1) * 0.15, (x2 - x1) * (0.5 + r() * 0.4), (y2 - y1) * 0.5)
  c.restore()
}

export function drawText(c: Ctx, el: TextElement, layout: TextLayout, width: number, placeholder: boolean) {
  const pad = el.fontSize * TEXT_PAD
  c.save()
  c.font = layout.font
  c.textBaseline = 'middle'
  layout.lines.forEach((line, i) => {
    const top = i * layout.lineHeight
    const x =
      el.align === 'center'
        ? (width - line.width) / 2
        : el.align === 'right'
          ? width - pad - line.width
          : pad
    if (el.highlight && line.text && !placeholder)
      drawHighlight(c, x, top, line.width, layout.lineHeight, el.fontSize, el.highlight, `${el.id}-${i}`)
    c.fillStyle = placeholder ? 'rgba(120,110,100,0.45)' : el.color
    c.fillText(line.text, x, top + layout.lineHeight / 2)
  })
  c.restore()
}

export function TextNode({ el, interactive, hidden, handlers, onCommit }: NodeProps<TextElement>) {
  const groupRef = useRef<Konva.Group>(null)
  const shapeRef = useRef<Konva.Shape>(null)
  const layout = useMemo(
    () => layoutText(el, interactive ? 'Write something…' : ''),
    [el, interactive],
  )
  // live values during a side-handle resize (re-wrap instead of stretching)
  const live = useRef({ width: el.width, layout })
  live.current = { width: el.width, layout }
  const placeholder = !el.text

  const applyLive = (width: number) => {
    const g = groupRef.current
    const s = shapeRef.current
    if (!g || !s) return
    const lay = layoutText({ ...el, width }, interactive ? 'Write something…' : '')
    live.current = { width, layout: lay }
    g.width(width)
    g.height(lay.height)
    g.offsetX(width / 2)
    g.offsetY(lay.height / 2)
    s.width(width)
    s.height(lay.height)
  }

  const onTransform = (e: Konva.KonvaEventObject<Event>) => {
    const tr = e.target.getStage()?.findOne('Transformer') as Konva.Transformer | undefined
    const anchor = tr?.getActiveAnchor() ?? ''
    if (anchor === 'middle-left' || anchor === 'middle-right') {
      const g = e.target
      const w = Math.max(el.fontSize * 1.5, live.current.width * g.scaleX())
      g.scaleX(1)
      g.scaleY(1)
      applyLive(w)
    }
  }

  const onTransformEnd = (e: Konva.KonvaEventObject<Event>) => {
    const t = readTransform(e.target)
    const s = (t.sx + t.sy) / 2
    const width = live.current.width * s
    const fontSize = Math.min(420, Math.max(12, el.fontSize * s))
    const lay = layoutText({ ...el, width, fontSize })
    const changedWidth = Math.abs(width - el.width) > 0.5
    onCommit?.(
      { x: t.x, y: t.y, rotation: t.rotation, width, fontSize, height: lay.height },
      changedWidth ? 'Resize' : transformLabel(t.sx, t.sy),
    )
  }

  return (
    <Group
      ref={groupRef}
      id={el.id}
      name="element"
      x={el.x}
      y={el.y}
      width={el.width}
      height={layout.height}
      offsetX={el.width / 2}
      offsetY={layout.height / 2}
      rotation={el.rotation}
      visible={!hidden}
      draggable={interactive}
      listening={interactive}
      onTransform={onTransform}
      onTransformEnd={onTransformEnd}
      {...handlers}
    >
      <Shape
        ref={shapeRef}
        width={el.width}
        height={layout.height}
        fill="rgba(0,0,0,0)"
        perfectDrawEnabled={false}
        sceneFunc={(kctx, shape) => {
          const c = (kctx as unknown as { _context: Ctx })._context
          drawText(c, el, live.current.layout, shape.width(), placeholder)
        }}
        hitFunc={(ctx, shape) => {
          ctx.beginPath()
          ctx.rect(0, 0, shape.width(), shape.height())
          ctx.closePath()
          ctx.fillStrokeShape(shape)
        }}
      />
    </Group>
  )
}
