import type Konva from 'konva'
import { useEffect, useState } from 'react'
import { Group, Image as KImage, Rect } from 'react-konva'
import type { PhotoElement } from '../../model/types'
import { getAssetImage, peekAssetImage } from '../../render/imageCache'
import { SOFT_SHADOW, readTransform, transformLabel, type NodeProps } from './types'

/** Center-crop the image so it fills the frame window ("object-fit: cover"). */
function coverCrop(img: HTMLImageElement, w: number, h: number) {
  const iw = img.naturalWidth
  const ih = img.naturalHeight
  const target = w / h
  const src = iw / ih
  if (src > target) {
    const cw = ih * target
    return { x: (iw - cw) / 2, y: 0, width: cw, height: ih }
  }
  const ch = iw / target
  return { x: 0, y: (ih - ch) / 2, width: iw, height: ch }
}

export function PhotoNode({ el, interactive, hidden, handlers, onCommit }: NodeProps<PhotoElement>) {
  const [img, setImg] = useState<HTMLImageElement | undefined>(() => peekAssetImage(el.assetId))

  useEffect(() => {
    let alive = true
    if (!img || img.src === '') {
      getAssetImage(el.assetId)
        .then((i) => alive && setImg(i))
        .catch(() => {})
    }
    return () => {
      alive = false
    }
  }, [el.assetId, img])

  const b = Math.min(el.width, el.height) * 0.042
  const iw = el.width - b * 2
  const ih = el.height - b * 2

  const onTransformEnd = (e: Konva.KonvaEventObject<Event>) => {
    const t = readTransform(e.target)
    onCommit?.(
      {
        x: t.x,
        y: t.y,
        rotation: t.rotation,
        width: Math.max(60, el.width * t.sx),
        height: Math.max(60, el.height * t.sy),
      },
      transformLabel(t.sx, t.sy),
    )
  }

  return (
    <Group
      id={el.id}
      name="element"
      x={el.x}
      y={el.y}
      width={el.width}
      height={el.height}
      offsetX={el.width / 2}
      offsetY={el.height / 2}
      rotation={el.rotation}
      visible={!hidden}
      draggable={interactive}
      listening={interactive}
      onTransformEnd={onTransformEnd}
      {...handlers}
    >
      {/* the print */}
      <Rect width={el.width} height={el.height} fill="#fbfaf5" cornerRadius={1.5} {...SOFT_SHADOW} perfectDrawEnabled={false} />
      {img ? (
        <KImage
          image={img}
          x={b}
          y={b}
          width={iw}
          height={ih}
          crop={coverCrop(img, iw, ih)}
          perfectDrawEnabled={false}
        />
      ) : (
        <Rect x={b} y={b} width={iw} height={ih} fill="#e7e1d6" />
      )}
      {/* faint gloss + edge so it reads as a printed photo, not a flat rectangle */}
      <Rect
        x={b}
        y={b}
        width={iw}
        height={ih}
        listening={false}
        stroke="rgba(0,0,0,0.08)"
        strokeWidth={1}
        fillLinearGradientStartPoint={{ x: 0, y: 0 }}
        fillLinearGradientEndPoint={{ x: iw, y: ih }}
        fillLinearGradientColorStops={[0, 'rgba(255,255,255,0.10)', 0.45, 'rgba(255,255,255,0)', 1, 'rgba(0,0,0,0.04)']}
      />
    </Group>
  )
}
