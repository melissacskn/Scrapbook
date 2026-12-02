import { create } from 'zustand'
import { PAGE_W } from '../model/constants'
import { createJournal, createPage, createText, orderBetween, todayISO } from '../model/factory'
import type { CoverDesign, Journal, Page, PaperType } from '../model/types'
import { DEFAULT_COVER, isKnownCover } from '../covers/designs'
import { StorageFullError, repo } from '../storage'
import { checkStorage, type StorageStatus } from '../storage/storageSafety'
import { bindHistoryRestore, pushHistory } from './history'
import { loadUserStickers } from '../stickers/registry'

export interface Toast {
  id: number
  text: string
  action?: { label: string; run: () => void }
}

interface JournalState {
  status: 'loading' | 'ready' | 'error'
  error?: string
  journal: Journal | null
  /** Live pages sorted by order (tombstones excluded) */
  pages: Page[]
  storage: StorageStatus | null
  saveError: string | null
  toast: Toast | null
  /** Ask the flip book to turn to this page (set by undo/redo, add page…) */
  focusRequest: { pageId: string; n: number } | null
}

export const useJournal = create<JournalState>(() => ({
  status: 'loading',
  journal: null,
  pages: [],
  storage: null,
  saveError: null,
  toast: null,
  focusRequest: null,
}))

const get = useJournal.getState
const set = useJournal.setState

// Tombstoned pages are kept so deletions can sync later.
const tombstones = new Map<string, Page>()

/** Front cover first, back cover last, pages in between by their fractional order. */
const rank = (p: Page) => (p.kind === 'front' ? 0 : p.kind === 'back' ? 2 : 1)
const sortPages = (pages: Page[]) =>
  [...pages].sort((a, b) => rank(a) - rank(b) || (a.order < b.order ? -1 : a.order > b.order ? 1 : 0))

export const isCover = (p?: Page) => !!p?.kind
export const contentCount = (pages: Page[]) => pages.filter((p) => !p.kind).length

export const getPage = (id: string) => get().pages.find((p) => p.id === id)

/* ------------------------------------------------------------------ */
/* Persistence: per-page debounced writes, flushed when app is hidden  */
/* ------------------------------------------------------------------ */

const pending = new Map<string, Page>()
let flushTimer: ReturnType<typeof setTimeout> | null = null

function schedulePersist(page: Page) {
  pending.set(page.id, page)
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(flush, 250)
}

export async function flush() {
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = null
  const batch = [...pending.values()]
  pending.clear()
  for (const p of batch) {
    try {
      await repo.savePage(p)
      if (get().saveError) set({ saveError: null })
    } catch (e) {
      console.error('save failed', e)
      // keep it queued so the next change / retry writes it
      if (!pending.has(p.id)) pending.set(p.id, p)
      set({
        saveError:
          e instanceof StorageFullError
            ? 'Storage is full — your last changes could not be saved. Free up some space, then tap Retry.'
            : 'Your last change could not be saved. Tap Retry.',
      })
    }
  }
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
  })
  window.addEventListener('pagehide', () => void flush())
}

/* ------------------------------------------------------------------ */
/* Core write path                                                     */
/* ------------------------------------------------------------------ */

function writePage(next: Page) {
  const pages = get().pages.filter((p) => p.id !== next.id)
  if (next.deleted) {
    tombstones.set(next.id, next)
    set({ pages: sortPages(pages) })
  } else {
    tombstones.delete(next.id)
    set({ pages: sortPages([...pages, next]) })
  }
  schedulePersist(next)
}

const bump = (p: Page, current?: Page): Page => ({
  ...p,
  rev: Math.max(p.rev, current?.rev ?? 0) + 1,
  updatedAt: Date.now(),
})

/**
 * Apply a change to a page and record ONE undo step.
 * `mutate` must return a new Page object (never mutate in place).
 */
export function commit(pageId: string, label: string, mutate: (p: Page) => Page, coalesceKey?: string) {
  const before = getPage(pageId)
  if (!before) return
  const after = bump(mutate(before), before)
  writePage(after)
  pushHistory({ label, pageId, before, after, coalesceKey })
}

/** Used by undo/redo: put a page back to an exact earlier state (or delete it). */
function restorePage(pageId: string, data: Page | null) {
  const current = getPage(pageId) ?? tombstones.get(pageId)
  if (data === null) {
    if (current && !current.deleted) writePage(bump({ ...current, deleted: true }, current))
  } else {
    writePage(bump({ ...data, deleted: false }, current))
  }
  if (data) requestFocus(pageId)
}

bindHistoryRestore((pageId, data) => restorePage(pageId, data))

export function requestFocus(pageId: string) {
  set((s) => ({ focusRequest: { pageId, n: (s.focusRequest?.n ?? 0) + 1 } }))
}

/* ------------------------------------------------------------------ */
/* Page operations                                                     */
/* ------------------------------------------------------------------ */

/** Insert a page after `index` (indexes include the covers; never goes outside them). */
export function addPageAfter(index: number, paper?: PaperType): Page {
  const { pages, journal } = get()
  let prev: Page | null = null
  for (let i = Math.min(index, pages.length - 1); i >= 0; i--)
    if (!pages[i].kind) {
      prev = pages[i]
      break
    }
  if (pages[index]?.kind === 'front') prev = null
  const afterIdx = prev ? pages.indexOf(prev) : 0
  const next = pages.slice(afterIdx + 1).find((p) => !p.kind) ?? null
  const page = createPage(
    journal!.id,
    orderBetween(prev?.order ?? null, next?.order ?? null),
    paper ?? prev?.paper ?? 'grid',
  )
  writePage(page)
  pushHistory({ label: 'Add page', pageId: page.id, before: null, after: page })
  requestFocus(page.id)
  return page
}

