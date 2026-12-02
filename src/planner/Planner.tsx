import { ChevronLeft, ChevronRight, Palette, Plus, Redo2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isPhoneSized } from '../lib/native'
import { useViewport, type Viewport } from '../lib/useViewport'
import { PAGE_RATIO } from '../model/constants'
import { useSnapshots } from '../render/snapshots'
import { openEditor, setPageRectResolver, useEditor } from '../state/editorStore'
import { redo, undo, useCanUndoRedo } from '../state/history'
import { addPageAfter, contentCount, showToast, useJournal } from '../state/journalStore'
import { BookSheet } from './BookSheet'
import { IconButton } from '../ui/IconButton'
import { StorageIndicator } from '../ui/StorageIndicator'
import { FlipBook, type FlipBookApi } from './FlipBook'
import { TitleHeart } from './Ornaments'
import { SpiralBinding } from './SpiralBinding'

export const TOP_BAR = 58
export const BOTTOM_BAR = 74

/** Narrow gutter between the two pages where the spiral sits (each page gives up half). */
export const GUTTER = 18

export function computeLayout(vp: Viewport) {
  const { insets } = vp
  const phone = isPhoneSized()
  const spread = !phone && vp.w > vp.h * 1.05
  const padY = phone ? 10 : 16
  const padOuter = phone ? 10 : 18
  const padRing = spread ? 18 : phone ? 22 : 30
  const availW = vp.w - insets.left - insets.right - (phone ? 12 : 28)
  const availH = vp.h - insets.top - insets.bottom - TOP_BAR - BOTTOM_BAR - (phone ? 8 : 20)
  const gap = GUTTER / 2
  let pageW = spread
    ? Math.min((availW - padOuter * 2) / 2 - gap, (availH - padY * 2) * PAGE_RATIO)
    : Math.min(availW - padRing - padOuter - gap, (availH - padY * 2) * PAGE_RATIO)
  pageW = Math.max(120, Math.floor(pageW))
  const pageH = Math.round(pageW / PAGE_RATIO)
  return {
    spread,
    /** paper size of one page */
    pageW,
    pageH,
    /** transparent strip on the spine side of each flip page (half the gutter) */
    gap,
    padY,
    padLeft: spread ? padOuter : padRing,
    padRight: padOuter,
  }
}

