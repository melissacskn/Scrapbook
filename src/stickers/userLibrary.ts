import { uid } from '../model/factory'
import type { StickerRecord } from '../model/types'
import { repo } from '../storage'
import { processImage } from '../storage/images'
import { requestPersistence } from '../storage/storageSafety'
import { refreshStorageStatus, sessionAssets } from '../state/journalStore'
import { canvasToPng } from './cutout'
import { useUserStickers } from './registry'

/** Save cut-out stickers into the user's own library. */
export async function saveCutouts(canvases: HTMLCanvasElement[], onProgress?: (done: number) => void) {
  void requestPersistence()
  const added: StickerRecord[] = []
  const base = useUserStickers.getState().records.length
  for (let i = 0; i < canvases.length; i++) {
    const png = await canvasToPng(canvases[i])
    const { meta, blobs } = await processImage(png)
    sessionAssets.add(meta.id)
    await repo.putAsset(meta, blobs)
    const now = Date.now()
    const rec: StickerRecord = {
      id: uid(),
      createdAt: now - i, // newest batch first, but each batch in sheet order
      updatedAt: now,
      rev: 1,
      assetId: meta.id,
      name: `Sticker ${base + i + 1}`,
      width: meta.width,
      height: meta.height,
    }
    await repo.saveSticker(rec)
    added.push(rec)
    onProgress?.(i + 1)
  }
  useUserStickers.setState((s) => ({
    records: [...added, ...s.records],
  }))
  void refreshStorageStatus()
  return added
}

/** Remove from the library (soft delete, so it can sync). Pages using it keep their copy. */
export async function deleteUserSticker(id: string) {
  const rec = useUserStickers.getState().records.find((r) => r.id === id)
  if (!rec) return
  await repo.saveSticker({ ...rec, deleted: true, rev: rec.rev + 1, updatedAt: Date.now() })
  useUserStickers.setState((s) => ({ records: s.records.filter((r) => r.id !== id) }))
}
