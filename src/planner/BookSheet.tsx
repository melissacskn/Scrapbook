import { X } from 'lucide-react'
import { COVERS } from '../covers/designs'
import { setBookCover, useBookCover } from '../state/journalStore'

/** Choose the book's cover (front and back). The cover also sets the binder colours. */
export function BookSheet({ onClose }: { onClose: () => void }) {
  const cover = useBookCover()

  return (
    <>
      <div className="fixed inset-0 z-40" onPointerDown={onClose} />
      <section className="sb-book-sheet" role="dialog" aria-label="Choose a cover">
        <header>
          <h2>Choose a cover</h2>
          <button className="sb-icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="sb-cover-grid">
          {COVERS.map((c) => (
            <button
              key={c.id}
              className="sb-cover-opt"
              data-active={cover === c.id || undefined}
              onClick={() => cover !== c.id && setBookCover(c.id)}
            >
              <span className="sb-cover-thumb">
                <img src={c.url} alt="" draggable={false} />
              </span>
              {c.label}
            </button>
          ))}
        </div>
        <p className="sb-book-hint">Tap the cover or the back cover in your book to decorate it with stickers, photos and writing.</p>
      </section>
    </>
  )
}
