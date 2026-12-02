import type { AssetBlobs, AssetMeta, AssetVariant, Journal, Page, StickerRecord } from '../model/types'
import { db } from './db'
import { StorageFullError, isQuotaError, type JournalRepository } from './repository'

const wrap = async <T>(fn: () => Promise<T>): Promise<T> => {
  try {
    return await fn()
  } catch (e) {
    if (isQuotaError(e)) throw new StorageFullError(e)
    throw e
  }
}

/** IndexedDB-backed repository for the browser build. */
export class WebRepository implements JournalRepository {
  readonly kind = 'web' as const

  async init() {
    await db.open()
  }

  listJournals() {
    return db.journals.toArray()
  }

  saveJournal(journal: Journal) {
    return wrap(() => db.journals.put(journal).then(() => undefined))
  }

  listPages(journalId: string) {
    return db.pages.where('journalId').equals(journalId).toArray()
  }

  savePage(page: Page) {
    return wrap(() => db.pages.put(page).then(() => undefined))
  }

  putAsset(meta: AssetMeta, blobs: AssetBlobs) {
    return wrap(() => db.assets.put({ ...meta, ...blobs }).then(() => undefined))
  }

  async getAssetUrl(id: string, variant: AssetVariant) {
    const row = await db.assets.get(id)
    if (!row) return null
    return URL.createObjectURL(row[variant])
  }

  releaseAssetUrl(url: string) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url)
  }

  async listAssetIds() {
    return (await db.assets.toCollection().primaryKeys()) as string[]
  }

  async deleteAsset(id: string) {
    await db.assets.delete(id)
  }

  listStickers() {
    return db.stickers.toArray()
  }

  saveSticker(s: StickerRecord) {
    return wrap(() => db.stickers.put(s).then(() => undefined))
  }
}
