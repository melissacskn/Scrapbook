import { uid } from '../model/factory'
import type { AssetBlobs, AssetMeta } from '../model/types'

const loadImage = (blob: Blob): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('This image format could not be read'))
    }
    img.src = url
  })

const canvasToBlob = (c: HTMLCanvasElement, type: string, q = 0.88): Promise<Blob> =>
  new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encode failed'))), type, q),
  )

function drawScaled(img: HTMLImageElement, maxSide: number): HTMLCanvasElement {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const s = Math.min(1, maxSide / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * s))
  c.height = Math.max(1, Math.round(h * s))
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c
}

const hasTransparency = (c: HTMLCanvasElement): boolean => {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true
  return false
}

/** Free canvas memory right away (important on iOS, which caps total canvas memory). */
const release = (c: HTMLCanvasElement) => {
  c.width = 0
  c.height = 0
}

/**
 * Downscale an uploaded photo into three variants. EXIF orientation is applied
 * by the browser when decoding (Safari 13.1+, Chrome 81+).
 */
export async function processImage(file: Blob): Promise<{ meta: AssetMeta; blobs: AssetBlobs }> {
  const img = await loadImage(file)
  try {
    const thumbC = drawScaled(img, 360)
    const alpha = file.type === 'image/png' && hasTransparency(thumbC)
    const mime = alpha ? 'image/png' : 'image/jpeg'
    const originalC = drawScaled(img, 2400)
    const workC = drawScaled(img, 1400)
    const blobs: AssetBlobs = {
      original: await canvasToBlob(originalC, mime, 0.9),
      work: await canvasToBlob(workC, mime, 0.86),
      thumb: await canvasToBlob(thumbC, mime, 0.8),
    }
    const meta: AssetMeta = {
      id: uid(),
      width: workC.width,
      height: workC.height,
      mime,
      createdAt: Date.now(),
    }
    ;[thumbC, originalC, workC].forEach(release)
    return { meta, blobs }
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
