/**
 * Data model.
 *
 * All positions and sizes are in PAGE UNITS: a page is always PAGE_W x PAGE_H
 * (see constants.ts) no matter what device renders it. The renderer scales
 * page units to screen pixels, so a layout looks identical on phone, tablet,
 * desktop and in exports.
 *
 * Every persisted record carries sync metadata (id / createdAt / updatedAt /
 * rev / deleted) so a cloud sync layer can be added later without migrating.
 */

export type PaperType = 'grid' | 'lined' | 'dotted' | 'blank' | 'kraft'

export interface SyncMeta {
  id: string
  createdAt: number
  updatedAt: number
  /** Monotonic revision, incremented on every change. */
  rev: number
  /** Soft delete (tombstone) so deletions can sync. */
  deleted?: boolean
}

/** Legacy: books used to have separate themes; the cover now sets the look. */
export type ThemeId = string

/** Id of a cover picture in src/covers/images (e.g. 'pink-dots'). */
export type CoverDesign = string

export interface Journal extends SyncMeta {
  title: string
  /** Look of the binder, desk and app chrome (older journals: undefined → 'coquette') */
  theme?: ThemeId
}

/** Covers are pages too, so they can be decorated with the same tools. */
export type PageKind = 'front' | 'back'

export interface Page extends SyncMeta {
  journalId: string
  /** Fractional index: string-sortable, merge-friendly ordering. */
  order: string
  /** undefined = a normal page; 'front' / 'back' = the covers */
  kind?: PageKind
  /** Cover artwork (covers only) */
  cover?: CoverDesign
  paper: PaperType
  title: string
  /** ISO date yyyy-mm-dd, or '' */
  date: string
  /** Array order = layer order (last is on top). */
  elements: PageElement[]
}

interface BaseElement {
  id: string
  /** Center of the element, page units */
  x: number
  y: number
  width: number
  height: number
  /** Degrees, clockwise */
  rotation: number
}

/** Stage 2 adds 'polaroid' | 'taped' | 'diecut' */
export type PhotoFrame = 'print' | 'polaroid' | 'taped' | 'diecut'

export interface PhotoElement extends BaseElement {
  type: 'photo'
  assetId: string
  frame: PhotoFrame
  caption?: string
}

export type TextAlign = 'left' | 'center' | 'right'

export interface TextElement extends BaseElement {
  type: 'text'
  text: string
  font: string
  fontSize: number
  color: string
  align: TextAlign
  /** Highlighter color, or null for none */
  highlight: string | null
}

export interface StickerElement extends BaseElement {
  type: 'sticker'
  /** 'pack/name' for built-in stickers, 'user/<id>' for imported ones */
  stickerId: string
  /** Imported stickers keep their image as an asset, referenced directly */
  assetId?: string
}

export type PageElement = PhotoElement | TextElement | StickerElement

/** A sticker the user imported into their own library (cut from a sheet or photo). */
export interface StickerRecord extends SyncMeta {
  assetId: string
  name: string
  width: number
  height: number
}

export interface AssetMeta {
  id: string
  width: number
  height: number
  mime: string
  createdAt: number
}

export type AssetVariant = 'original' | 'work' | 'thumb'

export interface AssetBlobs {
  /** up to 2400px – kept for high-quality export */
  original: Blob
  /** up to 1400px – used by the editor and page snapshots */
  work: Blob
  /** up to 360px – thumbnails */
  thumb: Blob
}
