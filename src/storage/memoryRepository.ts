import type { AssetBlobs, AssetMeta, AssetVariant, Journal, Page, StickerRecord } from '../model/types'
import type { JournalRepository } from './repository'

/** Last-resort fallback when the browser blocks IndexedDB (e.g. some embedded previews). Nothing persists. */
export class MemoryRepository implements JournalRepository {
  readonly kind = 'web' as const
  private journals = new Map<string, Journal>()
  private pages = new Map<string, Page>()
  private assets = new Map<string, AssetMeta & AssetBlobs>()
  private stickers = new Map<string, StickerRecord>()
  async init() {}
  async listJournals() {
    return [...this.journals.values()]
  }
  async saveJournal(j: Journal) {
    this.journals.set(j.id, j)
  }
  async listPages(journalId: string) {
    return [...this.pages.values()].filter((p) => p.journalId === journalId)
  }
  async savePage(p: Page) {
    this.pages.set(p.id, p)
  }
  async putAsset(meta: AssetMeta, blobs: AssetBlobs) {
    this.assets.set(meta.id, { ...meta, ...blobs })
  }
  async getAssetUrl(id: string, variant: AssetVariant) {
    const a = this.assets.get(id)
    return a ? URL.createObjectURL(a[variant]) : null
  }
  releaseAssetUrl(url: string) {
    URL.revokeObjectURL(url)
  }
  async listAssetIds() {
    return [...this.assets.keys()]
  }
  async deleteAsset(id: string) {
    this.assets.delete(id)
  }
  async listStickers() {
    return [...this.stickers.values()]
  }
  async saveSticker(s: StickerRecord) {
    this.stickers.set(s.id, s)
  }
}
