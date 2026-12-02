import { coverById } from '../covers/designs'

/**
 * The desk and the pages are always white. The cover you choose dresses the
 * rest of the book: binder board, rings, ribbons, bow, button colours and the
 * ink of the printed rulings on the pages.
 */
export interface PaperStyle {
  headerInk: string
  headerStroke: string
  grid: string
  gridBorder: string
  dots: string
  lines: string
  margin: string
}

interface Palette {
  /** binder board: light → dark */
  binder: [string, string, string]
  stitch: string
  ink: string
  accent: string
  accentDark: string
  metal: 'gold' | 'silver'
  bow: string
  bowDark: string
  rib1: string
  rib2: string
}

const PALETTES: Record<string, Palette> = {
  'leopard-stars': {
    binder: ['#544a4d', '#423a3c', '#2c2527'],
    stitch: 'rgba(232,214,190,0.55)',
    ink: '#3d2a24',
    accent: '#9b1c22',
    accentDark: '#6e1015',
    metal: 'silver',
    bow: '#9b1c22',
    bowDark: '#5e0d12',
    rib1: '#9b1c22',
    rib2: '#d9c29c',
  },
  'pink-tiles': {
    binder: ['#f4ccd6', '#edbcc8', '#dc9aae'],
    stitch: 'rgba(255,255,255,0.85)',
    ink: '#7a3048',
    accent: '#c2496f',
    accentDark: '#8e2c4e',
    metal: 'silver',
    bow: '#c2496f',
    bowDark: '#8e2c4e',
    rib1: '#c2496f',
    rib2: '#f6d5de',
  },
  'zebra-stars': {
    binder: ['#2c3233', '#191f20', '#0d1011'],
    stitch: 'rgba(240,235,225,0.45)',
    ink: '#1d1d1f',
    accent: '#d9302c',
    accentDark: '#9e1d1a',
    metal: 'silver',
    bow: '#d9302c',
    bowDark: '#8e1916',
    rib1: '#d9302c',
    rib2: '#ece7dc',
  },
  'pink-dots': {
    binder: ['#352c27', '#201914', '#120e0b'],
    stitch: 'rgba(240,196,206,0.6)',
    ink: '#2a201c',
    accent: '#c4627f',
    accentDark: '#94405a',
    metal: 'gold',
    bow: '#efb3c2',
    bowDark: '#b8728a',
    rib1: '#efb3c2',
    rib2: '#2a201c',
  },
  'poodle-dots': {
    binder: ['#3b2d24', '#271d16', '#17110c'],
    stitch: 'rgba(240,228,178,0.6)',
    ink: '#4a2e22',
    accent: '#c4627f',
    accentDark: '#94405a',
    metal: 'gold',
    bow: '#efb3c2',
    bowDark: '#b8728a',
    rib1: '#e9a9b9',
    rib2: '#f3e39e',
  },
  'disco-cowgirl': {
    binder: ['#293142', '#1a2030', '#0f131c'],
    stitch: 'rgba(200,220,240,0.55)',
    ink: '#1f2a3d',
    accent: '#5d86b3',
    accentDark: '#3c5f86',
    metal: 'silver',
    bow: '#b9d3ea',
    bowDark: '#6f97c2',
    rib1: '#9fc0de',
    rib2: '#d6dbe2',
  },
}

const FALLBACK = PALETTES['pink-dots']

const METALS = {
  gold: {
    rings: ['#fff6d6', '#e6c677', '#a87b2c', '#f2da95', '#8a6420'],
    corner: 'linear-gradient(135deg, #f7e3a6, #c9a24b 45%, #9a7322 70%, #e9cf86)',
  },
  silver: {
    rings: ['#ffffff', '#d3d8dd', '#8b939c', '#e8ebee', '#6f7780'],
    corner: 'linear-gradient(135deg, #ffffff, #c9cdd2 45%, #8e959c 70%, #e6e9ec)',
  },
}

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

const paletteFor = (cover?: string) => PALETTES[coverById(cover).id] ?? FALLBACK

/** Printed stationery on white paper: quiet greys, header ink from the cover. */
export function paperStyleFor(cover?: string): PaperStyle {
  const p = paletteFor(cover)
  return {
    headerInk: p.ink,
    headerStroke: rgba(p.ink, 0.28),
    grid: 'rgba(120,128,140,0.22)',
    gridBorder: 'rgba(120,128,140,0.34)',
    dots: 'rgba(90,96,108,0.34)',
    lines: 'rgba(110,140,190,0.34)',
    margin: rgba(p.accent, 0.4),
  }
}

/** Put the cover's colours on the app (CSS variables used by index.css). */
export function applyBookStyle(cover?: string) {
  const p = paletteFor(cover)
  const m = METALS[p.metal]
  const [b1, b2, b3] = p.binder
  const vars: Record<string, string> = {
    '--ink': p.ink,
    '--desk-ink': p.ink,
    '--accent': p.accent,
    '--accent-dark': p.accentDark,
    '--line': rgba(p.accent, 0.16),
    '--binder': `linear-gradient(160deg, ${b1}, ${b2} 58%, ${b3})`,
    '--binder-shadow': 'rgba(20,16,14,0.32)',
    '--binder-edge': rgba(b3, 0.6),
    '--binder-stitch': p.stitch,
    '--hole': `radial-gradient(circle at 40% 35%, ${b3}, ${b2} 65%, ${b1})`,
    '--corner': m.corner,
    '--ring-a': m.rings[0],
    '--ring-b': m.rings[1],
    '--ring-c': m.rings[2],
    '--ring-d': m.rings[3],
    '--ring-e': m.rings[4],
    '--bow': p.bow,
    '--bow-dark': p.bowDark,
    '--rib-1': p.rib1,
    '--rib-2': p.rib2,
    '--backdrop': rgba(b3, 0.38),
  }
  const s = document.documentElement.style
  for (const [k, v] of Object.entries(vars)) s.setProperty(k, v)
}
