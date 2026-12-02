import type Konva from 'konva'
import { createRoot, type Root } from 'react-dom/client'
import { create } from 'zustand'
import { PageStage } from '../editor/PageStage'
import { SNAPSHOT_W } from '../model/constants'
import type { Page } from '../model/types'
import { db } from '../storage/db'
import { useEditor } from '../state/editorStore'
import { useJournal } from '../state/journalStore'
import { ensurePageResources } from './resources'

/**
 * Page snapshots: each page rendered once to a JPEG and shown by the flip
 * book. The flip animation then only moves images (smooth even with many
 * photos), and the same images feed thumbnails/exports later.
 *
 * Rendering reuses the exact editor component (PageStage) offscreen, so a
 * snapshot always matches what you edited.
 */
interface SnapState {
  urls: Record<string, string>
  /** what each snapshot shows: `${rev}|${style}` */
  revs: Record<string, string>
}

/** Page look depends on the book's cover (ruling ink); 'w1' = white-paper style generation. */
const coverOf = (pages: Page[]) => pages.find((p) => p.kind === 'front')?.cover ?? ''
const currentTheme = () => `w1:${coverOf(useJournal.getState().pages)}`
const keyOf = (p: Page) => `${p.rev}|${currentTheme()}`
export const useSnapshots = create<SnapState>(() => ({ urls: {}, revs: {} }))

let host: HTMLDivElement | null = null
let root: Root | null = null
let seq = 0

function ensureRoot() {
  if (root) return root
  host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:10px;height:10px;overflow:hidden;pointer-events:none;'
  document.body.appendChild(host)
  root = createRoot(host)
  return root
}

export async function renderPageBlob(page: Page, width = SNAPSHOT_W, type = 'image/jpeg'): Promise<Blob> {
  await ensurePageResources(page)
  const r = ensureRoot()
  return new Promise<Blob>((resolve, reject) => {
    const onReady = (stage: Konva.Stage) => {
      stage.toBlob({
        mimeType: type,
        quality: 0.9,
        pixelRatio: 1,
        callback: (b) => {
          r.render(null)
          if (b) resolve(b)
          else reject(new Error('snapshot failed'))
        },
      })
    }
    r.render(
      <PageStage key={++seq} page={page} widthPx={width} interactive={false} pixelRatio={1} onReady={onReady} />,
    )
  })
}

function setUrl(pageId: string, key: string, blob: Blob) {
  const prev = useSnapshots.getState().urls[pageId]
  const url = URL.createObjectURL(blob)
  useSnapshots.setState((s) => ({
    urls: { ...s.urls, [pageId]: url },
    revs: { ...s.revs, [pageId]: key },
  }))
  // let the <img> swap first, then free the old one
  if (prev) setTimeout(() => URL.revokeObjectURL(prev), 2000)
}

/* ---------------- queue ---------------- */

const queue = new Map<string, Page>()
let running = false
let chain: Promise<void> = Promise.resolve()

async function renderAndStore(page: Page) {
  const theme = currentTheme()
  const blob = await renderPageBlob(page)
  setUrl(page.id, `${page.rev}|${theme}`, blob)
  void db.snapshots.put({ pageId: page.id, rev: page.rev, theme, blob }).catch(() => {})
  const latest = useJournal.getState().pages.find((p) => p.id === page.id)
  if (latest && keyOf(latest) !== `${page.rev}|${theme}`) queue.set(latest.id, latest)
}

/** Render one page right now (after the queue's current job). */
export function snapshotNow(page: Page): Promise<void> {
  queue.delete(page.id)
  chain = chain.then(() => renderAndStore(page)).catch((e) => console.warn('snapshot', e))
  return chain
}

function pump() {
  if (running) return
  running = true
  const step = () => {
    const ed = useEditor.getState()
    // render pages closest to the one the user is looking at first
    const pages = useJournal.getState().pages
    const focusIdx = Math.max(0, pages.findIndex((p) => p.id === ed.pageId))
    let best: Page | null = null
    let bestDist = Infinity
    for (const p of queue.values()) {
      if (ed.pageId === p.id && ed.phase !== 'closed') continue // editor will snapshot on close
      const d = Math.abs(pages.findIndex((x) => x.id === p.id) - focusIdx)
      if (d < bestDist) {
        best = p
        bestDist = d
      }
    }
    if (!best) {
      running = false
      return
    }
    queue.delete(best.id)
    chain = chain
      .then(() => renderAndStore(best!))
      .catch((e) => console.warn('snapshot', e))
      .then(() => {
        setTimeout(step, 16)
      })
  }
  step()
}

function enqueue(page: Page) {
  queue.set(page.id, page)
  pump()
}

export async function startSnapshotService() {
  const { pages } = useJournal.getState()
  // load cached snapshots that are still current
  const rows = await db.snapshots.bulkGet(pages.map((p) => p.id)).catch(() => [])
  for (const p of pages) {
    const row = rows.find((r) => r?.pageId === p.id)
    if (row && row.rev === p.rev && row.theme === currentTheme()) setUrl(p.id, keyOf(p), row.blob)
    else queue.set(p.id, p)
  }
  pump()

  useJournal.subscribe((s, prev) => {
    if (s.pages === prev.pages) return
    const revs = useSnapshots.getState().revs
    for (const p of s.pages) if (revs[p.id] !== keyOf(p)) enqueue(p)
  })
  useEditor.subscribe((s, prev) => {
    if (s.phase === 'closed' && prev.phase !== 'closed') pump()
  })
}
