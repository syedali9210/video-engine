// An effect shown as itself, small: a word filled, stroked or on its plate, coming in the way it brings it in, moving
// or leaving the way it does; a colour correction or a stylize as a little picture with it on. The effects menu shows
// the one you point at; an effect's settings show its own, as you tune it. Each moves only while it's on screen (and
// holds still, settled, under reduced motion or when asked to).
import type { CSSProperties } from "react"
import { AnimSample } from "../studio/Kit"
import type { TextAnim } from "../studio/textanim"
import type { SceneFx } from "../studio/fx"
import { textFxCss } from "../studio/textfx"
import { TextFxDefs } from "../studio/TextFxDefs"
import { fxOf, lookOf, type AmountParams, type DriftParams, type Effect, type FillParams, type FocusParams, type OutParams, type Params, type ScaleParams, type StrokeParams, type WordsParams } from "./effects"

/** a look on a picture: CSS filters close to the grade, the bloom as a glow */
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

/** a Fill's gradient as CSS, through the letters */
export const fillCss = (f: FillParams): string =>
  f.kind === "radial" ? `radial-gradient(circle at 50% 50%, ${f.a}, ${f.b})` : f.kind === "angular" ? `conic-gradient(from ${f.angle}deg, ${f.a}, ${f.b}, ${f.a})` : `linear-gradient(${f.angle + 90}deg, ${f.a}, ${f.b})`

const SAMPLE = "Launch day"

export function EffectPreview({ e, params, text = SAMPLE, big, still }: { e: Effect; params?: Params; text?: string; big?: boolean; still?: boolean }) {
  const p = params ?? e.params
  const size = big ? 30 : 16
  // a title's look (textfx.ts), drawn the way the engine draws it, in the panel's ink
  const look = lookOf(e, p)
  if (look) {
    const css = textFxCss(look, "var(--fxp-ink)")
    return (
      <>
        <TextFxDefs />
        <span className={`fxp-word fxp-look-word ${look.fps ? "fxp-steps" : ""} ${still ? "fxp-still" : ""} ${css.className}`} style={{ fontSize: size, ...css.style, ...(look.fps ? ({ "--fx-steps": Math.max(2, Math.round(look.fps * 0.9)) } as CSSProperties) : {}) }}>
          {text}
        </span>
      </>
    )
  }
  if (e.soon)
    return (
      <span className="fxp-word fxp-soon" style={{ fontSize: size }}>
        <e.icon size={big ? 28 : 18} aria-hidden />
      </span>
    )
  const word = (cls = "", style: CSSProperties = {}, body: React.ReactNode = text) => (
    <span className={`fxp-word ${still ? "fxp-still" : ""} ${cls}`} style={{ fontSize: size, ...style }}>
      {body}
    </span>
  )
  const letters = text.split("").map((ch, i) => (
    <span key={i} style={{ "--i": i } as CSSProperties}>
      {ch}
    </span>
  ))
  switch (e.id) {
    case "fill": {
      const f = p as FillParams
      return word(f.drift ? "fxp-fill-drift" : "", { backgroundImage: fillCss(f), backgroundSize: f.drift ? "220% 100%" : undefined, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" })
    }
    case "stroke":
      return word("", { color: "transparent", WebkitTextStroke: `1.2px ${(p as StrokeParams).color || "currentColor"}` })
    case "blur":
      return word("", { filter: `blur(${((p as AmountParams).amount * 2.2).toFixed(2)}px)` })
    case "animator":
      return <AnimSample anim={p as TextAnim} text={text} still={still} className="fxp-word" style={{ fontSize: size, fontWeight: 650, letterSpacing: "-0.03em" }} />
    case "typeon":
      return word("fxp-v fxp-v-type", {}, letters)
    case "stagger":
      return word(
        "fxp-v fxp-v-word",
        {},
        text.split(" ").map((w, i) => (
          <span key={i} style={{ "--i": i * 3 } as CSSProperties}>
            {w}
            {i < text.split(" ").length - 1 ? " " : ""}
          </span>
        )),
      )
    case "sweep":
      return word("fxp-sweep")
    case "drift": {
      const d = p as DriftParams
      const k = 260 * d.dist
      const v = d.dir === "up" ? [0, k] : d.dir === "down" ? [0, -k] : d.dir === "left" ? [k, 0] : [-k, 0]
      return word("fxp-motion", { "--fx-from": `${v[0]}px`, "--fx-from-y": `${v[1]}px`, "--fx-to": `${-v[0]}px`, "--fx-to-y": `${-v[1]}px` } as CSSProperties)
    }
    case "scale": {
      const s = p as ScaleParams
      return word("fxp-motion fxp-m-scale", { "--fx-from": s.from, "--fx-to": s.to } as CSSProperties)
    }
    case "focus":
      return word("fxp-motion fxp-m-blur", { "--fx-from": `${(p as FocusParams).from * 2}px`, "--fx-to": "0px" } as CSSProperties)
    case "exit": {
      const o = p as OutParams
      return word(`fxp-out fxp-out-${o.kind}`, { "--fx-dur": `${Math.max(0.2, o.dur)}s` } as CSSProperties)
    }
    case "words": {
      const v = (p as WordsParams).variant
      return word(`fxp-v fxp-v-${v}`, {}, v === "word" || v === "type" ? letters : text)
    }
    default: {
      const fx = fxOf(e, p)
      return (
        <span className={`fxp-look ${still ? "fxp-still" : ""}`} style={lookCss(fx)}>
          <span className="fxp-look-sky" />
          <span className="fxp-look-sun" />
          <span className="fxp-look-hill" />
          {!!fx.vignette && <span className="fxp-look-vig" style={{ opacity: Math.min(1, fx.vignette * 1.4) }} />}
          {!!fx.grain && <span className="fxp-look-grain" style={{ opacity: Math.min(0.9, 0.2 + fx.grain) }} />}
          {!!fx.split && <span className="fxp-look-split" style={{ opacity: Math.min(1, fx.split * 1.6) }} />}
          {!!fx.focus && <span className="fxp-look-dof" />}
        </span>
      )
    }
  }
}
