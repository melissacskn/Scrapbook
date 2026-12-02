import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { AssetBlobs, AssetMeta, AssetVariant, Journal, Page, StickerRecord } from '../model/types'
import { StorageFullError, isQuotaError, type JournalRepository } from './repository'

/**
 * File-based repository for the iOS app.
 *
 * Files live in the app's Library directory, which iOS never purges (unlike
 * WebView IndexedDB, which can be evicted under storage pressure) and which is
 * included in device backups.
 *
 *   Scrapbook/journals/<id>.json
 *   Scrapbook/pages/<id>.json
 *   Scrapbook/assets/<id>/meta.json | original.jpg | work.jpg | thumb.jpg
 *   Scrapbook/stickers/<id>.json
 */
const ROOT = 'Scrapbook'
const DIR = Directory.Library

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })

const extFor = (mime: string) => (mime === 'image/png' ? 'png' : 'jpg')

async function writeAtomic(path: string, data: string, encoding?: Encoding) {
  const tmp = `${path}.tmp`
  try {
    await Filesystem.writeFile({ path: tmp, data, directory: DIR, encoding, recursive: true })
    await Filesystem.rename({ from: tmp, to: path, directory: DIR, toDirectory: DIR })
  } catch (e) {
    if (isQuotaError(e)) throw new StorageFullError(e)
    throw e
  }
}

async function readJsonDir<T>(sub: string): Promise<T[]> {
  let names: string[] = []
  try {
    const res = await Filesystem.readdir({ path: `${ROOT}/${sub}`, directory: DIR })
    names = res.files.map((f) => f.name).filter((n) => n.endsWith('.json'))
  } catch {
    return []
  }
  const out: T[] = []
  for (const name of names) {
    try {
      const r = await Filesystem.readFile({
        path: `${ROOT}/${sub}/${name}`,
        directory: DIR,
        encoding: Encoding.UTF8,
      })
      out.push(JSON.parse(String(r.data)) as T)
    } catch (e) {
      console.warn('Skipping unreadable file', name, e)
    }
  }
  return out
}

export class NativeRepository implements JournalRepository {
  readonly kind = 'native' as const
  private mimeCache = new Map<string, string>()

  async init() {
    for (const sub of ['journals', 'pages', 'assets', 'stickers']) {
      try {
        await Filesystem.mkdir({ path: `${ROOT}/${sub}`, directory: DIR, recursive: true })
      } catch {
        /* exists */
      }
    }
  }

  listJournals() {
    return readJsonDir<Journal>('journals')
  }

  saveJournal(j: Journal) {
    return writeAtomic(`${ROOT}/journals/${j.id}.json`, JSON.stringify(j), Encoding.UTF8)
  }

  async listPages(journalId: string) {
    const all = await readJsonDir<Page>('pages')
    return all.filter((p) => p.journalId === journalId)
  }

  savePage(p: Page) {
    return writeAtomic(`${ROOT}/pages/${p.id}.json`, JSON.stringify(p), Encoding.UTF8)
  }

  async putAsset(meta: AssetMeta, blobs: AssetBlobs) {
    const base = `${ROOT}/assets/${meta.id}`
    const ext = extFor(meta.mime)
    for (const v of ['original', 'work', 'thumb'] as const) {
      await writeAtomic(`${base}/${v}.${ext}`, await blobToBase64(blobs[v]))
    }
    // meta last: an asset only "exists" once all files are written
    await writeAtomic(`${base}/meta.json`, JSON.stringify(meta), Encoding.UTF8)
    this.mimeCache.set(meta.id, meta.mime)
  }

  private async mimeOf(id: string): Promise<string | null> {
    const cached = this.mimeCache.get(id)
    if (cached) return cached
    try {
      const r = await Filesystem.readFile({
        path: `${ROOT}/assets/${id}/meta.json`,
        directory: DIR,
        encoding: Encoding.UTF8,
      })
      const meta = JSON.parse(String(r.data)) as AssetMeta
      this.mimeCache.set(id, meta.mime)
      return meta.mime
    } catch {
      return null
    }
  }

  async getAssetUrl(id: string, variant: AssetVariant) {
    const mime = await this.mimeOf(id)
    if (!mime) return null
    const { uri } = await Filesystem.getUri({
      path: `${ROOT}/assets/${id}/${variant}.${extFor(mime)}`,
      directory: DIR,
    })
    // capacitor://localhost/_capacitor_file_/... – same origin as the app, so canvas stays untainted
    return Capacitor.convertFileSrc(uri)
  }

  releaseAssetUrl() {
    /* file URLs need no release */
  }

  async listAssetIds() {
    try {
      const res = await Filesystem.readdir({ path: `${ROOT}/assets`, directory: DIR })
      return res.files.filter((f) => f.type === 'directory').map((f) => f.name)
    } catch {
      return []
    }
  }

  async deleteAsset(id: string) {
    try {
      await Filesystem.rmdir({ path: `${ROOT}/assets/${id}`, directory: DIR, recursive: true })
    } catch {
      /* already gone */
    }
    this.mimeCache.delete(id)
  }

  listStickers() {
    return readJsonDir<StickerRecord>('stickers')
  }

  saveSticker(s: StickerRecord) {
    return writeAtomic(`${ROOT}/stickers/${s.id}.json`, JSON.stringify(s), Encoding.UTF8)
  }
}
