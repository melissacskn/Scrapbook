import { PageFlip } from 'page-flip'
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { paperBase } from '../model/constants'
import type { Page } from '../model/types'
import type { Rect } from '../state/editorStore'

export interface FlipBookApi {
  /** index = position in `pages` (covers included, filler excluded) */
  flipTo(index: number): void
  next(): void
  prev(): void
  /** Screen rect of a page if it is currently visible */
  getPageRect(index: number): Rect | null
  visibleIndexes(): number[]
}

interface Props {
  /** front cover, pages…, back cover */
  pages: Page[]
  urls: Record<string, string>
  /** paper size of one page */
  pageW: number
  pageH: number
  /** transparent strip on the spine side of each page = half the gutter */
  gap: number
  spread: boolean
  startIndex: number
  onVisibleChange: (pageIndexes: number[]) => void
  /** StPageFlip state: 'read' | 'user_fold' | 'fold_corner' | 'flipping' */
  onStateChange?: (state: string) => void
  onTapPage: (index: number, rect: Rect) => void
  onTapFiller: () => void
  apiRef: Ref<FlipBookApi>
}

const TAP_SLOP = 10
const TAP_MS = 550

type Item = { kind: 'page'; page: Page; pageIndex: number } | { kind: 'filler' }

/**
 * Book layout (StPageFlip with hard covers):
 *   landscape: [front]  [1 2]  [3 4] … [n filler?]  [back]
 *   portrait:  one page at a time
 * In landscape a blank "add a page" sheet is slipped in before the back cover
 * when needed, so the back cover always closes the book on its own.
 */
function buildItems(pages: Page[], spread: boolean): Item[] {
  const items: Item[] = pages.map((page, pageIndex) => ({ kind: 'page', page, pageIndex }))
  const content = pages.filter((p) => !p.kind).length
  const hasBack = pages[pages.length - 1]?.kind === 'back'
  if (spread && hasBack && content % 2 === 1) items.splice(items.length - 1, 0, { kind: 'filler' })
  return items
}

/** Book indexes visible together with `bookIndex` (StPageFlip spreads with showCover). */
function spreadOf(bookIndex: number, count: number, spread: boolean): number[] {
  if (!spread) return [bookIndex]
  if (bookIndex <= 0) return [0]
  const start = bookIndex % 2 === 1 ? bookIndex : bookIndex - 1
  return [start, start + 1].filter((i) => i < count)
}

