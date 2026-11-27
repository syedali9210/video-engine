// An effect shown as itself, small: a word coming in the way the effect brings it in, set in its style, moving the
// way it moves, leaving the way it leaves; a look as a picture graded with it. The same on a card in the library and
// on a node on the board. Each plays only while it's on screen (and holds still under reduced motion).
import type { CSSProperties } from "react"
import { AnimSample } from "../studio/Kit"
import type { TextAnim } from "../studio/textanim"
import type { SceneFx } from "../studio/fx"
import type { Effect, MotionParams, OutParams, StyleParams, WordsParams } from "./effects"

const FONT: Record<string, string | undefined> = { serif: '"Instrument Serif", Georgia, serif', mono: '"Geist Mono", ui-monospace, monospace', display: undefined, text: undefined }

/** a title style on a sample word, at the card's size */
export const styleCss = (s: StyleParams, scale = 1): CSSProperties => ({
  fontFamily: FONT[s.font ?? "text"],
  fontWeight: s.weight ?? 600,
  fontStyle: s.italic ? "italic" : undefined,
  fontSize: Math.round((s.font === "mono" ? 10.5 : Math.min(24, Math.max(12, (s.size ?? 5) * 2.4))) * scale),
  letterSpacing: s.tracking != null ? `${s.tracking}em` : s.font === "mono" ? "0.16em" : s.font === "serif" ? "-0.01em" : "-0.035em",
  textTransform: s.caps || s.font === "mono" ? "uppercase" : undefined,
  lineHeight: 1.05,
  color: s.outline ? "transparent" : s.color || undefined,
  WebkitTextStroke: s.outline ? "1px currentColor" : undefined,
  padding: s.boxed ? "3px 8px" : s.plate ? "4px 9px" : undefined,
  boxShadow: s.boxed ? "inset 0 0 0 1px currentColor" : undefined,
  background: s.plate ? "rgb(0 0 0 / 0.55)" : undefined,
  borderRadius: s.plate ? 6 : undefined,
})

/** a look on a picture: CSS filters close to the grade, a vignette and grain over it */
export function lookCss(fx: SceneFx): CSSProperties {
  const g = fx.grade
  const parts = [
    g && `brightness(${(2 ** (0.9 * g.exposure)).toFixed(3)})`,
    g && `contrast(${(1 + 0.6 * g.contrast).toFixed(3)})`,
    g && `saturate(${Math.max(0, 1 + g.saturation).toFixed(3)})`,
    g && g.warmth > 0 && `sepia(${(g.warmth * 0.45).toFixed(3)})`,
    g && g.warmth < 0 && `hue-rotate(${(g.warmth * 18).toFixed(1)}deg)`,
    fx.bloom && `drop-shadow(0 0 ${(4 + fx.bloom * 10).toFixed(1)}px rgb(255 255 255 / ${(fx.bloom * 0.55).toFixed(2)}))`,
  ].filter(Boolean)
  return { filter: parts.join(" ") || undefined }
}

const SAMPLE = "Launch day"

export function EffectPreview({ e, params, text = SAMPLE, big, still }: { e: Effect; params?: Effect["params"]; text?: string; big?: boolean; /** held at rest: a node on the board moves only while it's pointed at or picked */ still?: boolean }) {
  const p = params ?? e.params
  if (e.cat === "in") return <AnimSample anim={p as TextAnim} text={text} still={still} className="fxp-word" style={{ fontSize: big ? 22 : 15, fontWeight: 650, letterSpacing: "-0.03em" }} />
  if (e.cat === "style")
    return (
      <span className="fxp-word" style={styleCss(p as StyleParams, big ? 1.2 : 0.8)}>
        {text}
      </span>
    )
  if (e.cat === "motion") {
    const m = p as MotionParams
    return (
      <span className={`fxp-word fxp-motion fxp-m-${m.prop}`} style={{ "--fx-from": m.prop === "scale" ? m.from[0] : m.prop === "blur" ? `${m.from[0] * 2}px` : `${(m.from[0] ?? 0) * 260}px`, "--fx-from-y": `${(m.from[1] ?? 0) * 260}px`, "--fx-to": m.prop === "scale" ? m.to[0] : m.prop === "blur" ? `${m.to[0] * 2}px` : `${(m.to[0] ?? 0) * 260}px`, "--fx-to-y": `${(m.to[1] ?? 0) * 260}px`, fontSize: big ? 22 : 15 } as CSSProperties}>
        {text}
      </span>
    )
  }
  if (e.cat === "out")
    return (
      <span className={`fxp-word fxp-out fxp-out-${(p as OutParams).kind}`} style={{ fontSize: big ? 22 : 15, "--fx-dur": `${Math.max(0.2, (p as OutParams).dur)}s` } as CSSProperties}>
        {text}
      </span>
    )
  if (e.cat === "words")
    return (
      <span className={`fxp-word fxp-v fxp-v-${(p as WordsParams).variant}`} style={{ fontSize: big ? 22 : 15 }}>
        {(p as WordsParams).variant === "word" || (p as WordsParams).variant === "type"
          ? text.split("").map((ch, i) => (
              <span key={i} style={{ "--i": i } as CSSProperties}>
                {ch}
              </span>
            ))
          : text}
      </span>
    )
  const fx = p as SceneFx
  return (
    <span className="fxp-look" style={lookCss(fx)}>
      <span className="fxp-look-sky" />
      <span className="fxp-look-sun" />
      <span className="fxp-look-hill" />
      {!!fx.vignette && <span className="fxp-look-vig" style={{ opacity: Math.min(1, fx.vignette * 1.4) }} />}
      {!!fx.grain && <span className="fxp-look-grain" style={{ opacity: Math.min(0.9, 0.2 + fx.grain) }} />}
      {!!fx.focus && <span className="fxp-look-dof" />}
    </span>
  )
}
