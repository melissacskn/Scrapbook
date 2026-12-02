import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Camera as CameraIcon,
  Check,
  Copy,
  Highlighter,
  Image as ImageIcon,
  Images,
  Layers,
  MoreHorizontal,
  Palette,
  Pencil,
  Sticker,
  Trash2,
  Type,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { COVERS } from '../covers/designs'
import { FONTS, HIGHLIGHT_COLORS, PAPERS, PEN_COLORS, fontById } from '../model/constants'
import type { Page, TextElement } from '../model/types'
import { useEditor } from '../state/editorStore'
import { deleteElement, duplicateElement, moveLayer, updateElement } from '../state/elementOps'
import { commit } from '../state/journalStore'
import { isNativeApp } from '../lib/native'
import { StickerDrawer } from '../stickers/StickerDrawer'

function Tool({
  icon,
  label,
  onClick,
  active,
  danger,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  active?: boolean
  danger?: boolean
}) {
  return (
    <button
      type="button"
      className="sb-tool"
      data-active={active || undefined}
      data-danger={danger || undefined}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}

const toggleSheet = (s: NonNullable<ReturnType<typeof useEditor.getState>['sheet']>) =>
  useEditor.setState((st) => ({ sheet: st.sheet === s ? null : s, menu: null }))

interface Props {
  page: Page
  onAddPhoto: () => void
  onPhotoSource: (src: 'library' | 'camera') => void
  onAddText: () => void
  onEditText: (id: string) => void
  onFinishTyping: () => void
  onDeletePage: () => void
  canDeletePage: boolean
}

export function EditorDock(props: Props) {
  const { page } = props
  const selectedId = useEditor((s) => s.selectedId)
  const textEditId = useEditor((s) => s.textEditId)
  const sheet = useEditor((s) => s.sheet)
  const selected = page.elements.find((e) => e.id === selectedId)
  const text = selected?.type === 'text' ? (selected as TextElement) : null

  const setText = (patch: Partial<TextElement>, label: string, coalesce?: string) =>
    text && updateElement(page.id, text.id, patch, label, coalesce)

  const addTools = (
    <>
      <Tool
        icon={<ImageIcon size={22} />}
        label="Photo"
        active={sheet === 'photo'}
        onClick={() => (isNativeApp ? toggleSheet('photo') : props.onAddPhoto())}
      />
      <Tool icon={<Type size={22} />} label="Text" onClick={props.onAddText} />
      <Tool
        icon={<Sticker size={22} />}
        label="Stickers"
        active={sheet === 'stickers'}
        onClick={() => toggleSheet('stickers')}
      />
    </>
  )

  let tools: ReactNode
  if (textEditId) {
    tools = (
      <button type="button" className="sb-chip sb-chip-primary" onClick={props.onFinishTyping}>
        <Check size={18} /> Done typing
      </button>
    )
  } else if (selected) {
    tools = (
      <>
        {addTools}
        <span className="sb-dock-sep" />
        {text && (
          <>
            <Tool icon={<Pencil size={20} />} label="Edit text" onClick={() => props.onEditText(text.id)} />
            <Tool icon={<Type size={20} />} label="Font" active={sheet === 'font'} onClick={() => toggleSheet('font')} />
            <Tool
              icon={<Palette size={20} style={{ color: text.color === '#ffffff' ? undefined : text.color }} />}
              label="Color"
              active={sheet === 'color'}
              onClick={() => toggleSheet('color')}
            />
            <Tool
              icon={<Highlighter size={20} style={{ color: text.highlight ?? undefined }} />}
              label="Marker"
              active={sheet === 'highlight'}
              onClick={() => toggleSheet('highlight')}
            />
            <Tool
              icon={
                text.align === 'center' ? <AlignCenter size={20} /> : text.align === 'right' ? <AlignRight size={20} /> : <AlignLeft size={20} />
              }
              label="Align"
              onClick={() =>
                setText(
                  { align: text.align === 'left' ? 'center' : text.align === 'center' ? 'right' : 'left' },
                  'Align text',
                )
              }
            />
            <span className="sb-dock-sep" />
          </>
        )}
        <Tool icon={<ArrowUpToLine size={20} />} label="Forward" onClick={() => moveLayer(page.id, selected.id, 'forward')} />
        <Tool icon={<ArrowDownToLine size={20} />} label="Back" onClick={() => moveLayer(page.id, selected.id, 'backward')} />
        <Tool icon={<Copy size={20} />} label="Copy" onClick={() => duplicateElement(page.id, selected.id)} />
        <Tool icon={<Trash2 size={20} />} label="Delete" danger onClick={() => deleteElement(page.id, selected.id)} />
      </>
    )
  } else {
    tools = (
      <>
        {addTools}
        <Tool
          icon={<Layers size={22} />}
          label={page.kind ? 'Cover' : 'Paper'}
          active={sheet === 'paper'}
          onClick={() => toggleSheet('paper')}
        />
        {!page.kind && (
          <Tool icon={<MoreHorizontal size={22} />} label="Page" active={sheet === 'pageMenu'} onClick={() => toggleSheet('pageMenu')} />
        )}
      </>
    )
  }

  return (
    <div className="sb-dock-wrap">
      {sheet && !textEditId && (
        <div className="sb-sheet" data-kind={sheet} role="dialog">
          {sheet === 'stickers' && <StickerDrawer pageId={page.id} />}
          {sheet === 'photo' && (
            <div className="flex gap-2">
              <button className="sb-chip" onClick={() => props.onPhotoSource('library')}>
                <Images size={18} /> Photo library
              </button>
              <button className="sb-chip" onClick={() => props.onPhotoSource('camera')}>
                <CameraIcon size={18} /> Take photo
              </button>
            </div>
          )}
          {sheet === 'paper' && page.kind && <CoverPicker page={page} />}
          {sheet === 'paper' && !page.kind && (
            <div className="flex gap-2.5">
              {PAPERS.map((pp) => (
                <button
                  key={pp.id}
                  className="sb-paper-swatch"
                  data-paper={pp.id}
                  data-active={page.paper === pp.id || undefined}
                  onClick={() => page.paper !== pp.id && commit(page.id, 'Change paper', (p) => ({ ...p, paper: pp.id }))}
                >
                  <i />
                  <span>{pp.label}</span>
                </button>
              ))}
            </div>
          )}
          {sheet === 'pageMenu' && (
            <button
              className="sb-chip"
              data-danger
              disabled={!props.canDeletePage}
              onClick={props.onDeletePage}
            >
              <Trash2 size={18} /> Delete this page
            </button>
          )}
          {sheet === 'font' && text && (
            <div className="sb-font-list">
              {FONTS.map((f) => (
                <button
                  key={f.id}
                  data-active={text.font === f.id || undefined}
                  style={{ fontFamily: `"${f.family}"`, fontSize: 26 * f.sizeAdjust }}
                  onClick={() => {
                    if (f.id === text.font) return
                    // keep the visual size roughly the same across fonts
                    const k = f.sizeAdjust / fontById(text.font).sizeAdjust
                    setText({ font: f.id, fontSize: Math.round(text.fontSize * k) }, 'Change font')
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          {sheet === 'color' && text && (
            <div className="flex flex-wrap items-center gap-2.5">
              {PEN_COLORS.map((c) => (
                <button
                  key={c}
                  className="sb-swatch"
                  aria-label={`Color ${c}`}
                  data-active={text.color === c || undefined}
                  style={{ background: c }}
                  onClick={() => c !== text.color && setText({ color: c }, 'Change color')}
                />
              ))}
              <label className="sb-swatch sb-swatch-custom" aria-label="Custom color">
                <input
                  type="color"
                  value={text.color}
                  onChange={(e) => setText({ color: e.target.value }, 'Change color', 'color-' + text.id)}
                />
              </label>
            </div>
          )}
          {sheet === 'highlight' && text && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                className="sb-swatch sb-swatch-none"
                aria-label="No highlight"
                data-active={!text.highlight || undefined}
                onClick={() => text.highlight && setText({ highlight: null }, 'Remove highlight')}
              />
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c}
                  className="sb-swatch sb-swatch-marker"
                  aria-label={`Highlight ${c}`}
                  data-active={text.highlight === c || undefined}
                  style={{ background: c }}
                  onClick={() => c !== text.highlight && setText({ highlight: c }, 'Highlight')}
                />
              ))}
            </div>
          )}
        </div>
      )}
      <nav className="sb-dock">{tools}</nav>
    </div>
  )
}

function CoverPicker({ page }: { page: Page }) {
  return (
    <div className="sb-cover-strip">
      {COVERS.map((c) => (
        <button
          key={c.id}
          className="sb-cover-opt"
          data-active={page.cover === c.id || undefined}
          onClick={() => page.cover !== c.id && commit(page.id, 'Change cover', (p) => ({ ...p, cover: c.id }))}
        >
          <span className="sb-cover-thumb" data-side={page.kind}>
            <img src={c.url} alt="" draggable={false} />
          </span>
          {c.label}
        </button>
      ))}
    </div>
  )
}
