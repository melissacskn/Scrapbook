import { useId } from 'react'

/**
 * Realistic double-wire (wire-o) spiral, centred on the narrow gutter between
 * the two pages and drawn ON TOP of them. Each loop leaves a punched hole on
 * the left page, arches over the gutter and goes into the matching hole on the
 * right page; a thin vertical rod runs down the middle through all loops.
 * The number of loops follows the page height.
 *
 * Single-page view (phone): the spine is the left edge of the page, so only
 * the right-hand holes are on paper and the loops wrap around the edge.
 *
 * Based on the SpiralBinding.tsx reference; all sizes scale with the page.
 */
interface Props {
  pageH: number
  /** half the gutter: distance from the spine to each page's edge */
  gap: number
  /** x of the spine (gutter centre) inside the book */
  spineX: number
  spread: boolean
}

export function SpiralBinding({ pageH, gap, spineX, spread }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const s = Math.min(1.4, Math.max(0.55, pageH / 820)) // size of the reference drawing

  const inset = 12 * s // hole centre, measured from the paper edge
  const half = gap + inset // spine → hole centre
  const width = Math.ceil(2 * half + 24 * s)
  const cx = width / 2
  const hl = cx - half // hole on the left page
  const hr = cx + half // hole on the right page

  const pad = 18 * s // keep the first/last loop off the page corners
  const height = pageH - pad * 2
  const pitch = 30 * s
  const count = Math.max(0, Math.floor((height - 10 * s) / pitch) + 1)
  const start = (height - (count - 1) * pitch) / 2

  const rise = 11 * s // how far the wire arches over the gutter
  const wire = 3.4 * s
  const twin = 3.2 * s // the two wires of a loop sit this far above/below its centre
  const arc = (o: number) =>
    `M${hl} ${2 * s + o} C ${hl} ${-rise + 2 * s + o}, ${hr} ${-rise + 2 * s + o}, ${hr} ${2 * s + o}`
  const shine = (o: number) =>
    `M${hl + 3 * s} ${-3 * s + o} C ${hl + 10 * s} ${-7 * s + o}, ${hr - 10 * s} ${-7 * s + o}, ${hr - 3 * s} ${-3 * s + o}`

  const holeW = 10 * s
  const holeH = 9 * s
  const tipW = 4.4 * s
  const tipH = 6 * s

  return (
    <svg
      className="sb-spiral"
      aria-hidden="true"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ left: spineX - cx, top: pad }}
    >
      <defs>
        <linearGradient id={`metal-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f4f6" />
          <stop offset=".35" stopColor="#b9bcc3" />
          <stop offset=".6" stopColor="#7d8189" />
          <stop offset="1" stopColor="#d9dbe0" />
        </linearGradient>
        <linearGradient id={`rod-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6f737b" />
          <stop offset=".45" stopColor="#eef0f3" />
          <stop offset="1" stopColor="#7b7f87" />
        </linearGradient>
        <filter id={`blur-${uid}`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation={1.6 * s} />
        </filter>
      </defs>

      {/* the vertical rod through the middle of the loops */}
      {count > 0 && (
        <rect
          x={cx - 2.5 * s}
          y={start - 14 * s}
          width={5 * s}
          height={(count - 1) * pitch + 20 * s}
          rx={2.5 * s}
          fill={`url(#rod-${uid})`}
        />
      )}

      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(0 ${start + i * pitch})`}>
          {/* punched holes in the paper */}
          {spread && <rect x={hl - holeW / 2} y={-4 * s} width={holeW} height={holeH} rx={3 * s} fill="#2a2a2e" />}
          <rect x={hr - holeW / 2} y={-4 * s} width={holeW} height={holeH} rx={3 * s} fill="#2a2a2e" />
          {/* soft shadow the loop casts on the page */}
          <path
            d={arc(0)}
            stroke="rgba(0,0,0,.28)"
            strokeWidth={7 * s}
            fill="none"
            strokeLinecap="round"
            filter={`url(#blur-${uid})`}
            transform={`translate(${1.5 * s} ${4 * s})`}
          />
          {/* double wire with a thin highlight */}
          {[-twin, twin].map((o) => (
            <g key={o}>
              <path d={arc(o)} stroke={`url(#metal-${uid})`} strokeWidth={wire} fill="none" strokeLinecap="round" />
              <path d={shine(o)} stroke="rgba(255,255,255,.85)" strokeWidth={s} fill="none" strokeLinecap="round" />
            </g>
          ))}
          {/* dark ends where the wire goes into the holes */}
          {spread && <rect x={hl - tipW / 2} y={-s} width={tipW} height={tipH} rx={2 * s} fill="#4a4a50" />}
          <rect x={hr - tipW / 2} y={-s} width={tipW} height={tipH} rx={2 * s} fill="#4a4a50" />
        </g>
      ))}
    </svg>
  )
}
