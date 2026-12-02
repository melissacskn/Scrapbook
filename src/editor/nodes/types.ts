import type Konva from 'konva'
import type { PageElement } from '../../model/types'

type KE<T = Event> = Konva.KonvaEventObject<T>

/** Pointer handlers PageStage attaches to every element group. */
export interface NodeHandlers {
  onMouseDown?: (e: KE<MouseEvent>) => void
  onTouchStart?: (e: KE<TouchEvent>) => void
  onDragStart?: (e: KE<DragEvent>) => void
  onDragEnd?: (e: KE<DragEvent>) => void
  onClick?: (e: KE<MouseEvent>) => void
  onTap?: (e: KE<Event>) => void
  onDblClick?: (e: KE<MouseEvent>) => void
  onDblTap?: (e: KE<Event>) => void
  onContextMenu?: (e: KE<PointerEvent>) => void
}

export interface NodeProps<E extends PageElement> {
  el: E
  interactive: boolean
  hidden?: boolean
  handlers?: NodeHandlers
  onCommit?: (patch: Partial<E>, label: string) => void
}

/** Shadow shared by everything that sits on the paper. */
export const SOFT_SHADOW = {
  shadowColor: 'rgb(60,38,18)',
  shadowOpacity: 0.3,
  shadowBlur: 14,
  shadowOffsetX: 3,
  shadowOffsetY: 8,
  shadowForStrokeEnabled: false,
} as const

/** After a Transformer gesture: convert scale into real size and report the change. */
export function readTransform(node: Konva.Node) {
  const sx = node.scaleX()
  const sy = node.scaleY()
  node.scaleX(1)
  node.scaleY(1)
  return { sx, sy, x: node.x(), y: node.y(), rotation: node.rotation() }
}

export const transformLabel = (sx: number, sy: number) =>
  Math.abs(sx - 1) < 0.002 && Math.abs(sy - 1) < 0.002 ? 'Rotate' : 'Resize'
