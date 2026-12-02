import { fontById } from '../model/constants'
import type { TextElement } from '../model/types'

/**
 * Our own word-wrapping so the editor, page snapshots and exports wrap text
 * identically, and so the highlighter can be drawn per line.
 */
export const LINE_HEIGHT = 1.18
export const TEXT_PAD = 0.12 // em, horizontal room for the highlighter ends

export interface TextLine {
  text: string
  width: number
}
export interface TextLayout {
  lines: TextLine[]
  lineHeight: number
  height: number
  font: string
}

let measureCtx: CanvasRenderingContext2D | null = null
const ctx = () => (measureCtx ??= document.createElement('canvas').getContext('2d')!)

export const cssFont = (family: string, size: number) => `${size}px "${family}", cursive`

export function layoutText(
  el: Pick<TextElement, 'text' | 'font' | 'fontSize' | 'width'>,
  placeholder = '',
): TextLayout {
  const family = fontById(el.font).family
  const font = cssFont(family, el.fontSize)
  const c = ctx()
  c.font = font
  const maxW = Math.max(10, el.width - el.fontSize * TEXT_PAD * 2)
  const lines: TextLine[] = []
  const source = el.text.length ? el.text : placeholder
  for (const para of source.split('\n')) {
    const words = para.split(/(\s+)/)
    let line = ''
    for (const w of words) {
      const test = line + w
      if (c.measureText(test).width <= maxW || line === '') {
        // break single words that are wider than the box
        if (line === '' && c.measureText(w).width > maxW) {
          let chunk = ''
          for (const ch of w) {
            if (c.measureText(chunk + ch).width > maxW && chunk) {
              lines.push({ text: chunk, width: c.measureText(chunk).width })
              chunk = ch
            } else chunk += ch
          }
          line = chunk
        } else line = test
      } else {
        const t = line.trimEnd()
        lines.push({ text: t, width: c.measureText(t).width })
        line = w.trimStart()
      }
    }
    const t = line.trimEnd()
    lines.push({ text: t, width: c.measureText(t).width })
  }
  const lineHeight = el.fontSize * LINE_HEIGHT
  return { lines, lineHeight, height: Math.max(lineHeight, lines.length * lineHeight), font }
}
