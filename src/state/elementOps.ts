import { PAGE_H, PAGE_W } from '../model/constants'
import { createPhoto, createSticker, randomTilt, uid } from '../model/factory'
import type { StickerDef } from '../stickers/registry'
import { loadStickerImage } from '../stickers/registry'
import type { Page, PageElement } from '../model/types'
import { repo, StorageFullError } from '../storage'
import { processImage } from '../storage/images'
import { requestPersistence } from '../storage/storageSafety'
import { select, useEditor } from './editorStore'
import { commit, getPage, refreshStorageStatus, sessionAssets, showToast } from './journalStore'

const mapEl = (p: Page, id: string, fn: (e: PageElement) => PageElement): Page => ({
  ...p,
  elements: p.elements.map((e) => (e.id === id ? fn(e) : e)),
})

/** Keep at least the element's center on the page. */
const clampCenter = <T extends PageElement>(e: T): T => ({
  ...e,
  x: Math.min(PAGE_W, Math.max(0, e.x)),
  y: Math.min(PAGE_H, Math.max(0, e.y)),
})

export function updateElement(
  pageId: string,
  id: string,
  patch: Partial<PageElement>,
  label = 'Edit',
  coalesceKey?: string,
) {
  commit(
    pageId,
    label,
    (p) => mapEl(p, id, (e) => clampCenter({ ...e, ...patch } as PageElement)),
    coalesceKey,
  )
}

export function addElement(pageId: string, el: PageElement, label = 'Add') {
  commit(pageId, label, (p) => ({ ...p, elements: [...p.elements, el] }))
}

export function deleteElement(pageId: string, id: string) {
  const el = getPage(pageId)?.elements.find((e) => e.id === id)
  const what = el?.type === 'photo' ? 'photo' : el?.type === 'sticker' ? 'sticker' : 'text'
  commit(pageId, `Delete ${what}`, (p) => ({
    ...p,
    elements: p.elements.filter((e) => e.id !== id),
  }))
  if (useEditor.getState().selectedId === id) select(null)
}

export function duplicateElement(pageId: string, id: string) {
  const page = getPage(pageId)
  const src = page?.elements.find((e) => e.id === id)
  if (!page || !src) return
  const copy = clampCenter({
    ...src,
    id: uid(),
    x: src.x + 36,
    y: src.y + 36,
    rotation: src.rotation + randomTilt(2),
  } as PageElement)
  const idx = page.elements.findIndex((e) => e.id === id)
  commit(pageId, 'Duplicate', (p) => {
    const els = [...p.elements]
    els.splice(idx + 1, 0, copy)
    return { ...p, elements: els }
  })
  select(copy.id)
}

export type LayerMove = 'front' | 'forward' | 'backward' | 'back'

export function moveLayer(pageId: string, id: string, move: LayerMove) {
  const page = getPage(pageId)
  if (!page) return
  const els = [...page.elements]
  const i = els.findIndex((e) => e.id === id)
  if (i < 0) return
  const to =
    move === 'front'
      ? els.length - 1
      : move === 'back'
        ? 0
        : move === 'forward'
          ? Math.min(els.length - 1, i + 1)
          : Math.max(0, i - 1)
  if (to === i) return
  const [el] = els.splice(i, 1)
  els.splice(to, 0, el)
  const label =
    move === 'front' || move === 'forward' ? 'Bring forward' : 'Send backward'
  commit(pageId, label, (p) => ({ ...p, elements: els }))
}

/** Import photos and place them on the page – one undo step for the batch. */
export async function addPhotos(pageId: string, files: Blob[]) {
  if (!files.length) return
  void requestPersistence() // user gesture: good moment to (re)ask for persistent storage
  const added: PageElement[] = []
  for (let i = 0; i < files.length; i++) {
    try {
      const { meta, blobs } = await processImage(files[i])
      sessionAssets.add(meta.id)
      await repo.putAsset(meta, blobs)
      const spread = (i - (files.length - 1) / 2) * 70
      added.push(
        createPhoto(meta.id, meta.width, meta.height, {
          x: PAGE_W / 2 + spread,
          y: PAGE_H * 0.48 + spread * 0.6,
        }),
      )
    } catch (e) {
      console.error(e)
      showToast(
        e instanceof StorageFullError
          ? 'Not enough storage to add this photo.'
          : 'That photo could not be added.',
      )
      if (e instanceof StorageFullError) break
    }
  }
  if (added.length) {
    commit(pageId, added.length > 1 ? 'Add photos' : 'Add photo', (p) => ({
      ...p,
      elements: [...p.elements, ...added],
    }))
    select(added[added.length - 1].id)
  }
  void refreshStorageStatus()
}

/** Drop a sticker on the page at a random spot, the way you'd stick one down by hand. */
export async function addSticker(pageId: string, def: StickerDef) {
  const ref = { stickerId: def.id, assetId: def.assetId }
  const img = await loadStickerImage(ref)
  // scatter in the upper part of the page (the drawer covers the bottom)
  const el = createSticker(def.id, img.naturalWidth, img.naturalHeight, {
    assetId: def.assetId,
    imported: !!def.assetId,
    at: { x: PAGE_W * (0.22 + Math.random() * 0.56), y: PAGE_H * (0.2 + Math.random() * 0.32) },
  })
  addElement(pageId, el, 'Add sticker')
  select(el.id)
}