export function FlipBook(props: Props) {
  const { pages, pageW, pageH, gap, spread } = props
  /** a flip page = the paper plus its half of the gutter */
  const flipW = pageW + gap
  const outerRef = useRef<HTMLDivElement>(null)
  const flipRef = useRef<PageFlip | null>(null)
  const imgs = useRef(new Map<string, HTMLImageElement>())
  const latest = useRef(props)
  latest.current = props

  const items = useMemo(() => buildItems(pages, spread), [pages, spread])
  const itemsRef = useRef(items)
  itemsRef.current = items
  const idsKey = items.map((it) => (it.kind === 'page' ? it.page.id + (it.page.kind ?? '') : 'filler')).join('|')

  const toBook = (pageIndex: number) => itemsRef.current.findIndex((it) => it.kind === 'page' && it.pageIndex === pageIndex)
  const visibleBook = (): number[] => {
    const pf = flipRef.current
    if (!pf) return []
    return spreadOf(pf.getCurrentPageIndex(), itemsRef.current.length, spread)
  }
  const visiblePages = (): number[] =>
    visibleBook()
      .map((b) => itemsRef.current[b])
      .flatMap((it) => (it?.kind === 'page' ? [it.pageIndex] : []))
  /** which half of the spread a book index sits on */
  const sideOf = (bookIndex: number) => (!spread || bookIndex === 0 || bookIndex % 2 === 0 ? 'right' : 'left')

  // ---- build / rebuild StPageFlip ----
  useEffect(() => {
    const outer = outerRef.current
    if (!outer) return
    const host = document.createElement('div')
    host.className = 'sb-flip-host'
    outer.appendChild(host)
    imgs.current.clear()

    const els: HTMLElement[] = itemsRef.current.map((it, bi) => {
      const el = document.createElement('div')
      el.className = 'sb-page'
      el.dataset.side = sideOf(bi)
      // the visible paper; the rest of the flip page is the (transparent) gutter
      const sheet = div('sb-leaf')
      el.appendChild(sheet)
      if (it.kind === 'filler') {
        el.classList.add('sb-filler')
        el.style.setProperty('--paper', '#ffffff')
        sheet.innerHTML = '<div class="sb-filler-label"><span>+</span>Add a page</div>'
        sheet.appendChild(div('sb-gutter'))
        return el
      }
      const p = it.page
      el.dataset.paper = p.paper
      if (p.kind) {
        el.dataset.kind = p.kind
        el.dataset.density = 'hard'
      }
      el.style.setProperty('--paper', p.kind ? '#d9a5b3' : paperBase(p.paper))
      const img = document.createElement('img')
      img.className = 'sb-snap'
      img.alt = ''
      img.draggable = false
      img.decoding = 'async'
      const url = latest.current.urls[p.id]
      if (url) img.src = url
      else img.style.opacity = '0'
      img.onload = () => (img.style.opacity = '1')
      sheet.appendChild(img)
      if (!p.kind) sheet.appendChild(div('sb-gutter'))
      imgs.current.set(p.id, img)
      return el
    })

    const start = Math.max(0, Math.min(toBook(latest.current.startIndex), els.length - 1))
    const pf = new PageFlip(host, {
      width: flipW,
      height: pageH,
      size: 'fixed',
      autoSize: false,
      usePortrait: true,
      showCover: true,
      drawShadow: true,
      maxShadowOpacity: 0.4,
      flippingTime: 750,
      mobileScrollSupport: false,
      swipeDistance: 24,
      showPageCorners: !matchMedia('(pointer: coarse)').matches,
      disableFlipByClick: true,
      startPage: start,
    })
    pf.loadFromHTML(els)
    allowProgrammaticFlips(pf)
    pf.on('flip', () => latest.current.onVisibleChange(visiblePages()))
    pf.on('changeState', (e) => latest.current.onStateChange?.(String(e.data)))
    flipRef.current = pf
    latest.current.onVisibleChange(visiblePages())
    return () => {
      flipRef.current = null
      try {
        pf.destroy()
      } catch {
        host.remove()
      }
    }
    // startIndex is only read on (re)build
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, flipW, pageH, spread])

  // ---- swap snapshot images in place (no rebuild) ----
  useEffect(() => {
    for (const p of pages) {
      const img = imgs.current.get(p.id)
      const url = props.urls[p.id]
      img?.closest<HTMLElement>('.sb-page')?.style.setProperty('--paper', p.kind ? '#d9a5b3' : paperBase(p.paper))
      if (img && url && img.src !== url) img.src = url
    }
  }, [props.urls, pages])

  const getPageRect = (index: number): Rect | null => {
    const outer = outerRef.current
    const b = toBook(index)
    if (!outer || b < 0 || !visibleBook().includes(b)) return null
    const r = outer.getBoundingClientRect()
    const side = sideOf(b)
    const x = r.left + (spread && side === 'right' ? flipW : 0) + (side === 'right' ? gap : 0)
    return { x, y: r.top, width: pageW, height: pageH }
  }

  useImperativeHandle(props.apiRef, () => ({
    flipTo(index: number) {
      const pf = flipRef.current
      const b = toBook(index)
      if (!pf || b < 0 || visibleBook().includes(b)) return
      const cur = pf.getCurrentPageIndex()
      if (Math.abs(b - cur) <= (spread ? 3 : 1)) pf.flip(b)
      else pf.turnToPage(b)
      latest.current.onVisibleChange(spreadOf(b, itemsRef.current.length, spread).flatMap((x) => {
        const it = itemsRef.current[x]
        return it?.kind === 'page' ? [it.pageIndex] : []
      }))
    },
    next: () => flipRef.current?.flipNext(),
    prev: () => flipRef.current?.flipPrev(),
    getPageRect,
    visibleIndexes: visiblePages,
  }))

  // ---- tap (not swipe) on a page → open the editor ----
  useEffect(() => {
    const outer = outerRef.current
    if (!outer) return
    let down: { x: number; y: number; t: number; id: number } | null = null
    let multi = false
    const onDown = (e: PointerEvent) => {
      if (down) multi = true
      down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }
    }
    const onUp = (e: PointerEvent) => {
      const d = down
      down = null
      if (!d || d.id !== e.pointerId) return
      if (multi) {
        multi = false
        return
      }
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_SLOP || performance.now() - d.t > TAP_MS) return
      const pf = flipRef.current
      if (!pf || pf.getState() !== 'read') return
      const r = outer.getBoundingClientRect()
      const half = spread && e.clientX - r.left > flipW ? 'right' : spread ? 'left' : 'right'
      const b = visibleBook().find((x) => sideOf(x) === half)
      if (b === undefined) return
      // let a mouse corner-click flip settle, then make sure we're still reading
      setTimeout(() => {
        if (flipRef.current?.getState() !== 'read') return
        const it = itemsRef.current[b]
        if (!it) return
        if (it.kind === 'filler') {
          latest.current.onTapFiller()
          return
        }
        const rect = getPageRect(it.pageIndex)
        if (rect) latest.current.onTapPage(it.pageIndex, rect)
      }, 40)
    }
    const onCancel = () => {
      down = null
      multi = false
    }
    outer.addEventListener('pointerdown', onDown)
    outer.addEventListener('pointerup', onUp)
    outer.addEventListener('pointercancel', onCancel)
    return () => {
      outer.removeEventListener('pointerdown', onDown)
      outer.removeEventListener('pointerup', onUp)
      outer.removeEventListener('pointercancel', onCancel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spread, flipW, gap, idsKey])

  return (
    <div
      ref={outerRef}
      className="sb-flip-outer"
      style={{ width: spread ? flipW * 2 : flipW, height: pageH, ['--gap' as string]: `${gap}px` }}
    />
  )
}

const div = (cls: string) => {
  const d = document.createElement('div')
  d.className = cls
  return d
}

/**
 * We set disableFlipByClick so a mouse click on a page opens the editor
 * instead of turning it. StPageFlip applies that check to its own
 * flipNext/flipPrev too, which breaks swipe-back in portrait mode (its
 * synthetic "click" lands off-page). Lift the check for those calls.
 */
function allowProgrammaticFlips(pf: PageFlip) {
  const ctrl = (pf as unknown as { getFlipController(): Record<string, (...a: unknown[]) => void> }).getFlipController()
  const settings = (pf as unknown as { getSettings(): { disableFlipByClick: boolean } }).getSettings()
  for (const name of ['flipNext', 'flipPrev']) {
    const orig = ctrl[name].bind(ctrl)
    ctrl[name] = (...args: unknown[]) => {
      settings.disableFlipByClick = false
      try {
        orig(...args)
      } finally {
        settings.disableFlipByClick = true
      }
    }
  }
}

