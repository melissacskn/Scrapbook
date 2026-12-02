import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, Copy, Pencil, Trash2 } from 'lucide-react'
import type { Page } from '../model/types'
import { useEditor } from '../state/editorStore'
import { deleteElement, duplicateElement, moveLayer } from '../state/elementOps'

/** Long-press (or right-click) menu for one element. */
export function ElementMenu({ page, onEditText }: { page: Page; onEditText: (id: string) => void }) {
  const menu = useEditor((s) => s.menu)
  if (!menu) return null
  const el = page.elements.find((e) => e.id === menu.elementId)
  if (!el) return null
  const close = () => useEditor.setState({ menu: null })
  const run = (fn: () => void) => () => {
    fn()
    close()
  }
  const W = 210
  const H = el.type === 'text' ? 300 : 260
  const x = Math.min(window.innerWidth - W - 8, Math.max(8, menu.x - W / 2))
  const y = menu.y + 24 + H > window.innerHeight ? Math.max(8, menu.y - H - 24) : menu.y + 24
  const idx = page.elements.findIndex((e) => e.id === el.id)
  const top = idx === page.elements.length - 1
  const bottom = idx === 0

  return (
    <>
      <div className="fixed inset-0 z-[60]" onPointerDown={close} />
      <div className="sb-menu" style={{ left: x, top: y, width: W }} role="menu">
        {el.type === 'text' && (
          <button role="menuitem" onClick={run(() => onEditText(el.id))}>
            <Pencil size={17} /> Edit text
          </button>
        )}
        <button role="menuitem" disabled={top} onClick={run(() => moveLayer(page.id, el.id, 'front'))}>
          <ArrowUpToLine size={17} /> Bring to front
        </button>
        <button role="menuitem" disabled={top} onClick={run(() => moveLayer(page.id, el.id, 'forward'))}>
          <ArrowUp size={17} /> Bring forward
        </button>
        <button role="menuitem" disabled={bottom} onClick={run(() => moveLayer(page.id, el.id, 'backward'))}>
          <ArrowDown size={17} /> Send backward
        </button>
        <button role="menuitem" disabled={bottom} onClick={run(() => moveLayer(page.id, el.id, 'back'))}>
          <ArrowDownToLine size={17} /> Send to back
        </button>
        <hr />
        <button role="menuitem" onClick={run(() => duplicateElement(page.id, el.id))}>
          <Copy size={17} /> Duplicate
        </button>
        <button role="menuitem" data-danger onClick={run(() => deleteElement(page.id, el.id))}>
          <Trash2 size={17} /> Delete
        </button>
      </div>
    </>
  )
}
