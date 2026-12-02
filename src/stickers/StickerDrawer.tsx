import { Plus, Scissors, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { isNativeApp } from '../lib/native'
import { pickFromLibrary } from '../lib/photos'
import type { StickerRecord } from '../model/types'
import { repo } from '../storage'
import { addSticker } from '../state/elementOps'
import { showToast } from '../state/journalStore'
import { ImportStickersDialog } from './ImportStickersDialog'
import { BUILTIN_PACKS, useUserStickers, userStickerDef, type StickerDef } from './registry'
import { deleteUserSticker } from './userLibrary'

let lastTab = BUILTIN_PACKS[0]?.id ?? 'user'

function UserThumb({ rec }: { rec: StickerRecord }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let u: string | null = null
    let alive = true
    void repo.getAssetUrl(rec.assetId, 'thumb').then((x) => {
      u = x
      if (alive) setUrl(x)
      else if (x) repo.releaseAssetUrl(x)
    })
    return () => {
      alive = false
      if (u) repo.releaseAssetUrl(u)
    }
  }, [rec.assetId])
  return url ? <img src={url} alt={rec.name} draggable={false} /> : <span className="sb-sticker-ph" />
}

/** The sticker drawer: one tab per pack plus the user's own imported stickers. */
export function StickerDrawer({ pageId }: { pageId: string }) {
  const [tab, setTab] = useState(lastTab)
  const [managing, setManaging] = useState(false)
  const [importFile, setImportFile] = useState<Blob | null>(null)
  const records = useUserStickers((s) => s.records)
  const fileRef = useRef<HTMLInputElement>(null)
  const busy = useRef(false)

  const choose = (t: string) => {
    lastTab = t
    setTab(t)
    setManaging(false)
  }

  const add = async (def: StickerDef) => {
    if (busy.current) return
    busy.current = true
    try {
      await addSticker(pageId, def)
    } catch (e) {
      console.error(e)
      showToast('That sticker could not be added.')
    } finally {
      busy.current = false
    }
  }

  const startImport = async () => {
    if (!isNativeApp) {
      fileRef.current?.click()
      return
    }
    try {
      const [first] = await pickFromLibrary()
      if (first) setImportFile(first)
    } catch {
      showToast('Could not open your photos.')
    }
  }

  const pack = BUILTIN_PACKS.find((p) => p.id === tab)

  return (
    <div className="sb-stickers">
      <div className="sb-sticker-tabs" role="tablist">
        {BUILTIN_PACKS.map((p) => (
          <button key={p.id} role="tab" aria-selected={tab === p.id} onClick={() => choose(p.id)}>
            {p.label}
          </button>
        ))}
        <button role="tab" aria-selected={tab === 'user'} onClick={() => choose('user')}>
          My stickers
        </button>
      </div>

      <div className="sb-sticker-grid" role="tabpanel">
        {pack &&
          pack.stickers.map((s) => (
            <button key={s.id} className="sb-sticker-cell" aria-label={`Add ${s.name}`} title={s.name} onClick={() => void add(s)}>
              <img src={s.url} alt="" loading="lazy" draggable={false} />
            </button>
          ))}
        {tab === 'user' && (
          <>
            <button className="sb-sticker-cell sb-sticker-import" onClick={() => void startImport()}>
              <Scissors size={22} />
              <span>Import a sticker sheet</span>
            </button>
            {records.map((r) => (
              <div key={r.id} className="sb-sticker-cell-wrap">
                <button
                  className="sb-sticker-cell"
                  aria-label={`Add ${r.name}`}
                  onClick={() => !managing && void add(userStickerDef(r))}
                >
                  <UserThumb rec={r} />
                </button>
                {managing && (
                  <button className="sb-sticker-remove" aria-label={`Remove ${r.name}`} onClick={() => void deleteUserSticker(r.id)}>
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
          </>
        )}
      </div>

      {tab === 'user' && records.length > 0 && (
        <div className="sb-sticker-foot">
          <span>{records.length} of your own</span>
          <button onClick={() => setManaging((m) => !m)}>{managing ? 'Done' : 'Manage'}</button>
        </div>
      )}
      {tab === 'user' && records.length === 0 && (
        <p className="sb-sticker-hint">
          <Plus size={14} /> Import a photo or screenshot of a sticker sheet and every sticker on it is cut out for you.
        </p>
      )}

      {!isNativeApp && (
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setImportFile(f)
          }}
        />
      )}
      {importFile && <ImportStickersDialog file={importFile} onClose={() => setImportFile(null)} />}
    </div>
  )
}
