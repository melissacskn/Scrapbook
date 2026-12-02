import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { Page } from '../model/types'

/**
 * Undo / redo.
 *
 * Every user action is ONE entry holding the full before/after state of the
 * page it touched (pages are small JSON; photo bytes live in assets). That
 * makes every kind of action undoable with the same code path: add, move,
 * rotate, resize, text edits, layer changes, duplicate, delete element,
 * header edits, paper changes, and adding/deleting whole pages
 * (before = null means "page didn't exist", after = null means "page deleted").
 *
 * Continuous gestures (drag, pinch, transform) only commit on release, so a
 * whole gesture is a single undo step.
 */
export interface HistoryEntry {
  label: string
  pageId: string
  before: Page | null
  after: Page | null
  /** Consecutive entries with the same key (within 1.5s) merge into one, e.g. dragging a color slider */
  coalesceKey?: string
  at?: number
  /** Extra pages changed by the same action (e.g. a new cover for front and back) */
  more?: { pageId: string; before: Page | null; after: Page | null }[]
}

const LIMIT = 200

interface HistoryState {
  undoStack: HistoryEntry[]
  redoStack: HistoryEntry[]
}

export const useHistory = create<HistoryState>(() => ({ undoStack: [], redoStack: [] }))

export function pushHistory(entry: HistoryEntry) {
  const now = Date.now()
  const top = useHistory.getState().undoStack.at(-1)
  if (entry.coalesceKey && top?.coalesceKey === entry.coalesceKey && now - (top.at ?? 0) < 1500) {
    useHistory.setState((s) => ({
      undoStack: [...s.undoStack.slice(0, -1), { ...top, after: entry.after, at: now }],
      redoStack: [],
    }))
    return
  }
  entry = { ...entry, at: now }
  useHistory.setState((s) => ({
    undoStack: [...s.undoStack, entry].slice(-LIMIT),
    redoStack: [],
  }))
}

type Restore = (pageId: string, data: Page | null, label: string) => void
let restore: Restore = () => {}
export const bindHistoryRestore = (fn: Restore) => {
  restore = fn
}

/** pageScope: when editing a page, only undo entries belonging to it. */
export function undo(pageScope?: string): HistoryEntry | null {
  const { undoStack } = useHistory.getState()
  const entry = undoStack[undoStack.length - 1]
  if (!entry || (pageScope && entry.pageId !== pageScope)) return null
  useHistory.setState((s) => ({
    undoStack: s.undoStack.slice(0, -1),
    redoStack: [...s.redoStack, entry],
  }))
  for (const m of entry.more ?? []) restore(m.pageId, m.before, entry.label)
  restore(entry.pageId, entry.before, entry.label)
  return entry
}

export function redo(pageScope?: string): HistoryEntry | null {
  const { redoStack } = useHistory.getState()
  const entry = redoStack[redoStack.length - 1]
  if (!entry || (pageScope && entry.pageId !== pageScope)) return null
  useHistory.setState((s) => ({
    redoStack: s.redoStack.slice(0, -1),
    undoStack: [...s.undoStack, entry],
  }))
  for (const m of entry.more ?? []) restore(m.pageId, m.after, entry.label)
  restore(entry.pageId, entry.after, entry.label)
  return entry
}

export function useCanUndoRedo(pageScope?: string) {
  return useHistory(
    useShallow((s) => {
    const u = s.undoStack[s.undoStack.length - 1]
    const r = s.redoStack[s.redoStack.length - 1]
    return {
      canUndo: !!u && (!pageScope || u.pageId === pageScope),
      canRedo: !!r && (!pageScope || r.pageId === pageScope),
      undoLabel: u?.label,
      redoLabel: r?.label,
    }
  }),
  )
}

export function clearHistory() {
  useHistory.setState({ undoStack: [], redoStack: [] })
}