export function deletePage(pageId: string) {
  const before = getPage(pageId)
  if (!before || before.kind || contentCount(get().pages) <= 1) return
  const after = bump({ ...before, deleted: true }, before)
  writePage(after)
  pushHistory({ label: 'Delete page', pageId, before, after: null })
}

/** One undo step that changes several pages at once. */
export function commitMany(label: string, changes: { pageId: string; mutate: (p: Page) => Page }[]) {
  const done: { pageId: string; before: Page; after: Page }[] = []
  for (const ch of changes) {
    const before = getPage(ch.pageId)
    if (!before) continue
    const after = bump(ch.mutate(before), before)
    writePage(after)
    done.push({ pageId: ch.pageId, before, after })
  }
  if (!done.length) return
  const [first, ...rest] = done
  pushHistory({ label, ...first, more: rest })
}

/* ------------------------------------------------------------------ */
/* Book: covers                                                        */
/* ------------------------------------------------------------------ */

export const frontCover = () => get().pages.find((p) => p.kind === 'front')
export const backCover = () => get().pages.find((p) => p.kind === 'back')

/** The front cover decides the look of the whole book. */
export const useBookCover = () => useJournal((s) => s.pages.find((p) => p.kind === 'front')?.cover)

/** New artwork for both covers (one undo step). */
export function setBookCover(design: CoverDesign) {
  const ids = [frontCover()?.id, backCover()?.id].filter(Boolean) as string[]
  commitMany(
    'Change cover',
    ids.map((pageId) => ({ pageId, mutate: (p) => ({ ...p, cover: design }) })),
  )
}

function makeCover(journal: Journal, kind: 'front' | 'back'): Page {
  const p = createPage(journal.id, kind === 'front' ? '!' : '~', 'blank')
  p.kind = kind
  p.cover = DEFAULT_COVER
  p.date = ''
  p.title = kind === 'front' ? journal.title : ''
  return p
}

/* ------------------------------------------------------------------ */
/* Toasts & status                                                     */
/* ------------------------------------------------------------------ */

let toastSeq = 0
let toastTimer: ReturnType<typeof setTimeout> | null = null
export function showToast(text: string, action?: Toast['action'], ms = 4500) {
  const id = ++toastSeq
  set({ toast: { id, text, action } })
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    if (get().toast?.id === id) set({ toast: null })
  }, ms)
}
export const hideToast = () => set({ toast: null })

export async function refreshStorageStatus() {
  set({ storage: await checkStorage() })
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

function seedPages(journalId: string): Page[] {
  const a = createPage(journalId, orderBetween(null, null), 'grid')
  a.title = 'Hello, new journal'
  const hint = createText({ x: PAGE_W / 2, y: 330 })
  hint.text = 'tap a page to start decorating it'
  hint.highlight = '#ff9ec7'
  hint.width = 640
  hint.rotation = -2
  const hint2 = createText({ x: 610, y: 520 }, 'gochi')
  hint2.text = 'swipe to turn the page →'
  hint2.color = '#c41e3a'
  hint2.fontSize = 46
  hint2.width = 520
  hint2.rotation = 3
  a.elements = [hint, hint2]
  const b = createPage(journalId, orderBetween(a.order, null), 'lined')
  b.date = todayISO()
  return [a, b]
}

/** Assets created in this session are never garbage-collected (their page may not be saved yet). */
export const sessionAssets = new Set<string>()

async function collectGarbageAssets(pages: Page[]) {
  const used = new Set<string>(sessionAssets)
  for (const p of pages)
    for (const e of p.elements) {
      if (e.type === 'photo') used.add(e.assetId)
      if (e.type === 'sticker' && e.assetId) used.add(e.assetId)
    }
  // the user's sticker library keeps its images even when unused on any page
  for (const s of await loadUserStickers()) if (!s.deleted) used.add(s.assetId)
  const ids = await repo.listAssetIds()
  for (const id of ids) if (!used.has(id)) await repo.deleteAsset(id)
}

export async function initJournal() {
  try {
    await repo.init()
    let journal = (await repo.listJournals())[0]
    let pages: Page[]
    if (!journal) {
      journal = createJournal()
      await repo.saveJournal(journal)
      pages = seedPages(journal.id)
      for (const p of pages) await repo.savePage(p)
    } else {
      pages = await repo.listPages(journal.id)
    }
    for (const p of pages) if (p.deleted) tombstones.set(p.id, p)
    let live = sortPages(pages.filter((p) => !p.deleted))
    if (!contentCount(live)) {
      const p = createPage(journal.id, orderBetween(null, null))
      await repo.savePage(p)
      live = sortPages([...live, p])
    }
    // every journal has a front and a back cover (older journals get them now)
    for (const kind of ['front', 'back'] as const) {
      if (!live.some((p) => p.kind === kind)) {
        const c = makeCover(journal, kind)
        await repo.savePage(c)
        live = sortPages([...live, c])
      }
    }
    // covers from older versions (drawn designs) → the new picture covers
    for (const [i, p] of live.entries()) {
      if (p.kind && !isKnownCover(p.cover)) {
        const next = { ...p, cover: DEFAULT_COVER, rev: p.rev + 1, updatedAt: Date.now() }
        await repo.savePage(next)
        live[i] = next
      }
    }
    set({ status: 'ready', journal, pages: live })
    void collectGarbageAssets(live).catch((e) => console.warn('asset gc', e))
    void refreshStorageStatus()
  } catch (e) {
    console.error(e)
    set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
  }
}
