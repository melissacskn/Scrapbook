import { create } from 'zustand'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type EditorPhase = 'closed' | 'opening' | 'open' | 'closing'

interface EditorState {
  phase: EditorPhase
  pageId: string | null
  /** Screen rect of the page in the flip book (for the zoom transition) */
  originRect: Rect | null
  selectedId: string | null
  /** Element whose text is being typed */
  textEditId: string | null
  headerEdit: 'title' | null
  menu: { elementId: string; x: number; y: number } | null
  sheet: 'paper' | 'font' | 'color' | 'highlight' | 'pageMenu' | 'photo' | 'stickers' | null
}

export const useEditor = create<EditorState>(() => ({
  phase: 'closed',
  pageId: null,
  originRect: null,
  selectedId: null,
  textEditId: null,
  headerEdit: null,
  menu: null,
  sheet: null,
}))

export const openEditor = (pageId: string, originRect: Rect | null) =>
  useEditor.setState({
    phase: 'opening',
    pageId,
    originRect,
    selectedId: null,
    textEditId: null,
    headerEdit: null,
    menu: null,
    sheet: null,
  })

export const select = (id: string | null) =>
  useEditor.setState((s) => ({
    selectedId: id,
    menu: null,
    sheet: s.sheet === 'paper' || s.sheet === 'pageMenu' ? null : s.sheet,
  }))

/** Planner registers how to find a page's current on-screen rect (for the zoom-out). */
let rectResolver: (pageId: string) => Rect | null = () => null
export const setPageRectResolver = (fn: (pageId: string) => Rect | null) => {
  rectResolver = fn
}
export const resolvePageRect = (pageId: string) => rectResolver(pageId)
