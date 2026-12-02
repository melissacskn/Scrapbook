import type { PaperType } from './types'

/** Fixed logical page size (A5 ratio). Everything is stored in these units. */
export const PAGE_W = 1000
export const PAGE_H = 1414
export const PAGE_RATIO = PAGE_W / PAGE_H

/** Width in px of the rendered page snapshots used by the flip book. */
export const SNAPSHOT_W = 1200

export const HEADER = {
  title: { x: 52, y: 44, w: 650, h: 66 },
  date: { x: 720, y: 44, w: 228, h: 66 },
  fontFamily: 'Caveat',
  fontSize: 44,
  color: '#8c2a3e',
}

/** Area used by the paper pattern (below the header). */
export const PATTERN_AREA = { x: 34, y: 136, w: PAGE_W - 68, h: PAGE_H - 136 - 40 }

export interface FontDef {
  id: string
  family: string
  label: string
  /** Visual size correction so all fonts look similar at the same fontSize */
  sizeAdjust: number
  weight?: number
}

export const FONTS: FontDef[] = [
  { id: 'caveat', family: 'Caveat', label: 'Caveat', sizeAdjust: 1 },
  { id: 'patrick', family: 'Patrick Hand', label: 'Patrick Hand', sizeAdjust: 0.85 },
  { id: 'kalam', family: 'Kalam', label: 'Kalam', sizeAdjust: 0.78 },
  { id: 'shadows', family: 'Shadows Into Light', label: 'Shadows Into Light', sizeAdjust: 0.9 },
  { id: 'reenie', family: 'Reenie Beanie', label: 'Reenie Beanie', sizeAdjust: 1.15 },
  { id: 'homemade', family: 'Homemade Apple', label: 'Homemade Apple', sizeAdjust: 0.62 },
  { id: 'gochi', family: 'Gochi Hand', label: 'Gochi Hand', sizeAdjust: 0.85 },
  { id: 'nanum', family: 'Nanum Pen Script', label: 'Nanum Pen', sizeAdjust: 1.2 },
]

export const fontById = (id: string): FontDef => FONTS.find((f) => f.id === id) ?? FONTS[0]

export const PEN_COLORS = [
  '#8c2a3e', // wine
  '#c41e3a', // cherry
  '#2b3a8c', // blue ink
  '#1f1a17', // black ink
  '#e0607e', // ballet pink
  '#c2410c', // rust
  '#2f7a4a', // green
  '#8a5a2b', // sepia
  '#ffffff', // white gel pen
]

export const HIGHLIGHT_COLORS = ['#ffe45c', '#ff9ec7', '#9be8c4', '#9fd3ff', '#c9b6ff', '#ffc078']

export const PAPERS: { id: PaperType; label: string; base: string }[] = [
  { id: 'grid', label: 'Grid', base: '#ffffff' },
  { id: 'lined', label: 'Lined', base: '#ffffff' },
  { id: 'dotted', label: 'Dotted', base: '#ffffff' },
  { id: 'blank', label: 'Blank', base: '#ffffff' },
  { id: 'kraft', label: 'Kraft', base: '#c9a679' },
]

export const paperBase = (p: PaperType) => PAPERS.find((x) => x.id === p)?.base ?? '#ffffff'

