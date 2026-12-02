import { Capacitor } from '@capacitor/core'
import type { AssetBlobs, AssetMeta, AssetVariant, Journal, Page, StickerRecord } from '../model/types'
import { MemoryRepository } from './memoryRepository'
import { NativeRepository } from './nativeRepository'
import type { JournalRepository } from './repository'
import { WebRepository } from './webRepository'

export const isNative = Capacitor.isNativePlatform()

/** Uses IndexedDB in the browser, and falls back to memory if the browser blocks it. */
class BrowserRepository implements JournalRepository {
  readonly kind = 'web' as const
  private inner: JournalRepository = new WebRepository()
  ephemeral = false
  async init() {
    try {
      await this.inner.init()
    } catch (e) {
      console.warn('IndexedDB unavailable, using memory only', e)
      this.inner = new MemoryRepository()
      this.ephemeral = true
    }
  }
  listJournals = () => this.inner.listJournals()
  saveJournal = (j: Journal) => this.inner.saveJournal(j)
  listPages = (id: string) => this.inner.listPages(id)
  savePage = (p: Page) => this.inner.savePage(p)
  putAsset = (m: AssetMeta, b: AssetBlobs) => this.inner.putAsset(m, b)
  getAssetUrl = (id: string, v: AssetVariant) => this.inner.getAssetUrl(id, v)
  releaseAssetUrl = (url: string) => this.inner.releaseAssetUrl(url)
  listAssetIds = () => this.inner.listAssetIds()
  deleteAsset = (id: string) => this.inner.deleteAsset(id)
  listStickers = () => this.inner.listStickers()
  saveSticker = (s: StickerRecord) => this.inner.saveSticker(s)
}

export const repo: JournalRepository & { ephemeral?: boolean } = isNative
  ? new NativeRepository()
  : new BrowserRepository()

export * from './repository'
