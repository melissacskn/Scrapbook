/**
 * Cut individual stickers out of a sticker-sheet photo or screenshot.
 *
 * 1. Find "ink": pixels that differ from the sheet's background colour
 *    (or, for PNGs that are already transparent, pixels with alpha).
 * 2. Join each sticker's own bits, fill holes.
 * 3. Split stickers that touch: erode to find one core per sticker, grow the
 *    cores back (geodesic watershed), re-attach small pieces to their owner.
 * 4. Crop each sticker, keeping the white die-cut rim printed around it.
 *
 * Works well for stickers with some space between them; the import screen
 * lets you untick anything that didn't come out right.
 */

const MAX_DIM = 2000

export interface Cutout {
  canvas: HTMLCanvasElement
  x: number
  y: number
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('This image could not be read'))
    }
    img.src = url
  })
}

/** Square dilation, separable sliding window: O(pixels) regardless of radius. */
function dilate(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return src
  const tmp = new Uint8Array(src.length)
  const out = new Uint8Array(src.length)
  for (let y = 0; y < h; y++) {
    const row = y * w
    let count = 0
    for (let x = 0; x < Math.min(r, w); x++) count += src[row + x]
    for (let x = 0; x < w; x++) {
      if (x + r < w) count += src[row + x + r]
      if (x - r - 1 >= 0) count -= src[row + x - r - 1]
      tmp[row + x] = count > 0 ? 1 : 0
    }
  }
  for (let x = 0; x < w; x++) {
    let count = 0
    for (let y = 0; y < Math.min(r, h); y++) count += tmp[y * w + x]
    for (let y = 0; y < h; y++) {
      if (y + r < h) count += tmp[(y + r) * w + x]
      if (y - r - 1 >= 0) count -= tmp[(y - r - 1) * w + x]
      out[y * w + x] = count > 0 ? 1 : 0
    }
  }
  return out
}

/** Everything not reachable from the image border through background becomes part of the mask. */
function fillHoles(mask: Uint8Array, w: number, h: number) {
  const outside = new Uint8Array(mask.length)
  const stack = new Int32Array(mask.length)
  let sp = 0
  const push = (i: number) => {
    if (!mask[i] && !outside[i]) {
      outside[i] = 1
      stack[sp++] = i
    }
  }
  for (let x = 0; x < w; x++) {
    push(x)
    push((h - 1) * w + x)
  }
  for (let y = 0; y < h; y++) {
    push(y * w)
    push(y * w + w - 1)
  }
  while (sp) {
    const i = stack[--sp]
    const x = i % w
    if (x > 0) push(i - 1)
    if (x < w - 1) push(i + 1)
    if (i >= w) push(i - w)
    if (i < mask.length - w) push(i + w)
  }
  for (let i = 0; i < mask.length; i++) mask[i] = outside[i] ? 0 : 1
}

interface Blob2 {
  minX: number
  minY: number
  maxX: number
  maxY: number
  area: number
  label: number
}

function label(mask: Uint8Array, w: number, h: number): { labels: Int32Array; blobs: Blob2[] } {
  const labels = new Int32Array(mask.length)
  const stack = new Int32Array(mask.length)
  const blobs: Blob2[] = []
  let next = 1
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue
    const b: Blob2 = { minX: w, minY: h, maxX: 0, maxY: 0, area: 0, label: next }
    let sp = 0
    stack[sp++] = start
    labels[start] = next
    while (sp) {
      const i = stack[--sp]
      const x = i % w
      const y = (i - x) / w
      b.area++
      if (x < b.minX) b.minX = x
      if (x > b.maxX) b.maxX = x
      if (y < b.minY) b.minY = y
      if (y > b.maxY) b.maxY = y
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]
      for (const j of nb) {
        if (j >= 0 && mask[j] && !labels[j]) {
          labels[j] = next
          stack[sp++] = j
        }
      }
    }
    blobs.push(b)
    next++
  }
  return { labels, blobs }
}

function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b)
  return s[s.length >> 1] ?? 255
}

