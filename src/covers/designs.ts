import type { CoverDesign } from '../model/types'

/**
 * Cover artwork = the pictures in ./images. Every file there becomes a cover:
 * "4-pink-dots.jpg" → id "pink-dots", shown 4th. Images are cut to the page
 * shape (1000 × 1414) with the spine on the left edge. The back cover shows
 * the same picture mirrored so its spine sits on the binding side.
 */
const files = import.meta.glob('./images/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

const LABELS: Record<string, string> = {
  'leopard-stars': 'Leopard & stars',
  'pink-tiles': 'Pink tiles',
  'zebra-stars': 'Zebra & stars',
  'pink-dots': 'Pink dots',
  'poodle-dots': 'Poodle',
  'disco-cowgirl': 'Disco cowgirl',
}

export interface CoverDef {
  id: CoverDesign
  label: string
  url: string
}

const titleCase = (s: string) => s.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

export const COVERS: CoverDef[] = Object.keys(files)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .map((path) => {
    const id = path.split('/').pop()!.replace(/\.\w+$/, '').replace(/^\d+-/, '')
    return { id, label: LABELS[id] ?? titleCase(id), url: files[path] }
  })

export const DEFAULT_COVER: CoverDesign = 'pink-dots'

export const isKnownCover = (id?: string) => !!id && COVERS.some((c) => c.id === id)
export const coverById = (id?: string): CoverDef =>
  COVERS.find((c) => c.id === id) ?? COVERS.find((c) => c.id === DEFAULT_COVER) ?? COVERS[0]

const loaded = new Map<string, HTMLImageElement>()
const pending = new Map<string, Promise<HTMLImageElement>>()

export function loadCover(id?: string): Promise<HTMLImageElement> {
  const def = coverById(id)
  const hit = loaded.get(def.id)
  if (hit) return Promise.resolve(hit)
  let p = pending.get(def.id)
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => {
        loaded.set(def.id, img)
        resolve(img)
      }
      img.onerror = () => {
        pending.delete(def.id)
        reject(new Error(`cover ${def.id} failed to load`))
      }
      img.src = def.url
    })
    pending.set(def.id, p)
  }
  return p
}

export const peekCover = (id?: string) => loaded.get(coverById(id).id)

/** Paint a cover into a page-sized box (the canvas is already in page units). */
export function drawCover(c: CanvasRenderingContext2D, id: string | undefined, side: 'front' | 'back', w: number, h: number) {
  const img = peekCover(id)
  c.save()
  if (!img) {
    c.fillStyle = '#d9d4d0'
    c.fillRect(0, 0, w, h)
    c.restore()
    return
  }
  if (side === 'back') {
    c.translate(w, 0)
    c.scale(-1, 1)
  }
  c.drawImage(img, 0, 0, w, h)
  c.restore()
}
