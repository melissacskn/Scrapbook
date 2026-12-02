import Konva from 'konva'
import { ensureFonts } from '../lib/fonts'
import { HEADER, fontById } from '../model/constants'
import type { Page } from '../model/types'
import { loadCover } from '../covers/designs'
import { loadStickerImage } from '../stickers/registry'
import { getAssetImage } from './imageCache'

// Global Konva tuning for touch devices
Konva.dragDistance = 6 // finger jitter must not start a drag
Konva.hitOnDragEnabled = true // keep hit-testing during drag for two-finger gestures
Konva.releaseCanvasOnDestroy = true // free canvas memory immediately (iOS caps it)

/** Load everything a page needs before drawing it (fonts + photo bitmaps). */
export async function ensurePageResources(page: Page): Promise<void> {
  const fams = new Set<string>([HEADER.fontFamily])
  const loads: Promise<unknown>[] = []
  for (const e of page.elements) {
    if (e.type === 'text') fams.add(fontById(e.font).family)
    if (e.type === 'photo') loads.push(getAssetImage(e.assetId))
    if (e.type === 'sticker') loads.push(loadStickerImage(e))
  }
  if (page.kind) loads.push(loadCover(page.cover))
  await Promise.all([ensureFonts([...fams]), Promise.allSettled(loads)])
}
