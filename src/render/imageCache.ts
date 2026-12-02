import { repo } from '../storage'

/**
 * Small LRU of decoded images (photos and stickers). Decoded bitmaps are big
 * (a 1400px photo ≈ 5 MB of memory) and iOS kills web views that use too much,
 * so we keep only a limited number alive.
 */
const MAX = 40
type Entry = { promise: Promise<HTMLImageElement>; img?: HTMLImageElement; url?: string; owned?: boolean }
const cache = new Map<string, Entry>()

function touch(key: string, e: Entry) {
  cache.delete(key)
  cache.set(key, e)
  while (cache.size > MAX) {
    const [oldKey, old] = cache.entries().next().value as [string, Entry]
    cache.delete(oldKey)
    if (old.url && old.owned) repo.releaseAssetUrl(old.url)
  }
}

async function decode(url: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  await img.decode().catch(
    () =>
      new Promise<void>((res, rej) => {
        if (img.complete && img.naturalWidth) return res()
        img.onload = () => res()
        img.onerror = () => rej(new Error('decode failed'))
      }),
  )
  return img
}

function load(key: string, getUrl: () => Promise<string | null>, owned: boolean) {
  const hit = cache.get(key)
  if (hit) {
    touch(key, hit)
    return hit.promise
  }
  const entry: Entry = { owned } as Entry
  entry.promise = (async () => {
    const url = await getUrl()
    if (!url) throw new Error('missing image ' + key)
    entry.url = url
    entry.img = await decode(url)
    return entry.img
  })()
  entry.promise.catch(() => cache.delete(key))
  touch(key, entry)
  return entry.promise
}

/** A stored photo / imported sticker (work variant). */
export const getAssetImage = (assetId: string) => load(assetId, () => repo.getAssetUrl(assetId, 'work'), true)

/** A bundled image (built-in sticker). */
export const getUrlImage = (url: string) => load(url, async () => url, false)

export const peekImage = (key: string): HTMLImageElement | undefined => cache.get(key)?.img
export const peekAssetImage = peekImage

/** Seed the cache with an image we just created (avoids a re-read after upload). */
export function primeAssetImage(assetId: string, img: HTMLImageElement, url?: string) {
  touch(assetId, { promise: Promise.resolve(img), img, url, owned: true })
}
