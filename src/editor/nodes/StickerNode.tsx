import type Konva from 'konva'
import { useEffect, useState } from 'react'
import { Group, Image as KImage, Rect } from 'react-konva'
import type { StickerElement } from '../../model/types'
import { peekImage } from '../../render/imageCache'
import { loadStickerImage, stickerCacheKey, stickerDefFor } from '../../stickers/registry'
import { readTransform, transformLabel, type NodeProps } from './types'

/** Stickers lie flat on the paper: a closer, softer shadow than photos. */
const STICKER_SHADOW = {
  shadowColor: 'rgb(70,30,30)',
  shadowOpacity: 0.24,
  shadowBlur: 9,
  shadowOffsetX: 2,
  shadowOffsetY: 4,
}
const TAPE_SHADOW = { ...STICKER_SHADOW, shadowOpacity: 0.12, shadowBlur: 4, shadowOffsetY: 2 }

export function StickerNode({ el, interactive, hidden, handlers, onCommit }: NodeProps<StickerElement>) {
  const [img, setImg] = useState<HTMLImageElement | undefined>(() => peekImage(stickerCacheKey(el)))
  const flat = stickerDefFor(el)?.flat

  useEffect(() => {
    let alive = true
    if (!img) loadStickerImage(el).then((i) => alive && setImg(i)).catch(() => {})
    return () => {
      alive = false
    }
  }, [el.stickerId, el.assetId, img])

  const onTransformEnd = (e: Konva.KonvaEventObject<Event>) => {
    const t = readTransform(e.target)
    onCommit?.(
      {
        x: t.x,
        y: t.y,
        rotation: t.rotation,
        width: Math.max(30, el.width * t.sx),
        height: Math.max(30, el.height * t.sy),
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
      {img ? (
        <KImage
          image={img}
          width={el.width}
          height={el.height}
          opacity={flat ? 0.93 : 1}
          {...(flat ? TAPE_SHADOW : STICKER_SHADOW)}
          perfectDrawEnabled={false}
        />
      ) : (
        <Rect width={el.width} height={el.height} cornerRadius={12} fill="rgba(200,150,160,0.15)" />
      )}
      {/* generous invisible hit area so small stickers are easy to grab */}
      <Rect
        x={-12}
        y={-12}
        width={el.width + 24}
        height={el.height + 24}
        fill="rgba(0,0,0,0)"
        listening={interactive}
      />
    </Group>
  )
}
