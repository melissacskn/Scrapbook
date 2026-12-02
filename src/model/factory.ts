import { generateKeyBetween } from 'fractional-indexing'
import { PAGE_H, PAGE_W, fontById } from './constants'
import type { Journal, Page, PaperType, PhotoElement, StickerElement, TextElement } from './types'

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)

export const todayISO = (): string => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const formatDate = (iso: string): string => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** Slightly imperfect: everything gets a small random tilt. */
export const randomTilt = (max = 4): number => Math.round((Math.random() * 2 - 1) * max * 10) / 10

const meta = () => {
  const now = Date.now()
  return { id: uid(), createdAt: now, updatedAt: now, rev: 1 }
}

export function createJournal(title = 'My Journal'): Journal {
  return { ...meta(), title }
}

export function orderBetween(a: string | null, b: string | null): string {
  return generateKeyBetween(a, b)
}

export function createPage(journalId: string, order: string, paper: PaperType = 'grid'): Page {
  return {
    ...meta(),
    journalId,
    order,
    paper,
    title: '',
    date: todayISO(),
    elements: [],
  }
}

export function createPhoto(
  assetId: string,
  imgW: number,
  imgH: number,
  at?: { x: number; y: number },
): PhotoElement {
  // Outer frame size; the white border is drawn inside it.
  const maxW = PAGE_W * 0.5
  const maxH = PAGE_H * 0.36
  const aspect = imgW / imgH
  let w = maxW
  let h = w / aspect
  if (h > maxH) {
    h = maxH
    w = h * aspect
  }
  const border = Math.min(w, h) * 0.045
  return {
    id: uid(),
    type: 'photo',
    assetId,
    frame: 'print',
    x: at?.x ?? PAGE_W / 2,
    y: at?.y ?? PAGE_H / 2,
    width: Math.round(w + border * 2),
    height: Math.round(h + border * 2),
    rotation: randomTilt(4),
  }
}

export function createText(at?: { x: number; y: number }, font = 'caveat'): TextElement {
  return {
    id: uid(),
    type: 'text',
    text: '',
    font,
    fontSize: Math.round(64 * fontById(font).sizeAdjust),
    color: '#8c2a3e',
    align: 'left',
    highlight: null,
    x: at?.x ?? PAGE_W / 2,
    y: at?.y ?? PAGE_H * 0.45,
    width: 560,
    height: 80,
    rotation: randomTilt(2),
  }
}

/**
 * Stickers keep their own proportions. Built-in art is sized from its pixel
 * size (so a tiny star stays tiny); imported stickers fit a comfortable size.
 */
export function createSticker(
  stickerId: string,
  natW: number,
  natH: number,
  opts: { assetId?: string; at?: { x: number; y: number }; imported?: boolean } = {},
): StickerElement {
  let w = opts.imported ? 0 : natW * 0.72
  let h = opts.imported ? 0 : natH * 0.72
  const longest = opts.imported ? 280 : Math.max(w, h)
  const target = Math.min(420, Math.max(80, longest))
  const k = target / Math.max(natW, natH)
  w = natW * k
  h = natH * k
  return {
    id: uid(),
    type: 'sticker',
    stickerId,
    assetId: opts.assetId,
    x: opts.at?.x ?? PAGE_W / 2,
    y: opts.at?.y ?? PAGE_H * 0.4,
    width: Math.round(w),
    height: Math.round(h),
    rotation: randomTilt(6),
  }
}