export function Planner() {
  const vp = useViewport()
  const layout = useMemo(() => computeLayout(vp), [vp])
  const pages = useJournal((s) => s.pages)
  const journal = useJournal((s) => s.journal)
  const focusRequest = useJournal((s) => s.focusRequest)
  const urls = useSnapshots((s) => s.urls)
  const editorPhase = useEditor((s) => s.phase)
  const { canUndo, canRedo, undoLabel, redoLabel } = useCanUndoRedo()
  const api = useRef<FlipBookApi>(null)
  const [visible, setVisible] = useState<number[]>([0])
  const [bookOpen, setBookOpen] = useState(false)
  /** a page is turning (animation running) */
  const [turning, setTurning] = useState(false)

  // keep the same page in view when pages are added/removed (indexes shift)
  const anchorId = useRef<string | null>(null)
  const onVisibleChange = (idx: number[]) => {
    setVisible(idx)
    anchorId.current = useJournal.getState().pages[idx[0]]?.id ?? null
  }
  const anchorIdx = pages.findIndex((p) => p.id === anchorId.current)
  const startIndex = anchorIdx >= 0 ? anchorIdx : Math.min(visible[0] ?? 0, pages.length - 1)

  const front = pages.find((p) => p.kind === 'front')
  const last = pages.length - 1
  const closed =
    visible.length === 1 && pages[visible[0]]?.kind === 'front'
      ? 'front'
      : visible.length === 1 && pages[visible[0]]?.kind === 'back'
        ? 'back'
        : undefined

  // flip to a page when asked (undo/redo/add page)
  useEffect(() => {
    if (!focusRequest) return
    const idx = pages.findIndex((p) => p.id === focusRequest.pageId)
    if (idx < 0) return
    requestAnimationFrame(() => api.current?.flipTo(idx))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  // let the editor find where to zoom back to
  useEffect(() => {
    setPageRectResolver((pageId) => {
      const idx = useJournal.getState().pages.findIndex((p) => p.id === pageId)
      return idx >= 0 ? (api.current?.getPageRect(idx) ?? null) : null
    })
  }, [])

  // desktop keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useEditor.getState().phase !== 'closed') return
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return
      if (e.key === 'ArrowRight') api.current?.next()
      if (e.key === 'ArrowLeft') api.current?.prev()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const flipW = layout.pageW + layout.gap
  const bookW = layout.spread ? flipW * 2 : flipW
  // Two-page view, book closed: only one half shows the cover, so slide the
  // book to put the cover in the middle. As soon as it starts to open (or
  // finishes closing) it glides back/over.
  const shiftX =
    layout.spread && closed && !turning ? ((closed === 'front' ? -1 : 1) * (flipW + layout.gap)) / 2 : 0
  const binderW = bookW + layout.padLeft + layout.padRight
  const binderH = layout.pageH + layout.padY * 2

  // page numbers count only the inside pages (covers excluded)
  const total = contentCount(pages)
  const nums = visible.filter((i) => !pages[i]?.kind)
  const indicator =
    closed === 'front'
      ? 'Cover'
      : closed === 'back'
        ? 'Back cover'
        : nums.length > 1
          ? `${nums[0]}–${nums[1]} of ${total}`
          : nums.length
            ? `${nums[0]} of ${total}`
            : ''

  const addPage = () => {
    const after = visible[visible.length - 1] ?? last
    addPageAfter(after)
    showToast('Page added', { label: 'Undo', run: () => undo() })
  }

  return (
    <div className="sb-desk" data-editing={editorPhase !== 'closed' || undefined}>
      <header className="sb-topbar">
        <h1 className="sb-journal-title">
          {front?.title || journal?.title || 'My Journal'}
          <TitleHeart />
        </h1>
        <div className="flex items-center gap-1.5">
          <IconButton label={undoLabel ? `Undo ${undoLabel.toLowerCase()}` : 'Undo'} disabled={!canUndo} onClick={() => undo()}>
            <Undo2 size={20} />
          </IconButton>
          <IconButton label={redoLabel ? `Redo ${redoLabel.toLowerCase()}` : 'Redo'} disabled={!canRedo} onClick={() => redo()}>
            <Redo2 size={20} />
          </IconButton>
          <IconButton label="Choose cover" onClick={() => setBookOpen((o) => !o)} active={bookOpen}>
            <Palette size={20} />
          </IconButton>
          <StorageIndicator />
        </div>
      </header>

      <main className="sb-stage-area">
        <div
          className="sb-binder"
          data-spread={layout.spread || undefined}
          data-closed={closed}
          style={{ width: binderW, height: binderH }}
        >
          <div
            className="sb-book"
            style={{
              left: layout.padLeft,
              top: layout.padY,
              width: bookW,
              height: layout.pageH,
              transform: shiftX ? `translateX(${shiftX}px)` : undefined,
            }}
          >
            {layout.spread && <div className="sb-stack sb-stack-left" />}
            {layout.spread && <div className="sb-gutter-gap" style={{ left: layout.pageW, width: layout.gap * 2 }} />}
            <div className="sb-stack sb-stack-right" />
            {pages.length > 0 && (
              <FlipBook
                apiRef={api}
                pages={pages}
                urls={urls}
                pageW={layout.pageW}
                pageH={layout.pageH}
                gap={layout.gap}
                spread={layout.spread}
                startIndex={startIndex}
                onVisibleChange={onVisibleChange}
                onStateChange={(st) => setTurning(st === 'flipping')}
                onTapPage={(i, rect) => openEditor(pages[i].id, rect)}
                onTapFiller={addPage}
              />
            )}
            <SpiralBinding pageH={layout.pageH} gap={layout.gap} spineX={layout.spread ? flipW : 0} spread={layout.spread} />
          </div>
        </div>
      </main>

      <footer className="sb-bottombar">
        <div className="sb-pager">
          <IconButton label="Previous page" disabled={visible[0] === 0} onClick={() => api.current?.prev()}>
            <ChevronLeft size={22} />
          </IconButton>
          <span className="sb-page-indicator">{indicator}</span>
          <IconButton
            label="Next page"
            disabled={(visible[visible.length - 1] ?? 0) >= last}
            onClick={() => api.current?.next()}
          >
            <ChevronRight size={22} />
          </IconButton>
        </div>
        <button className="sb-chip" onClick={addPage}>
          <Plus size={18} /> Add page
        </button>
      </footer>
      {bookOpen && <BookSheet onClose={() => setBookOpen(false)} />}
    </div>
  )
}
