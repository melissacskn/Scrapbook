import type { AssetBlobs, AssetMeta, AssetVariant, Journal, Page, StickerRecord } from '../model/types'

/**
 * The single seam between the app and persistence.
 *
 * - WebRepository    → IndexedDB (browser / preview)
 * - NativeRepository → files in the iOS app container (never evicted by the OS)
 *
 * A future CloudSyncRepository can wrap either one: records already carry
 * id / updatedAt / rev / deleted tombstones, and pages use fractional ordering.
 */
export interface JournalRepository {
  readonly kind: 'web' | 'native'
  init(): Promise<void>

  listJournals(): Promise<Journal[]>
  saveJournal(journal: Journal): Promise<void>

  /** Returns all pages of the journal including tombstones. */
  listPages(journalId: string): Promise<Page[]>
  savePage(page: Page): Promise<void>

  putAsset(meta: AssetMeta, blobs: AssetBlobs): Promise<void>
  /** A URL usable as <img src> / canvas image (same-origin, never taints canvas). */
  getAssetUrl(id: string, variant: AssetVariant): Promise<string | null>
  releaseAssetUrl(url: string): void
  listAssetIds(): Promise<string[]>
  deleteAsset(id: string): Promise<void>

  /** The user's own sticker library (includes tombstones). */
  listStickers(): Promise<StickerRecord[]>
  saveSticker(s: StickerRecord): Promise<void>
}

export class StorageFullError extends Error {
  constructor(cause?: unknown) {
    super('Storage is full')
    this.name = 'StorageFullError'
    this.cause = cause
  }
}

export function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false
  const err = e as { name?: string; message?: string; inner?: { name?: string } }
  const name = err.name ?? ''
  const inner = err.inner?.name ?? ''
  const msg = (err.message ?? '').toLowerCase()
  return (
    name === 'QuotaExceededError' ||
    inner === 'QuotaExceededError' ||
    msg.includes('quota') ||
    msg.includes('no space') ||
    msg.includes('disk is full')
  )
}
