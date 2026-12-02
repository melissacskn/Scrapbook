import Dexie, { type Table } from 'dexie'
import type { AssetMeta, Journal, Page, StickerRecord } from '../model/types'

export interface AssetRow extends AssetMeta {
  original: Blob
  work: Blob
  thumb: Blob
}

export interface SnapshotRow {
  pageId: string
  rev: number
  /** theme the snapshot was rendered with (ruling colours depend on it) */
  theme?: string
  blob: Blob
}

/**
 * IndexedDB schema.
 * - journals / pages / assets: the journal itself (used by WebRepository only)
 * - snapshots: a regenerable cache of rendered page images (used on all platforms)
 */
export class ScrapbookDB extends Dexie {
  journals!: Table<Journal, string>
  pages!: Table<Page, string>
  assets!: Table<AssetRow, string>
  snapshots!: Table<SnapshotRow, string>
  stickers!: Table<StickerRecord, string>

  constructor() {
    super('scrapbook')
    this.version(1).stores({
      journals: 'id, updatedAt',
      pages: 'id, journalId, order, updatedAt',
      assets: 'id, createdAt',
      snapshots: 'pageId',
    })
    this.version(2).stores({ stickers: 'id, updatedAt' })
  }
}

export const db = new ScrapbookDB()
