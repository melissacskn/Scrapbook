// Fonts are bundled (not loaded from Google's CDN) so they work offline inside the app.
import '@fontsource/caveat/latin-400.css'
import '@fontsource/caveat/latin-700.css'
import '@fontsource/patrick-hand/latin-400.css'
import '@fontsource/kalam/latin-400.css'
import '@fontsource/shadows-into-light/latin-400.css'
import '@fontsource/reenie-beanie/latin-400.css'
import '@fontsource/homemade-apple/latin-400.css'
import '@fontsource/gochi-hand/latin-400.css'
import '@fontsource/nanum-pen-script/latin-400.css'
// app chrome: a soft serif for titles, a rounded sans for controls
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/quicksand/latin-500.css'
import '@fontsource/quicksand/latin-600.css'
import '@fontsource/quicksand/latin-700.css'
import { FONTS } from '../model/constants'

const loaded = new Set<string>()

/** Canvas text needs the font fully loaded before drawing, or it falls back silently. */
export async function ensureFonts(families: string[]): Promise<void> {
  const todo = families.filter((f) => !loaded.has(f))
  if (!todo.length || !document.fonts?.load) return
  await Promise.all(
    todo.map(async (f) => {
      try {
        await document.fonts.load(`40px "${f}"`, 'abc')
        loaded.add(f)
      } catch {
        /* fall back to system font */
      }
    }),
  )
}

export const preloadAllFonts = () => ensureFonts(FONTS.map((f) => f.family))
