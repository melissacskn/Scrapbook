import { Check, Scissors } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { showToast } from '../state/journalStore'
import { StorageFullError } from '../storage'
import { cutOutStickers, type Cutout } from './cutout'
import { saveCutouts } from './userLibrary'

type Phase = 'cutting' | 'review' | 'saving' | 'error'

/** Cuts every sticker out of a sheet, lets you untick the misses, then saves them to "My stickers". */
export function ImportStickersDialog({ file, onClose }: { file: Blob; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>('cutting')
  const [cutouts, setCutouts] = useState<Cutout[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [done, setDone] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    // let the dialog paint before the heavy work starts
    const t = setTimeout(() => {
      cutOutStickers(file)
        .then((c) => {
          if (!alive) return
          setCutouts(c)
          setPicked(new Set(c.map((_, i) => i)))
          setPhase(c.length ? 'review' : 'error')
          if (!c.length) setError('No stickers were found. Try a sheet with a plain background and a little space between stickers.')
        })
        .catch((e) => {
          if (!alive) return
          setError(e instanceof Error ? e.message : 'Something went wrong.')
          setPhase('error')
        })
    }, 60)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [file])

  const previews = useMemo(() => cutouts.map((c) => c.canvas.toDataURL('image/png')), [cutouts])

  const toggle = (i: number) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })

  const save = async () => {
    setPhase('saving')
    const chosen = cutouts.filter((_, i) => picked.has(i)).map((c) => c.canvas)
    try {
      await saveCutouts(chosen, setDone)
      showToast(`${chosen.length} sticker${chosen.length === 1 ? '' : 's'} added to My stickers`)
      onClose()
    } catch (e) {
      console.error(e)
      setError(e instanceof StorageFullError ? 'Not enough storage to save these stickers.' : 'The stickers could not be saved.')
      setPhase('error')
    }
  }

  return createPortal(
    <div className="sb-modal" role="dialog" aria-modal="true" aria-label="Import stickers">
      <div className="sb-modal-panel">
        <header className="sb-modal-head">
          <h2>
            <Scissors size={20} /> Cut out stickers
          </h2>
          {phase === 'review' && (
            <div className="sb-modal-tools">
              <button onClick={() => setPicked(new Set(cutouts.map((_, i) => i)))}>Select all</button>
              <button onClick={() => setPicked(new Set())}>None</button>
            </div>
          )}
        </header>

        {phase === 'cutting' && <p className="sb-modal-status">Snipping around every sticker…</p>}
        {phase === 'saving' && (
          <p className="sb-modal-status">
            Saving {done} of {picked.size}…
          </p>
        )}
        {phase === 'error' && <p className="sb-modal-status">{error}</p>}

        {phase === 'review' && (
          <>
            <p className="sb-modal-sub">Found {cutouts.length}. Tap any that didn't come out right to leave them out.</p>
            <div className="sb-cutout-grid">
              {previews.map((src, i) => (
                <button key={i} className="sb-cutout" data-on={picked.has(i) || undefined} onClick={() => toggle(i)}>
                  <img src={src} alt={`Sticker ${i + 1}`} draggable={false} />
                  <span className="sb-cutout-check">{picked.has(i) && <Check size={14} />}</span>
                </button>
              ))}
            </div>
          </>
        )}

        <footer className="sb-modal-foot">
          <button className="sb-chip" onClick={onClose} disabled={phase === 'saving'}>
            {phase === 'error' ? 'Close' : 'Cancel'}
          </button>
          {phase === 'review' && (
            <button className="sb-chip sb-chip-primary" disabled={!picked.size} onClick={() => void save()}>
              Add {picked.size} sticker{picked.size === 1 ? '' : 's'}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  )
}
