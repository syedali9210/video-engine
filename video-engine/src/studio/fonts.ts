// The faces a title can be set in beyond the four the engine always has: a short list from Google Fonts, chosen to
// cover what launch films reach for (clean grotesques, a few characterful serifs, heavy display faces, two monos).
// A face is loaded into whatever document draws it (the canvas, the player, the export's frames) the first time it's
// asked for; the export waits for it before its first frame.
export type FontCat = "sans" | "serif" | "display" | "mono"
export type Font = { family: string; cat: FontCat; /** the Google Fonts css2 family spec: its weights */ spec: string; /** weights it has */ weights: number[] }

const range = (a: number, b: number) => [100, 200, 300, 400, 500, 600, 700, 800, 900].filter((w) => w >= a && w <= b)
export const FONTS: Font[] = [
  { family: "Geist", cat: "sans", spec: "Geist:wght@300..900", weights: range(300, 900) },
  { family: "Inter", cat: "sans", spec: "Inter:wght@300..900", weights: range(300, 900) },
  { family: "Archivo", cat: "sans", spec: "Archivo:wght@300..900", weights: range(300, 900) },
  { family: "Manrope", cat: "sans", spec: "Manrope:wght@300..800", weights: range(300, 800) },
  { family: "Space Grotesk", cat: "sans", spec: "Space Grotesk:wght@300..700", weights: range(300, 700) },
  { family: "Syne", cat: "sans", spec: "Syne:wght@400..800", weights: range(400, 800) },
  { family: "Crimson Text", cat: "serif", spec: "Crimson Text:wght@400;600;700", weights: [400, 600, 700] },
  { family: "Playfair Display", cat: "serif", spec: "Playfair Display:wght@400..900", weights: range(400, 900) },
  { family: "Fraunces", cat: "serif", spec: "Fraunces:wght@300..900", weights: range(300, 900) },
  { family: "Instrument Serif", cat: "serif", spec: "Instrument Serif", weights: [400] },
  { family: "DM Serif Display", cat: "serif", spec: "DM Serif Display", weights: [400] },
  { family: "Abril Fatface", cat: "display", spec: "Abril Fatface", weights: [400] },
  { family: "Anton", cat: "display", spec: "Anton", weights: [400] },
  { family: "Bebas Neue", cat: "display", spec: "Bebas Neue", weights: [400] },
  { family: "Space Mono", cat: "mono", spec: "Space Mono:wght@400;700", weights: [400, 700] },
  { family: "Geist Mono", cat: "mono", spec: "Geist Mono:wght@300..800", weights: range(300, 800) },
  { family: "JetBrains Mono", cat: "mono", spec: "JetBrains Mono:wght@300..800", weights: range(300, 800) },
]
/** the face a title is in when it has none of the library's: its role's (the engine's own faces) */
export const roleFace = (font?: "text" | "display" | "mono" | "serif", brand?: { font?: string; display?: string; mono?: string }) =>
  font === "serif" ? "Instrument Serif" : font === "mono" ? (brand?.mono ?? "Geist Mono") : font === "display" ? (brand?.display ?? brand?.font ?? "Geist") : (brand?.font ?? "Geist")
export const fontOf = (family?: string | null) => (family ? FONTS.find((f) => f.family === family) : undefined)

const FALLBACK: Record<FontCat, string> = {
  sans: "Inter, Geist, system-ui, sans-serif",
  serif: '"Iowan Old Style", Palatino, Georgia, serif',
  display: "Impact, Haettenschweiler, Geist, sans-serif",
  mono: '"Geist Mono", ui-monospace, monospace',
}
/** a face's CSS font-family, with a fallback of its kind */
export const fontStack = (family: string) => `"${family}", ${FALLBACK[fontOf(family)?.cat ?? "sans"]}`

const hrefOf = (f: Font) => `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.spec).replace(/%20/g, "+").replace(/%3A/g, ":").replace(/%40/g, "@").replace(/%3B/g, ";").replace(/%2C/g, ",")}&display=swap`

const loading = new WeakMap<Document, Map<string, Promise<void>>>()
/** A face loaded into a document (once): resolves when it's ready to draw, or after a few seconds offline. While any
    is loading the document says so (`data-fonts`), and an export waits for it before drawing (render.tsx). */
export function ensureFont(family: string, doc: Document = document): Promise<void> {
  const f = fontOf(family)
  if (!f || typeof doc === "undefined") return Promise.resolve()
  let m = loading.get(doc)
  if (!m) loading.set(doc, (m = new Map()))
  const hit = m.get(family)
  if (hit) return hit
  const href = hrefOf(f)
  const root = doc.documentElement
  root.dataset.fonts = String(Number(root.dataset.fonts ?? 0) + 1)
  const p = new Promise<void>((done) => {
    const give = setTimeout(done, 6000)
    const ready = () => {
      const weights = f.weights.length > 1 ? [...new Set([f.weights.includes(400) ? 400 : f.weights[0], f.weights.includes(700) ? 700 : f.weights[f.weights.length - 1]])] : f.weights
      Promise.all(weights.map((w) => doc.fonts.load(`${w} 32px "${family}"`))).finally(() => (clearTimeout(give), done()))
    }
    const had = [...doc.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")].find((l) => l.href === href)
    if (had) return ready()
    const link = Object.assign(doc.createElement("link"), { rel: "stylesheet", href })
    link.addEventListener("load", ready, { once: true })
    link.addEventListener("error", () => (clearTimeout(give), done()), { once: true })
    doc.head.appendChild(link)
  }).finally(() => {
    const n = Number(root.dataset.fonts ?? 1) - 1
    if (n > 0) root.dataset.fonts = String(n)
    else delete root.dataset.fonts
  })
  m.set(family, p)
  return p
}
/** how a face sits best when nothing says otherwise: its tracking (em) and line height */
export function setOf(family: string): { tracking: number; line: number } {
  const cat = fontOf(family)?.cat ?? "sans"
  return cat === "serif" ? { tracking: -0.01, line: 1.02 } : cat === "display" ? { tracking: 0, line: 0.96 } : cat === "mono" ? { tracking: 0, line: 1.18 } : { tracking: -0.025, line: 1.04 }
}
/** every face a composition's titles (and a generated film's words) are set in */
export function familiesIn(texts: { family?: string }[]): string[] {
  return [...new Set(texts.map((t) => t.family).filter((x): x is string => !!x && !!fontOf(x)))]
}
