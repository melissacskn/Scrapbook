import type Konva from 'konva'
import { useEffect, useMemo, useState } from 'react'
import { Layer, Rect, Shape } from 'react-konva'
import { HEADER, PAGE_H, PAGE_W, PATTERN_AREA, paperBase } from '../model/constants'
import { formatDate } from '../model/factory'
import type { Page } from '../model/types'
import { paperGrain } from '../textures/paper'
import { drawCover, loadCover, peekCover } from '../covers/designs'
import { useBookCover } from '../state/journalStore'
import { paperStyleFor, type PaperStyle } from '../themes/themes'

type Ctx = CanvasRenderingContext2D

function roundRect(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

function drawPattern(c: Ctx, paper: Page['paper'], st: PaperStyle) {
  const A = PATTERN_AREA
  c.save()
  if (paper === 'grid') {
    const step = 34
    c.strokeStyle = st.grid
    c.lineWidth = 1.3
    c.beginPath()
    for (let x = A.x; x <= A.x + A.w + 0.5; x += step) {
      c.moveTo(x, A.y)
      c.lineTo(x, A.y + A.h)
    }
    for (let y = A.y; y <= A.y + A.h + 0.5; y += step) {
      c.moveTo(A.x, y)
      c.lineTo(A.x + A.w, y)
    }
    c.stroke()
    // printed border slightly darker, like a real planner insert
    c.strokeStyle = st.gridBorder
    c.lineWidth = 1.8
    c.strokeRect(A.x, A.y, Math.floor(A.w / step) * step, Math.floor(A.h / step) * step)
  } else if (paper === 'lined') {
    const step = 46
    c.strokeStyle = st.lines
    c.lineWidth = 1.5
    c.beginPath()
    for (let y = A.y + step; y <= A.y + A.h; y += step) {
      c.moveTo(A.x - 34, y)
      c.lineTo(PAGE_W, y)
    }
    c.stroke()
    c.strokeStyle = st.margin
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(118, 0)
    c.lineTo(118, PAGE_H)
    c.stroke()
  } else if (paper === 'dotted') {
    const step = 34
    c.fillStyle = st.dots
    for (let x = A.x; x <= A.x + A.w + 0.5; x += step)
      for (let y = A.y; y <= A.y + A.h + 0.5; y += step) {
        c.beginPath()
        c.arc(x, y, 2, 0, Math.PI * 2)
        c.fill()
      }
  }
  c.restore()
}

function drawHeaderBox(c: Ctx, b: { x: number; y: number; w: number; h: number }, kraft: boolean, stroke: string) {
  roundRect(c, b.x, b.y, b.w, b.h, 6)
  c.fillStyle = kraft ? 'rgba(255,250,238,0.55)' : 'rgba(255,255,255,0.85)'
  c.fill()
  c.lineWidth = 1.6
  c.strokeStyle = kraft ? 'rgba(80,50,20,0.28)' : stroke
  c.stroke()
}

function drawHeaderText(
  c: Ctx,
  text: string,
  b: { x: number; y: number; w: number; h: number },
  color: string,
  align: 'left' | 'center' = 'left',
) {
  c.save()
  roundRect(c, b.x, b.y, b.w, b.h, 6)
  c.clip()
  c.font = `${HEADER.fontSize}px "${HEADER.fontFamily}", cursive`
  c.fillStyle = color
  c.textBaseline = 'middle'
  c.textAlign = align
  c.fillText(text, align === 'left' ? b.x + 18 : b.x + b.w / 2, b.y + b.h / 2 + 2)
  c.restore()
}

interface Props {
  page: Page
  interactive: boolean
  /** Hide the title text while its HTML input is shown */
  hideTitle?: boolean
  onTitleTap?: (e: Konva.KonvaEventObject<Event>) => void
  onDateTap?: (e: Konva.KonvaEventObject<Event>) => void
  onBackgroundTap?: () => void
}

/** Paper, grain, ruling and the page header – one static layer. */
export function PaperLayer({ page, interactive, hideTitle, onTitleTap, onDateTap, onBackgroundTap }: Props) {
  const kraft = page.paper === 'kraft'
  const grain = useMemo(() => (kraft ? paperGrain('kraft') : null), [kraft])
  const st = paperStyleFor(useBookCover())

  if (page.kind) {
    return <CoverLayer page={page} interactive={interactive} onBackgroundTap={onBackgroundTap} />
  }

  return (
    <Layer listening={interactive}>
      <Shape
        listening={interactive}
        width={PAGE_W}
        height={PAGE_H}
        fill="rgba(0,0,0,0)"
        onPointerDown={onBackgroundTap}
        hitFunc={(ctx, shape) => {
          ctx.beginPath()
          ctx.rect(0, 0, PAGE_W, PAGE_H)
          ctx.closePath()
          ctx.fillStrokeShape(shape)
        }}
        sceneFunc={(kctx) => {
          const c = (kctx as unknown as { _context: Ctx })._context
          c.save()
          c.fillStyle = paperBase(page.paper)
          c.fillRect(0, 0, PAGE_W, PAGE_H)
          const pat = grain && c.createPattern(grain, 'repeat')
          if (pat) {
            c.fillStyle = pat
            c.fillRect(0, 0, PAGE_W, PAGE_H)
          }
          drawPattern(c, page.paper, st)

          // kraft only: faint aging toward the edges (white pages stay clean white)
          if (kraft) {
            const edge = c.createRadialGradient(
              PAGE_W / 2,
              PAGE_H / 2,
              PAGE_H * 0.45,
              PAGE_W / 2,
              PAGE_H / 2,
              PAGE_H * 0.78,
            )
            edge.addColorStop(0, 'rgba(120,90,50,0)')
            edge.addColorStop(1, 'rgba(70,40,15,0.16)')
            c.fillStyle = edge
            c.fillRect(0, 0, PAGE_W, PAGE_H)
          }

          drawHeaderBox(c, HEADER.title, kraft, st.headerStroke)
          drawHeaderBox(c, HEADER.date, kraft, st.headerStroke)
          if (!hideTitle) {
            if (page.title) drawHeaderText(c, page.title, HEADER.title, st.headerInk)
            else if (interactive) drawHeaderText(c, 'Add a title…', HEADER.title, 'rgba(120,110,100,0.45)')
          }
          const date = formatDate(page.date)
          if (date) drawHeaderText(c, date, HEADER.date, st.headerInk, 'center')
          else if (interactive) drawHeaderText(c, 'Date', HEADER.date, 'rgba(120,110,100,0.45)', 'center')
          c.restore()
        }}
      />
      {interactive && (
        <>
          <Rect
            x={HEADER.title.x}
            y={HEADER.title.y}
            width={HEADER.title.w}
            height={HEADER.title.h}
            fill="rgba(0,0,0,0)"
            onClick={onTitleTap}
            onTap={onTitleTap}
          />
          <Rect
            x={HEADER.date.x}
            y={HEADER.date.y}
            width={HEADER.date.w}
            height={HEADER.date.h}
            fill="rgba(0,0,0,0)"
            onClick={onDateTap}
            onTap={onDateTap}
          />
        </>
      )}
    </Layer>
  )
}

/** Front / back cover: just the cover picture (stickers etc. go on top). */
function CoverLayer({ page, interactive, onBackgroundTap }: Pick<Props, 'page' | 'interactive' | 'onBackgroundTap'>) {
  // redraw once the picture has loaded (normally it is preloaded already)
  const [, setReady] = useState(0)
  useEffect(() => {
    if (peekCover(page.cover)) return
    let live = true
    loadCover(page.cover)
      .then(() => live && setReady((n) => n + 1))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [page.cover])
  return (
    <Layer listening={interactive}>
      <Shape
        width={PAGE_W}
        height={PAGE_H}
        fill="rgba(0,0,0,0)"
        onPointerDown={onBackgroundTap}
        hitFunc={(ctx, shape) => {
          ctx.beginPath()
          ctx.rect(0, 0, PAGE_W, PAGE_H)
          ctx.closePath()
          ctx.fillStrokeShape(shape)
        }}
        sceneFunc={(kctx) => {
          const c = (kctx as unknown as { _context: Ctx })._context
          drawCover(c, page.cover, page.kind!, PAGE_W, PAGE_H)
        }}
      />
    </Layer>
  )
}
