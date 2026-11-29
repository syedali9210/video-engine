// A title's own looks beyond its colour and face: a soft shadow under it, letters made of dots (halftone) or of a
// checker (dither), glass, extruded back into depth, copies stacked under it (a duplicator), rough or blobby edges,
// and its motion stepped at a lower frame rate. One set for both kinds of title: a title of the Studio's own
// (TextLayer.fx, drawn by view.tsx) and a generated film's words (the plan's style.fx, by scene, drawn by film-flow).
// Plain CSS (and two SVG filters, TextFxDefs.tsx), so the player and the export draw exactly what the canvas shows.
// No JSX and no stylesheet here: the generator (compose.ts) runs under Node and imports this file's types.
import type { CSSProperties } from "react"

export type TextFx = {
  /** a soft shadow under the letters, 0–1 */
  shadow?: number
  /** the letters made of dots: how big the dots are, 0 (fine) – 1 (coarse) */
  halftone?: number
  /** the letters made of a checker of pixels: how big they are, 0–1 */
  dither?: number
  /** see-through letters with a bright edge, 0–1 */
  glass?: number
  /** extruded back into depth: how deep, 0–1 */
  extrude?: number
  /** copies stacked under it, each fainter: how many, 1–4 */
  echo?: number
  /** its edges roughened, 0–1 */
  rough?: number
  /** its letters melted into soft blobs, 0–1 */
  blob?: number
  /** its motion stepped at this many frames a second (a stop-motion feel), 4–24 */
  fps?: number
  /** on a soft dark plate (a generated film's words; a Studio title has its own `plate`) */
  plate?: boolean
  /** not shown (a generated film's words; a Studio title has its own `hidden`) */
  hidden?: boolean
}

export const FX_KEYS = ["shadow", "halftone", "dither", "glass", "extrude", "echo", "rough", "blob", "fps", "plate", "hidden"] as const satisfies readonly (keyof TextFx)[]

/** A look with nothing in it is no look: the keys that are set, or nothing at all. */
export function tidyFx(fx: TextFx | null | undefined): TextFx | undefined {
  if (!fx) return undefined
  const out: TextFx = {}
  for (const k of FX_KEYS) if (fx[k] !== undefined && fx[k] !== null && fx[k] !== false) (out as Record<string, unknown>)[k] = fx[k]
  return Object.keys(out).length ? out : undefined
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (c: string, k: number, with_ = "transparent") => `color-mix(in srgb, ${c} ${Math.round(clamp(k) * 100)}%, ${with_})`

/** The time a title's motion is drawn at: stepped, when its frame rate is lowered. */
export const steppedTime = (t: number, fx: TextFx | null | undefined) => (fx?.fps && fx.fps > 0 ? Math.floor(t * fx.fps) / fx.fps : t)

/** The style a look adds to the element holding a title's words, and its class (textfx.css carries a fill drawn
    through the letters into every piece the title is animated in). `ink`: the title's colour. */
export function textFxCss(fx: TextFx | null | undefined, ink: string): { style: CSSProperties; className: string } {
  if (!fx) return { style: {}, className: "" }
  const style: Record<string, string | number> = {}
  const cls: string[] = []
  // a fill through the letters: dots, a checker, or glass
  let filled = false
  if (fx.halftone != null) {
    const cell = 0.055 + clamp(fx.halftone) * 0.1
    style["--tfx-bg"] = `radial-gradient(circle closest-side, ${ink} 0 80%, transparent 86%)`
    style["--tfx-size"] = `${cell.toFixed(3)}em ${cell.toFixed(3)}em`
    filled = true
  } else if (fx.dither != null) {
    const cell = 0.04 + clamp(fx.dither) * 0.08
    style["--tfx-bg"] = `repeating-conic-gradient(${ink} 0 25%, transparent 0 50%)`
    style["--tfx-size"] = `${cell.toFixed(3)}em ${cell.toFixed(3)}em`
    filled = true
  } else if (fx.glass != null) {
    const k = clamp(fx.glass)
    style["--tfx-bg"] = `linear-gradient(172deg, ${mix(ink, 0.92, "white")} 0%, ${mix(ink, 0.5 - 0.3 * k)} 46%, ${mix(ink, 0.2)} 58%, ${mix(ink, 0.8, "white")} 100%)`
    style["--tfx-size"] = "100% 100%"
    style.WebkitTextStroke = `max(1px, 0.014em) ${mix("white", 0.45 + 0.4 * k)}`
    filled = true
  }
  if (filled) cls.push("tfx-fill")
  // what stands behind the letters: a shadow, the extruded sides, copies under it
  const behind: { x: number; y: number; blur: number; color: string }[] = []
  if (fx.extrude != null) {
    const d = 0.03 + clamp(fx.extrude) * 0.1
    const n = 10
    const side = mix(ink, 0.62, "black")
    for (let i = 1; i <= n; i++) behind.push({ x: (d * i) / n, y: (d * i) / n, blur: 0, color: side })
  }
  if (fx.echo) {
    const n = Math.round(clamp(fx.echo, 1, 4))
    for (let i = 1; i <= n; i++) behind.push({ x: 0, y: 1.02 * i, blur: 0, color: mix(ink, 0.55 / i) })
  }
  if (fx.shadow != null) {
    const k = clamp(fx.shadow)
    behind.push({ x: 0, y: 0.03 + 0.07 * k, blur: 0.1 + 0.32 * k, color: `rgb(0 0 0 / ${(0.22 + 0.4 * k).toFixed(2)})` })
  }
  const filters: string[] = []
  if (behind.length) {
    if (!filled) style.textShadow = behind.map((b) => `${b.x.toFixed(3)}em ${b.y.toFixed(3)}em ${b.blur.toFixed(3)}em ${b.color}`).join(", ")
    else {
      // a fill through the letters is painted under the text's own shadows, so it takes them as filters: chained, each
      // step shadows the ones before it, so a few equal steps build a solid side, and a few equal drops a stack of copies
      if (fx.extrude != null) {
        const d = (0.03 + clamp(fx.extrude) * 0.1) / 5
        for (let i = 0; i < 5; i++) filters.push(`drop-shadow(${d.toFixed(3)}em ${d.toFixed(3)}em 0 ${mix(ink, 0.62, "black")})`)
      }
      if (fx.echo) for (let i = 0; i < Math.round(clamp(fx.echo, 1, 4)); i++) filters.push(`drop-shadow(0 1.02em 0 ${mix(ink, 0.4)})`)
      if (fx.shadow != null) {
        const k = clamp(fx.shadow)
        filters.push(`drop-shadow(0 ${(0.03 + 0.07 * k).toFixed(3)}em ${(0.1 + 0.32 * k).toFixed(3)}em rgb(0 0 0 / ${(0.22 + 0.4 * k).toFixed(2)}))`)
      }
    }
  }
  if (fx.rough != null) filters.push(`url(#tfx-rough-${level(fx.rough)})`)
  if (fx.blob != null) filters.push(`url(#tfx-blob-${level(fx.blob)})`)
  if (filters.length) style.filter = filters.join(" ")
  return { style: style as CSSProperties, className: cls.join(" ") }
}

/** which of the three strengths of a filter a 0–1 amount draws with (TextFxDefs.tsx defines each) */
export const level = (k: number) => (k < 0.34 ? 1 : k < 0.67 ? 2 : 3)
