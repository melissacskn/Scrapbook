import { Redo2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { isIOS, isNativeApp } from '../lib/native'
import { pickFromLibrary, takePhoto } from '../lib/photos'
import { LINE_HEIGHT, TEXT_PAD, cssFont, layoutText } from '../lib/textLayout'
import { useKeyboardHeight } from '../lib/useKeyboardHeight'
import { useViewport, type Viewport } from '../lib/useViewport'
import { HEADER, PAGE_H, PAGE_RATIO, PAGE_W, fontById } from '../model/constants'
import { createText } from '../model/factory'
import type { Page, TextElement } from '../model/types'
import { snapshotNow, useSnapshots } from '../render/snapshots'
import { ensurePageResources } from '../render/resources'
import { resolvePageRect, select, useEditor, type Rect } from '../state/editorStore'
import { addElement, addPhotos, deleteElement, duplicateElement, updateElement } from '../state/elementOps'
import { redo, undo, useCanUndoRedo } from '../state/history'
import { commit, deletePage, getPage, showToast, useBookCover, useJournal } from '../state/journalStore'
import { IconButton } from '../ui/IconButton'
import { EditorDock } from './EditorDock'
import { paperStyleFor } from '../themes/themes'
import { ElementMenu } from './ElementMenu'
import { PageStage } from './PageStage'

export const EDIT_TOP = 58
export const EDIT_DOCK = 78
const ZOOM_MS = 430
const EASE = 'cubic-bezier(.2,.75,.18,1)'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Phone in landscape: toolbars move to the sides so the page gets the full height. */
export const isCompact = (vp: Viewport) => vp.h < 520 && vp.w > vp.h
const SIDE = 92

function computeTarget(vp: Viewport): Rect {
  const { insets } = vp
  const compact = isCompact(vp)
  const top = insets.top + (compact ? 8 : EDIT_TOP + 8)
  const bottom = vp.h - insets.bottom - (compact ? 8 : EDIT_DOCK + 8)
  const availH = Math.max(200, bottom - top)
  const availW = vp.w - insets.left - insets.right - (compact ? SIDE * 2 + 16 : 20)
  const width = Math.floor(Math.min(availW, availH * PAGE_RATIO))
  const height = Math.round(width / PAGE_RATIO)
  return { x: Math.round((vp.w - width) / 2), y: Math.round(top + (availH - height) / 2), width, height }
}

const toTransform = (from: Rect, to: Rect) =>
  `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width})`

/** Style for the text box that sits exactly over a text element while typing. */
function textareaStyle(el: TextElement, scale: number): CSSProperties {
  const lay = layoutText(el, ' ')
  const w = el.width * scale
  const h = lay.height * scale
  return {
    left: el.x * scale - w / 2,
    top: el.y * scale - h / 2,
    width: w,
    minHeight: h,
    font: cssFont(fontById(el.font).family, el.fontSize * scale),
    lineHeight: LINE_HEIGHT,
    padding: `0 ${TEXT_PAD}em`,
    color: el.color,
    textAlign: el.align,
    transform: `rotate(${el.rotation}deg)`,
    transformOrigin: '50% 50%',
  }
}

export function EditorOverlay() {
  const phase = useEditor((s) => s.phase)
  const pageId = useEditor((s) => s.pageId)
  if (phase === 'closed' || !pageId) return null
  return <EditorSession key={pageId} pageId={pageId} />
}

function EditorSession({ pageId }: { pageId: string }) {
  const vp = useViewport()
  const kb = useKeyboardHeight()
  const livePage = useJournal((s) => s.pages.find((p) => p.id === pageId))
  const pageCount = useJournal((s) => s.pages.filter((p) => !p.kind).length)
  const bookCover = useBookCover()
  const lastPage = useRef<Page | undefined>(livePage)
  if (livePage) lastPage.current = livePage
  const page = livePage ?? lastPage.current!
  const snapshotUrl = useSnapshots((s) => s.urls[pageId])
  const phase = useEditor((s) => s.phase)
  const textEditId = useEditor((s) => s.textEditId)
  const headerEdit = useEditor((s) => s.headerEdit)
  const selectedId = useEditor((s) => s.selectedId)
  const { canUndo, canRedo, undoLabel, redoLabel } = useCanUndoRedo(pageId)

  const target = useMemo(() => computeTarget(vp), [vp])
  const scale = target.width / PAGE_W

  const cardRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const draftRef = useRef<TextElement | null>(null)
  const [draft, setDraft] = useState<TextElement | null>(null)
  const [resourcesReady, setResourcesReady] = useState(false)
  const [stageShown, setStageShown] = useState(false)
  const closing = useRef(false)

  /* ---------- zoom in ---------- */
  useLayoutEffect(() => {
    const card = cardRef.current!
    const origin = useEditor.getState().originRect
    card.style.transition = 'none'
    if (origin) card.style.transform = toTransform(origin, target)
    else {
      card.style.transform = 'scale(0.94)'
      card.style.opacity = '0'
    }
    void card.getBoundingClientRect() // commit the start state before animating
    const raf = requestAnimationFrame(() => {
      card.style.transition = `transform ${ZOOM_MS}ms ${EASE}, opacity 220ms ease`
      card.style.transform = 'none'
      card.style.opacity = '1'
    })
    const t = setTimeout(() => {
      if (useEditor.getState().phase === 'opening') useEditor.setState({ phase: 'open' })
    }, ZOOM_MS)
    void ensurePageResources(page).then(() => setResourcesReady(true))
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // keep the card in place (no animation) when the device rotates
  useEffect(() => {
    if (useEditor.getState().phase === 'open' && cardRef.current) cardRef.current.style.transition = 'none'
  }, [target])

  // selection pointing at an element that no longer exists (undo) → clear
  useEffect(() => {
    if (selectedId && !page.elements.some((e) => e.id === selectedId) && draft?.id !== selectedId) select(null)
  }, [page.elements, selectedId, draft])

  /* ---------- text editing ---------- */
  const editingEl: TextElement | null = useMemo(() => {
    if (!textEditId) return null
    if (draft?.id === textEditId) return draft
    const el = page.elements.find((e) => e.id === textEditId)
    return el?.type === 'text' ? el : null
  }, [textEditId, draft, page.elements])

  const fitTextarea = () => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = ta.scrollHeight + 'px'
  }

  /** Must run synchronously inside the tap/click handler so iOS opens the keyboard. */
  const startTextEdit = useCallback(
    (el: TextElement) => {
      const ta = taRef.current
      if (!ta) return
      const st = textareaStyle(el, scale)
      for (const [k, v] of Object.entries(st)) {
        const css = typeof v === 'number' && k !== 'lineHeight' ? `${v}px` : String(v)
        ta.style.setProperty(k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), css)
      }
      ta.style.visibility = 'visible'
      ta.value = el.text
      ta.focus({ preventScroll: true })
      ta.setSelectionRange(ta.value.length, ta.value.length)
      fitTextarea()
      useEditor.setState({ textEditId: el.id, menu: null, sheet: null, selectedId: el.id })
    },
    [scale],
  )

  const editTextById = (id: string) => {
    const el = getPage(pageId)?.elements.find((e) => e.id === id)
    if (el?.type === 'text') startTextEdit(el)
  }

  const commitText = () => {
    const id = useEditor.getState().textEditId
    const ta = taRef.current
    if (!id || !ta) return
    const text = ta.value.replace(/\s+$/, '')
    useEditor.setState({ textEditId: null })
    const d = draftRef.current
    const el = d?.id === id ? d : (getPage(pageId)?.elements.find((e) => e.id === id) as TextElement | undefined)
    if (!el) return
    // keep the top edge where it was while the text grows / shrinks
    const topY = el.y - layoutText(el, ' ').height / 2
    const lay = layoutText({ ...el, text })
    const y = topY + lay.height / 2
    if (d?.id === id) {
      draftRef.current = null
      setDraft(null)
      if (text) {
        addElement(pageId, { ...el, text, height: lay.height, y }, 'Add text')
        select(el.id)
      } else select(null)
    } else if (!text) {
      deleteElement(pageId, el.id)
    } else if (text !== el.text) {
      updateElement(pageId, el.id, { text, height: lay.height, y }, 'Edit text')
    }
  }

  const addText = () => {
    // place new text in the visible part of the page, a little above center
    const el = createText({ x: PAGE_W / 2, y: PAGE_H * 0.4 })
    draftRef.current = el
    setDraft(el)
    startTextEdit(el)
  }

  /* ---------- header ---------- */
  const startTitleEdit = () => {
    const inp = titleRef.current
    if (!inp) return
    inp.value = getPage(pageId)?.title ?? ''
    inp.style.visibility = 'visible' // hidden inputs can't take focus
    inp.focus({ preventScroll: true })
    inp.select()
    useEditor.setState({ headerEdit: 'title', selectedId: null, menu: null, sheet: null })
  }
  const commitTitle = () => {
    const inp = titleRef.current
    useEditor.setState({ headerEdit: null })
    if (!inp) return
    const v = inp.value.trim()
    if (v !== (getPage(pageId)?.title ?? '')) commit(pageId, 'Edit title', (p) => ({ ...p, title: v }))
  }
  const startDateEdit = () => {
    const inp = dateRef.current
    if (!inp) return
    inp.value = getPage(pageId)?.date ?? ''
    // iOS opens its date wheel when the input is focused inside a tap
    if (isIOS()) {
      inp.focus({ preventScroll: true })
      return
    }
    try {
      inp.showPicker()
    } catch {
      inp.focus()
      inp.click()
    }
  }

  /* ---------- photos ---------- */
  const onPhotoSource = async (src: 'library' | 'camera') => {
    useEditor.setState({ sheet: null })
    try {
      const blobs = src === 'library' ? await pickFromLibrary() : await takePhoto()
      await addPhotos(pageId, blobs)
    } catch (e) {
      console.error(e)
      showToast(String(e).includes('denied') ? 'Allow photo access in Settings to add photos.' : 'Could not open photos.')
    }
  }

  /* ---------- close (zoom back into the planner) ---------- */
  const close = useCallback(
    async (opts?: { deleted?: boolean }) => {
      if (closing.current) return
      closing.current = true
      const active = document.activeElement as HTMLElement | null
      active?.blur?.() // commits text / title edits
      useEditor.setState({ phase: 'closing', selectedId: null, menu: null, sheet: null, textEditId: null })
      const latest = getPage(pageId)
      const snap = latest && !opts?.deleted ? snapshotNow(latest) : Promise.resolve()
      const card = cardRef.current!
      const dest = !opts?.deleted ? resolvePageRect(pageId) : null
      card.style.transition = `transform ${ZOOM_MS}ms ${EASE}, opacity 260ms ease`
      if (dest) card.style.transform = toTransform(dest, target)
      else {
        card.style.transform = 'scale(0.92)'
        card.style.opacity = '0'
      }
      await wait(ZOOM_MS)
      // the live card now sits exactly on the book page; keep it there until the
      // fresh snapshot is in the flip book so there's no flash of the old page
      await Promise.race([snap, wait(1500)])
      useEditor.setState({ phase: 'closed', pageId: null, originRect: null })
    },
    [pageId, target],
  )

  const onDeletePage = () => {
    useEditor.setState({ sheet: null })
    deletePage(pageId)
    void close({ deleted: true })
    showToast('Page deleted', { label: 'Undo', run: () => undo() }, 6000)
  }

  /* ---------- keyboard shortcuts (desktop / iPad keyboard) ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'
      const st = useEditor.getState()
      if (e.key === 'Escape') {
        if (typing) t.blur()
        else if (st.selectedId) select(null)
        else void close()
        return
      }
      if (typing) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo(pageId)
        else undo(pageId)
      } else if (mod && e.key.toLowerCase() === 'd' && st.selectedId) {
        e.preventDefault()
        duplicateElement(pageId, st.selectedId)
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && st.selectedId) {
        e.preventDefault()
        deleteElement(pageId, st.selectedId)
      } else if (e.key === 'Enter' && st.selectedId) {
        const el = getPage(pageId)?.elements.find((x) => x.id === st.selectedId)
        if (el?.type === 'text') {
          e.preventDefault()
          startTextEdit(el)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pageId, close, startTextEdit])

  /* ---------- tapping the page while typing ends typing ---------- */
  const onCardPointerDownCapture = (e: React.PointerEvent) => {
    const active = document.activeElement as HTMLElement | null
    if (active && (active === taRef.current || active === titleRef.current) && e.target !== active) {
      active.blur()
    }
  }

  /* ---------- keep the text being typed above the keyboard ---------- */
  let shift = 0
  if (kb > 0 && (editingEl || headerEdit)) {
    const elBottom = editingEl
      ? target.y + (editingEl.y + layoutText(editingEl, ' ').height / 2) * scale
      : target.y + (HEADER.title.y + HEADER.title.h) * scale
    shift = Math.max(0, elBottom + 28 - (vp.h - kb))
  }

  const taStyle = editingEl ? textareaStyle(editingEl, scale) : undefined
  const hidden = textEditId ? [textEditId] : undefined

  return (
    <div className="sb-editor" data-phase={phase} data-compact={isCompact(vp) || undefined}>
      <div className="sb-editor-backdrop" onPointerDown={() => phase === 'open' && !textEditId && void close()} />

      <header className="sb-editor-top" style={{ paddingTop: vp.insets.top }}>
        <button className="sb-chip sb-chip-primary" onClick={() => void close()}>
          Done
        </button>
        <div className="sb-editor-pageinfo">
          {page.kind === 'front' ? 'Front cover' : page.kind === 'back' ? 'Back cover' : page.title || 'Untitled page'}
        </div>
        <div className="flex items-center gap-1.5">
          <IconButton
            label={undoLabel ? `Undo ${undoLabel.toLowerCase()}` : 'Undo'}
            disabled={!canUndo}
            onClick={() => {
              ;(document.activeElement as HTMLElement | null)?.blur?.()
              undo(pageId)
            }}
          >
            <Undo2 size={20} />
          </IconButton>
          <IconButton
            label={redoLabel ? `Redo ${redoLabel.toLowerCase()}` : 'Redo'}
            disabled={!canRedo}
            onClick={() => redo(pageId)}
          >
            <Redo2 size={20} />
          </IconButton>
        </div>
      </header>

      <div className="sb-card-shift" style={{ transform: shift ? `translateY(${-shift}px)` : undefined }}>
        <div
          ref={cardRef}
          className="sb-card"
          style={{ left: target.x, top: target.y, width: target.width, height: target.height }}
          onPointerDownCapture={onCardPointerDownCapture}
        >
          {resourcesReady && (
            <PageStage
              page={page}
              widthPx={target.width}
              interactive={phase !== 'closing'}
              draft={draft}
              hiddenIds={hidden}
              hideTitle={headerEdit === 'title'}
              onReady={() => requestAnimationFrame(() => setStageShown(true))}
              onTitleTap={startTitleEdit}
              onDateTap={startDateEdit}
              onEditText={editTextById}
              onElementMenu={(id, x, y) => useEditor.setState({ menu: { elementId: id, x, y }, selectedId: id, sheet: null })}
            />
          )}
          {snapshotUrl && (
            <img
              className="sb-card-snap"
              src={snapshotUrl}
              alt=""
              draggable={false}
              style={{ opacity: stageShown ? 0 : 1 }}
            />
          )}

          {/* Always mounted so they can be focused synchronously inside a tap (iOS keyboard rule). */}
          <textarea
            ref={taRef}
            className="sb-text-input"
            style={{ ...taStyle, visibility: editingEl ? 'visible' : 'hidden' }}
            spellCheck={false}
            autoCapitalize="sentences"
            onInput={fitTextarea}
            onBlur={commitText}
            placeholder="Write something…"
            aria-label="Text"
          />
          <input
            ref={titleRef}
            className="sb-title-input"
            style={{
              left: (HEADER.title.x + 18) * scale,
              top: HEADER.title.y * scale,
              width: (HEADER.title.w - 30) * scale,
              height: HEADER.title.h * scale,
              fontSize: HEADER.fontSize * scale,
              color: paperStyleFor(bookCover).headerInk,
              visibility: headerEdit === 'title' ? 'visible' : 'hidden',
            }}
            placeholder="Add a title…"
            enterKeyHint="done"
            maxLength={80}
            onBlur={commitTitle}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            aria-label="Page title"
          />
          <input
            ref={dateRef}
            type="date"
            className="sb-date-input"
            style={{
              left: HEADER.date.x * scale,
              top: HEADER.date.y * scale,
              width: HEADER.date.w * scale,
              height: HEADER.date.h * scale,
            }}
            tabIndex={-1}
            aria-label="Page date"
            hidden={!!page.kind}
            onChange={(e) => {
              const v = e.target.value
              if (v !== getPage(pageId)?.date) commit(pageId, 'Change date', (p) => ({ ...p, date: v }))
            }}
          />
        </div>
      </div>

      <footer className="sb-editor-bottom" style={{ paddingBottom: vp.insets.bottom }}>
        <EditorDock
          page={page}
          onAddPhoto={() => fileRef.current?.click()}
          onPhotoSource={(s) => void onPhotoSource(s)}
          onAddText={addText}
          onEditText={editTextById}
          onFinishTyping={() => taRef.current?.blur()}
          onDeletePage={onDeletePage}
          canDeletePage={pageCount > 1 && !page.kind}
        />
      </footer>

      <ElementMenu page={page} onEditText={editTextById} />

      {!isNativeApp && (
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void addPhotos(pageId, files)
          }}
        />
      )}
    </div>
  )
}