export async function cutOutStickers(file: Blob): Promise<Cutout[]> {
  const img = await loadImage(file)
  try {
    const scale = Math.min(1, MAX_DIM / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))
    const src = document.createElement('canvas')
    src.width = w
    src.height = h
    const sctx = src.getContext('2d', { willReadFrequently: true })!
    sctx.drawImage(img, 0, 0, w, h)
    const data = sctx.getImageData(0, 0, w, h).data
    const N = w * h

    // transparent PNG?
    let transparent = 0
    for (let i = 3; i < data.length; i += 4 * 7) if (data[i] < 200) transparent++
    const alphaMode = transparent > N / 7 / 50

    let ink: Uint8Array = new Uint8Array(N)
    if (alphaMode) {
      for (let i = 0; i < N; i++) ink[i] = data[i * 4 + 3] > 40 ? 1 : 0
    } else {
      const rs: number[] = []
      const gs: number[] = []
      const bs: number[] = []
      const sample = (x: number, y: number) => {
        const k = (y * w + x) * 4
        rs.push(data[k])
        gs.push(data[k + 1])
        bs.push(data[k + 2])
      }
      const step = Math.max(1, Math.floor(Math.min(w, h) / 200))
      for (let x = 0; x < w; x += step) {
        sample(x, 0)
        sample(x, h - 1)
      }
      for (let y = 0; y < h; y += step) {
        sample(0, y)
        sample(w - 1, y)
      }
      const br = median(rs)
      const bg = median(gs)
      const bb = median(bs)
      for (let i = 0; i < N; i++) {
        const k = i * 4
        const d = Math.max(Math.abs(data[k] - br), Math.abs(data[k + 1] - bg), Math.abs(data[k + 2] - bb))
        ink[i] = d > 40 ? 1 : 0
      }
    }

    // drop single-pixel noise before growing
    {
      const { labels, blobs } = label(ink, w, h)
      const tiny = new Set(blobs.filter((b) => b.area < 6).map((b) => b.label))
      if (tiny.size) for (let i = 0; i < N; i++) if (ink[i] && tiny.has(labels[i])) ink[i] = 0
    }

    const maxDim = Math.max(w, h)
    // 1. join each sticker's own bits (letters, stems) a little
    const g = dilate(ink, w, h, alphaMode ? 1 : 2)
    fillHoles(g, w, h)

    // 2. stickers on a busy sheet often touch: shrink everything to find each
    //    sticker's "core", then grow the cores back out inside the mask
    const E = Math.max(3, Math.round(maxDim * 0.0045))
    const inv = new Uint8Array(N)
    for (let i = 0; i < N; i++) inv[i] = g[i] ? 0 : 1
    const eroded = dilate(inv, w, h, E)
    for (let i = 0; i < N; i++) eroded[i] = eroded[i] ? 0 : 1
    const cores = label(eroded, w, h)
    const lab = new Int32Array(N)
    const queue = new Int32Array(N)
    let qh = 0
    let qt = 0
    const minCore = N * 0.0003
    for (const c of cores.blobs) {
      if (c.area < minCore) continue
      for (let y = c.minY; y <= c.maxY; y++)
        for (let x = c.minX; x <= c.maxX; x++) {
          const i = y * w + x
          if (cores.labels[i] === c.label) {
            lab[i] = c.label
            queue[qt++] = i
          }
        }
    }
    while (qh < qt) {
      const i = queue[qh++]
      const x = i % w
      const l = lab[i]
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < N - w ? i + w : -1]
      for (const j of nb) {
        if (j >= 0 && g[j] && !lab[j]) {
          lab[j] = l
          queue[qt++] = j
        }
      }
    }
    // pieces with no core (thin doodles, small text) keep their own label
    {
      const rest = new Uint8Array(N)
      for (let i = 0; i < N; i++) rest[i] = g[i] && !lab[i] ? 1 : 0
      const r = label(rest, w, h)
      const off = cores.blobs.length + 1
      for (let i = 0; i < N; i++) if (r.labels[i]) lab[i] = r.labels[i] + off
    }

    // 3. a small piece touching a much bigger one (e.g. a glass's foot cut off
    //    at a thin stem) belongs to it
    const area = new Map<number, number>()
    const border = new Map<number, Map<number, number>>()
    const addB = (a: number, b: number) => {
      let m = border.get(a)
      if (!m) border.set(a, (m = new Map()))
      m.set(b, (m.get(b) ?? 0) + 1)
    }
    for (let i = 0; i < N; i++) {
      const a = lab[i]
      if (!a) continue
      area.set(a, (area.get(a) ?? 0) + 1)
      const x = i % w
      if (x < w - 1) {
        const b = lab[i + 1]
        if (b && b !== a) {
          addB(a, b)
          addB(b, a)
        }
      }
      if (i < N - w) {
        const b = lab[i + w]
        if (b && b !== a) {
          addB(a, b)
          addB(b, a)
        }
      }
    }
    const parent = new Map<number, number>()
    const find = (a: number): number => {
      let r = a
      while (parent.has(r)) r = parent.get(r)!
      return r
    }
    for (const a of [...area.keys()].sort((p, q) => area.get(p)! - area.get(q)!)) {
      const m = border.get(a)
      if (!m) continue
      let best = 0
      let bestLen = 0
      for (const [b, len] of m) if (len > bestLen) [best, bestLen] = [b, len]
      const rb = find(best)
      const ra = find(a)
      if (ra !== rb && bestLen >= 2 && area.get(a)! < 0.35 * (area.get(rb) ?? area.get(best)!)) {
        parent.set(ra, rb)
        area.set(rb, (area.get(rb) ?? 0) + area.get(ra)!)
      }
    }
    if (parent.size) for (let i = 0; i < N; i++) if (lab[i]) lab[i] = find(lab[i])

    // 4. bounding boxes per final sticker
    const boxes = new Map<number, Blob2>()
    for (let i = 0; i < N; i++) {
      const l = lab[i]
      if (!l) continue
      const x = i % w
      const y = (i - x) / w
      let b = boxes.get(l)
      if (!b) boxes.set(l, (b = { minX: x, minY: y, maxX: x, maxY: y, area: 0, label: l }))
      b.area++
      if (x < b.minX) b.minX = x
      if (x > b.maxX) b.maxX = x
      if (y < b.minY) b.minY = y
      if (y > b.maxY) b.maxY = y
    }
    const minArea = N * 0.0006
    const keep = [...boxes.values()].filter((b) => b.area >= minArea && b.area < N * 0.95)
    const rowH = maxDim * 0.06
    keep.sort((a, b) => Math.round(a.minY / rowH) - Math.round(b.minY / rowH) || a.minX - b.minX)

    // 5. crop each sticker; grow it a few px into the background only, which
    //    brings back the white die-cut rim printed around it
    const rim = alphaMode ? 0 : Math.max(2, Math.round(maxDim * 0.0022))
    const out: Cutout[] = []
    for (const b of keep.slice(0, 150)) {
      const pad = rim + 2
      const x0 = Math.max(0, b.minX - pad)
      const y0 = Math.max(0, b.minY - pad)
      const x1 = Math.min(w - 1, b.maxX + pad)
      const y1 = Math.min(h - 1, b.maxY + pad)
      const cw = x1 - x0 + 1
      const ch = y1 - y0 + 1
      const local = new Uint8Array(cw * ch)
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) local[y * cw + x] = lab[(y0 + y) * w + x0 + x] === b.label ? 1 : 0
      const grown = dilate(local, cw, ch, rim)
      for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++) {
          const li = y * cw + x
          if (grown[li] && !local[li] && g[(y0 + y) * w + x0 + x]) grown[li] = 0
        }
      const c = document.createElement('canvas')
      c.width = cw
      c.height = ch
      const ctx = c.getContext('2d')!
      const id = ctx.createImageData(cw, ch)
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          // 3×3 average of the mask → soft, anti-aliased edge
          let a = 0
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const sx = x + dx
              const sy = y + dy
              if (sx >= 0 && sy >= 0 && sx < cw && sy < ch && grown[sy * cw + sx]) a++
            }
          if (!a) continue
          const k = ((y0 + y) * w + x0 + x) * 4
          const o = (y * cw + x) * 4
          id.data[o] = data[k]
          id.data[o + 1] = data[k + 1]
          id.data[o + 2] = data[k + 2]
          id.data[o + 3] = Math.round((a / 9) * (alphaMode ? data[k + 3] : 255))
        }
      }
      ctx.putImageData(id, 0, 0)
      out.push({ canvas: c, x: x0, y: y0 })
    }
    src.width = 0
    src.height = 0
    return out
  } finally {
    URL.revokeObjectURL(img.src)
  }
}

export const canvasToPng = (c: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/png'))
