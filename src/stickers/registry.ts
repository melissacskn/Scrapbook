import { create } from 'zustand'
import type { StickerElement, StickerRecord } from '../model/types'
import { getAssetImage, getUrlImage } from '../render/imageCache'
import { repo } from '../storage'

/**
 * Built-in stickers are discovered automatically: drop a .png / .svg / .webp
 * into src/stickers/library/<NN-pack-name>/ and it appears in the drawer.
 * The number prefix only sets the tab order.
 */
const files = import.meta.glob('./library/*/*.{png,svg,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

export interface StickerDef {
  id: string
  pack: string
  name: string
  url?: string
  /** imported stickers */
  assetId?: string
  /** washi tape etc.: flatter, see-through look */
  flat?: boolean
}

export interface StickerPack {
  id: string
  label: string
  stickers: StickerDef[]
}

const PACK_LABELS: Record<string, string> = {
  'sweet-things': 'Sweet things',
  basics: 'Basics',
  christmas: 'Christmas',
}

const title = (slug: string) => slug.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

export const BUILTIN_PACKS: StickerPack[] = (() => {
  const packs = new Map<string, StickerPack & { order: string }>()
  for (const [path, url] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const m = path.match(/\.\/library\/([^/]+)\/([^/]+)\.(png|svg|webp)$/)
    if (!m) continue
    const folder = m[1]
    const packId = folder.replace(/^\d+-/, '')
    const name = m[2]
    if (!packs.has(packId))
      packs.set(packId, { id: packId, label: PACK_LABELS[packId] ?? title(packId), stickers: [], order: folder })
    packs.get(packId)!.stickers.push({
      id: `${packId}/${name}`,
      pack: packId,
      name: title(name),
      url,
      flat: name.startsWith('washi') || name.startsWith('lace'),
    })
  }
  return [...packs.values()].sort((a, b) => a.order.localeCompare(b.order))
})()

const builtinById = new Map(BUILTIN_PACKS.flatMap((p) => p.stickers.map((s) => [s.id, s] as const)))

/* ---------------- the user's imported stickers ---------------- */

interface UserStickerState {
  records: StickerRecord[]
  loaded: boolean
}
export const useUserStickers = create<UserStickerState>(() => ({ records: [], loaded: false }))

export async function loadUserStickers() {
  const all = await repo.listStickers().catch(() => [])
  useUserStickers.setState({
    records: all.filter((s) => !s.deleted).sort((a, b) => b.createdAt - a.createdAt),
    loaded: true,
  })
  return all
}

export const userStickerDef = (r: StickerRecord): StickerDef => ({
  id: `user/${r.id}`,
  pack: 'user',
  name: r.name,
  assetId: r.assetId,
})

/* ---------------- lookups ---------------- */

export function stickerDefFor(el: Pick<StickerElement, 'stickerId' | 'assetId'>): StickerDef | undefined {
  if (el.assetId) return { id: el.stickerId, pack: 'user', name: 'Sticker', assetId: el.assetId }
  return builtinById.get(el.stickerId)
}

export function loadStickerImage(el: Pick<StickerElement, 'stickerId' | 'assetId'>): Promise<HTMLImageElement> {
  const def = stickerDefFor(el)
  if (!def) return Promise.reject(new Error('unknown sticker ' + el.stickerId))
  return def.assetId ? getAssetImage(def.assetId) : getUrlImage(def.url!)
}

export const stickerCacheKey = (el: Pick<StickerElement, 'stickerId' | 'assetId'>) =>
  el.assetId ?? builtinById.get(el.stickerId)?.url ?? el.stickerId
