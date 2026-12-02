import { seeded } from '../lib/rng'

/**
 * Procedurally generated paper grain tiles (no stock textures, nothing to
 * download). Deterministic so every render of a page is identical.
 */
const cache = new Map<string, HTMLCanvasElement>()
const TILE = 320

export function paperGrain(kind: 'cream' | 'kraft'): HTMLCanvasElement {
  const hit = cache.get(kind)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = TILE
  c.height = TILE
  const ctx = c.getContext('2d')!
  const r = seeded('grain-' + kind)

  // soft cloudy blotches
  for (let i = 0; i < 26; i++) {
    const x = r() * TILE
    const y = r() * TILE
    const rad = 30 + r() * 90
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
    const a = kind === 'kraft' ? 0.05 : 0.012
    const dark = r() > 0.5
    g.addColorStop(0, dark ? `rgba(90,60,30,${a})` : `rgba(255,255,255,${a * 1.6})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    for (const dx of [-TILE, 0, TILE])
      for (const dy of [-TILE, 0, TILE]) {
        ctx.save()
        ctx.translate(dx, dy)
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
        ctx.restore()
      }
  }

  // fine specks
  const specks = kind === 'kraft' ? 2600 : 1400
  for (let i = 0; i < specks; i++) {
    const x = r() * TILE
    const y = r() * TILE
    const a = (kind === 'kraft' ? 0.18 : 0.07) * r()
    ctx.fillStyle = r() > 0.35 ? `rgba(70,45,20,${a})` : `rgba(255,255,255,${a * 1.5})`
    ctx.fillRect(x, y, r() > 0.9 ? 1.6 : 1, r() > 0.9 ? 1.6 : 1)
  }

  // fibers
  const fibers = kind === 'kraft' ? 260 : 60
  ctx.lineCap = 'round'
  for (let i = 0; i < fibers; i++) {
    const x = r() * TILE
    const y = r() * TILE
    const len = 3 + r() * (kind === 'kraft' ? 14 : 8)
    const ang = r() * Math.PI * 2
    ctx.strokeStyle =
      r() > 0.5
        ? `rgba(80,50,20,${(kind === 'kraft' ? 0.22 : 0.06) * r()})`
        : `rgba(255,250,235,${(kind === 'kraft' ? 0.3 : 0.1) * r()})`
    ctx.lineWidth = 0.6 + r() * 0.6
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(
      x + Math.cos(ang + 0.5) * len * 0.5,
      y + Math.sin(ang + 0.5) * len * 0.5,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len,
    )
    ctx.stroke()
  }
  cache.set(kind, c)
  return c
}
