// The bar over a picked title on the stage: what you change most, where you're looking. Its face, its size (in pixels
// of the exported video), bold, italic, where it lines up, capitals and its colour. Everything else (how it comes in,
// a gradient, its place in numbers) stays in the inspector. The stage places it above the title, or under it when
// there's no room, and it goes along when the title is dragged.
import { forwardRef, type CSSProperties } from "react"
import { TextAlignCenter, TextAlignLeft, TextAlignRight, TextB, TextItalic } from "../icons"
import type { TextLayer } from "./comp"

const FACES: { id: NonNullable<TextLayer["font"]>; name: string }[] = [
  { id: "text", name: "Sans" },
  { id: "display", name: "Display" },
  { id: "serif", name: "Serif" },
  { id: "mono", name: "Mono" },
]

export const TextBar = forwardRef<HTMLDivElement, { l: TextLayer; /** the video's width in pixels: a size reads as the pixels it'll be */ width: number; set: (patch: Partial<TextLayer>) => void; style?: CSSProperties }>(function TextBar({ l, width, set, style }, ref) {
  const px = Math.round((l.size * width) / 100)
  const setPx = (v: number) => Number.isFinite(v) && v > 0 && set({ size: Math.round(((Math.min(800, Math.max(6, v)) * 100) / width) * 100) / 100 })
  const bold = l.weight >= 600
  const ink = /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : "#ffffff"
  return (
    <div ref={ref} role="toolbar" aria-label="Title" className="textbar" style={style} onPointerDown={(e) => e.stopPropagation()}>
      <select aria-label="Typeface" value={l.font ?? "text"} onChange={(e) => set({ font: e.target.value as TextLayer["font"] })} className="tb-select">
        {FACES.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      <span className="tb-sep" aria-hidden />
      <label className="tb-size">
        <span className="sr-only">Size in pixels</span>
        <input type="number" min={6} max={800} step={2} value={px} onChange={(e) => setPx(Number(e.target.value))} />
      </label>
      <span className="tb-sep" aria-hidden />
      <button type="button" aria-label="Bold" aria-pressed={bold} onClick={() => set({ weight: bold ? 450 : 700 })} className="tb-btn">
        <TextB weight="bold" />
      </button>
      <button type="button" aria-label="Italic" aria-pressed={!!l.italic} onClick={() => set({ italic: !l.italic })} className="tb-btn">
        <TextItalic />
      </button>
      <span className="tb-sep" aria-hidden />
      {(
        [
          ["left", "Line up on the left", TextAlignLeft],
          ["center", "Centre it", TextAlignCenter],
          ["right", "Line up on the right", TextAlignRight],
        ] as const
      ).map(([a, label, I]) => (
        <button key={a} type="button" aria-label={label} aria-pressed={l.align === a} onClick={() => set({ align: a })} className="tb-btn">
          <I />
        </button>
      ))}
      <span className="tb-sep" aria-hidden />
      <button type="button" aria-label="Capitals" aria-pressed={!!l.caps} onClick={() => set({ caps: !l.caps })} className="tb-btn tb-word">
        AA
      </button>
      <label className="tb-swatch" title="Colour">
        <span className="sr-only">Colour</span>
        <span aria-hidden style={{ background: l.color || "linear-gradient(135deg, #fff 50%, #111 50%)" }} />
        <input type="color" value={ink} onChange={(e) => set({ color: e.target.value })} />
      </label>
    </div>
  )
})
