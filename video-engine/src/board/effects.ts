// The canvas's effects, the way a motion tool's effects menu groups them: Appearance (fill, stroke, a plate, blur,
// fade), Motion (a text animator, typing on, a stagger, a light sweep, drifting, scaling, focusing, leaving), Color
// correction and Stylize (over the whole video), and a generated film's own ways in. An effect is a layer of its
// video: linked to a title (or to the whole video) it changes it; one effect can drive many titles, in many videos.
//
// Each effect owns some of its target's settings (its `group`): a title has one way in, one fill, one drift…; linking
// an effect that owns the same thing takes the old one off first. What an effect sets is what the engine already draws
// (comp.ts, textanim.ts, fx.tsx; a generated film's own variants, compose.ts, so its gates still decide the rest), and
// taking it off puts back exactly what was there.
import { TEXT_ANIMS, type TextAnim } from "../studio/textanim"
import { FX_PRESETS, type Focus, type Grade, type SceneFx } from "../studio/fx"
import { fit } from "../studio/compose"
import { recut } from "../studio/FlowTools"
import { newPaint, type Paint } from "../studio/paint"
import type { Comp, Enter, TextLayer, Tween } from "../studio/comp"
import type { Flow } from "../studio/flow"
import type { Icon } from "../ui"
import { Aperture, Blur, Brightness, Contrast, Drift, Exit, Focus as FocusIcon, Glow, Keyboard, Lightning, Noise, Outline, Palette, Prism, Rainbow, ScaleUp, Sparkle, Square, TextAlignLeft, TextColor, TextT, Transparency } from "../icons"
import { flowAt, type SocketKind, type Target } from "./model"

export type Section = "appearance" | "motion" | "color" | "stylize" | "words"
/** The menu's sections, in its order; each its own colour (its effects' layers, chips and links). */
export const SECTIONS: { id: Section; name: string; color: string }[] = [
  { id: "appearance", name: "Appearance", color: "#a78bfa" },
  { id: "motion", name: "Motion", color: "#4a86ff" },
  { id: "color", name: "Color correction", color: "#22c5d6" },
  { id: "stylize", name: "Stylize", color: "#2fb383" },
  { id: "words", name: "Generated words", color: "#ff6fae" },
]
export const sectionOf = (s: Section) => SECTIONS.find((x) => x.id === s)!

export type FillParams = { kind: "linear" | "radial" | "angular"; a: string; b: string; angle: number; drift: boolean }
export type StrokeParams = { color: string }
export type AmountParams = { amount: number }
export type EntranceParams = { at: number; dur: number }
export type DriftParams = { dir: "up" | "down" | "left" | "right"; dist: number; dur: number; at: number }
export type ScaleParams = { from: number; to: number; dur: number; at: number }
export type FocusParams = { from: number; dur: number; at: number }
export type OutParams = { kind: Enter; dur: number }
export type BCParams = { exposure: number; contrast: number }
export type HSParams = { saturation: number; warmth: number }
export type WordsParams = { variant: string }
export type Params = FillParams | StrokeParams | AmountParams | EntranceParams | DriftParams | ScaleParams | FocusParams | OutParams | BCParams | HSParams | WordsParams | TextAnim | SceneFx | Focus | Record<string, never>

export type FxId = "fill" | "stroke" | "plate" | "blur" | "fade" | "animator" | "typeon" | "stagger" | "sweep" | "drift" | "scale" | "focus" | "exit" | "bc" | "hs" | "vignette" | "look" | "glow" | "noise" | "chroma" | "dof" | "words"
export type Effect = {
  id: FxId
  section: Section
  name: string
  hint: string
  icon: Icon
  /** what it goes onto: a title, a generated film's words, or the whole video */
  on: SocketKind
  /** what of its target it owns: two effects that own the same thing never sit on one target */
  group: string
  params: Params
  /** starting points, picked in its settings */
  presets?: { name: string; params: Params }[]
}

const EXPO = "cubic-bezier(0.16, 1, 0.3, 1)"
const GLIDE = "cubic-bezier(0.45, 0, 0.55, 1)"

export const EFFECTS: Effect[] = [
  // appearance: how a title looks
  { id: "fill", section: "appearance", name: "Fill", hint: "A gradient through the letters, drifting if you like.", icon: TextColor, on: "text", group: "fill", params: { kind: "linear", a: "#7c9cff", b: "#ff6fae", angle: 0, drift: true } satisfies FillParams },
  { id: "stroke", section: "appearance", name: "Stroke", hint: "Only the letters' edges.", icon: Outline, on: "text", group: "stroke", params: { color: "" } satisfies StrokeParams },
  { id: "plate", section: "appearance", name: "Plate", hint: "A soft dark plate behind the words, to read over anything.", icon: Square, on: "text", group: "plate", params: {} },
  { id: "blur", section: "appearance", name: "Blur", hint: "Soft, all the time it's on.", icon: Blur, on: "text", group: "blur", params: { amount: 0.6 } satisfies AmountParams },
  { id: "fade", section: "appearance", name: "Fade", hint: "See-through, all the time it's on.", icon: Transparency, on: "text", group: "fade", params: { amount: 0.55 } satisfies AmountParams },
  // motion: how a title comes in, moves, leaves
  { id: "animator", section: "motion", name: "Text Animator", hint: "Piece by piece: by letter, word or line, from an offset, a turn, a blur.", icon: TextT, on: "text", group: "in", params: TEXT_ANIMS[0].anim, presets: TEXT_ANIMS.map((a) => ({ name: a.name, params: a.anim })) },
  { id: "typeon", section: "motion", name: "Type On", hint: "Typed out, with a caret.", icon: Keyboard, on: "text", group: "in", params: { at: 0.3, dur: 1.2 } satisfies EntranceParams },
  { id: "stagger", section: "motion", name: "Stagger", hint: "One word after another.", icon: TextAlignLeft, on: "text", group: "in", params: { at: 0.3, dur: 1 } satisfies EntranceParams },
  { id: "sweep", section: "motion", name: "Light Sweep", hint: "Dim words, lit by a light passing across them.", icon: Lightning, on: "text", group: "in", params: { at: 0.3, dur: 1.4 } satisfies EntranceParams },
  { id: "drift", section: "motion", name: "Drift", hint: "Moves a little the whole time it's on.", icon: Drift, on: "text", group: "drift", params: { dir: "up", dist: 0.018, dur: 0, at: 0 } satisfies DriftParams },
  {
    id: "scale",
    section: "motion",
    name: "Scale",
    hint: "Grows or settles: a slow push, or landing big and settling.",
    icon: ScaleUp,
    on: "text",
    group: "scale",
    params: { from: 1, to: 1.08, dur: 0, at: 0 } satisfies ScaleParams,
    presets: [
      { name: "Slow push", params: { from: 1, to: 1.08, dur: 0, at: 0 } satisfies ScaleParams },
      { name: "Settle", params: { from: 1.14, to: 1, dur: 1.4, at: 0 } satisfies ScaleParams },
      { name: "Pull back", params: { from: 1.06, to: 0.96, dur: 0, at: 0 } satisfies ScaleParams },
    ],
  },
  { id: "focus", section: "motion", name: "Focus Pull", hint: "Out of a soft blur into focus.", icon: FocusIcon, on: "text", group: "focus", params: { from: 1.2, dur: 1.1, at: 0 } satisfies FocusParams },
  { id: "exit", section: "motion", name: "Exit", hint: "How it leaves before the scene ends.", icon: Exit, on: "text", group: "exit", params: { kind: "fade", dur: 0.5 } satisfies OutParams },
  // color correction: over the whole video
  { id: "bc", section: "color", name: "Brightness & Contrast", hint: "Lighter or darker, flatter or punchier.", icon: Brightness, on: "video", group: "bc", params: { exposure: 0.05, contrast: 0.2 } satisfies BCParams },
  { id: "hs", section: "color", name: "Hue & Saturation", hint: "Richer or quieter colour, warmer or cooler.", icon: Rainbow, on: "video", group: "hs", params: { saturation: 0.15, warmth: 0.1 } satisfies HSParams },
  { id: "vignette", section: "color", name: "Vignette", hint: "The edges fall into shadow.", icon: Aperture, on: "video", group: "vignette", params: { amount: 0.5 } satisfies AmountParams },
  {
    id: "look",
    section: "color",
    name: "Look",
    hint: "A whole grade in one: cinematic, dreamy, retro, noir…",
    icon: Palette,
    on: "video",
    group: "look",
    params: FX_PRESETS.find((p) => p.id === "cinematic")!.fx,
    presets: FX_PRESETS.filter((p) => p.id !== "clean").map((p) => ({ name: p.name, params: p.fx })),
  },
  // stylize: over the whole video
  { id: "glow", section: "stylize", name: "Glow", hint: "Only the bright parts bloom.", icon: Glow, on: "video", group: "glow", params: { amount: 0.5 } satisfies AmountParams },
  { id: "noise", section: "stylize", name: "Noise", hint: "Fine grain that moves like film.", icon: Noise, on: "video", group: "noise", params: { amount: 0.35 } satisfies AmountParams },
  { id: "chroma", section: "stylize", name: "Chromatic Aberration", hint: "Colour splits at the edges.", icon: Prism, on: "video", group: "chroma", params: { amount: 0.4 } satisfies AmountParams },
  { id: "dof", section: "stylize", name: "Depth of Field", hint: "A band in focus that racks across the frame.", icon: Contrast, on: "video", group: "dof", params: { at: 0.35, to: 0.62, size: 0.28, blur: 0.6, angle: -6 } satisfies Focus },
  // a generated film's own ways in
  {
    id: "words",
    section: "words",
    name: "Word Entrance",
    hint: "How a generated film's words come in: the generator's own moves.",
    icon: Sparkle,
    on: "words",
    group: "in",
    params: { variant: "pop" } satisfies WordsParams,
    presets: (
      [
        ["pullback", "Pull back"],
        ["wipe", "Wipe"],
        ["rise", "Rise"],
        ["word", "Word by word"],
        ["type", "Type"],
        ["swipe", "Swipe"],
        ["pop", "Pop"],
      ] as const
    ).map(([variant, name]) => ({ name, params: { variant } satisfies WordsParams })),
  },
]
export const effectOf = (id: string) => EFFECTS.find((e) => e.id === id)
export const fits = (e: Effect, kind: SocketKind) => e.on === kind
/** Two effects that can't both be on one target: they own the same thing (a Look owns the whole grade). */
export const clash = (a: Effect, b: Effect) => a.on === b.on && (a.group === b.group || (a.on === "video" && (a.group === "look" || b.group === "look")))

/* ---------------- putting an effect on, taking it off ---------------- */

const KEYS: Partial<Record<FxId, (keyof TextLayer)[]>> = {
  fill: ["paint"],
  stroke: ["outline", "color"],
  plate: ["plate"],
  blur: ["blur"],
  fade: ["opacity"],
  animator: ["enter", "animation"],
  typeon: ["enter", "entry"],
  stagger: ["enter", "entry"],
  sweep: ["enter", "entry"],
  exit: ["exit"],
}
const FX_KEYS: Partial<Record<FxId, (keyof SceneFx)[]>> = { vignette: ["vignette"], glow: ["bloom"], noise: ["grain"], chroma: ["split"], dof: ["focus"] }
const GRADE_KEYS: Partial<Record<FxId, (keyof Grade)[]>> = { bc: ["exposure", "contrast"], hs: ["saturation", "warmth"] }

const editText = (c: Comp, t: Target, fn: (l: TextLayer, sceneDur: number) => TextLayer): Comp =>
  t.kind !== "text" ? c : { ...c, scenes: c.scenes.map((s) => (s.id !== t.scene ? s : { ...s, layers: s.layers.map((l) => (l.id === t.layer && l.kind === "text" ? fn(l, s.duration) : l)) })) }
const pick = <T extends object, K extends keyof T>(o: T, keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, o[k]])) as Pick<T, K>

/** a generated film's words given another of its own variants (null: the engine's choice), the film fitted again and
    only that film's scenes re-cut */
function setVariant(c: Comp, sceneId: string, variant: string | null): Comp {
  const s = c.scenes.find((x) => x.id === sceneId)
  const o = s && flowAt(c, s)
  if (!o) return c
  const f: Flow = o.f
  const variants = Array.from({ length: f.scenes.length }, (_, k) => (k === o.j ? variant : (f.style?.variants?.[k] ?? null)))
  return recut(c, fit({ ...f, style: { ...(f.style ?? {}), variants } }))
}
const variantOf = (c: Comp, sceneId: string): string | null => {
  const s = c.scenes.find((x) => x.id === sceneId)
  const o = s && flowAt(c, s)
  return o?.f.style?.variants?.[o.j] ?? null
}

/** the gradient a Fill draws, across the title's own box */
function fillPaint(p: FillParams): Paint {
  const base = newPaint(p.kind, p.a)
  const r = (p.angle * Math.PI) / 180
  const dx = Math.cos(r) / 2
  const dy = Math.sin(r) / 2
  return {
    ...base,
    id: "fx-fill",
    stops: [
      { at: 0, color: p.a, alpha: 1 },
      { at: 1, color: p.b, alpha: 1 },
    ],
    from: p.kind === "linear" ? { x: 0.5 - dx, y: 0.5 - dy } : { x: 0.5, y: 0.5 },
    to: p.kind === "linear" ? { x: 0.5 + dx, y: 0.5 + dy } : { x: 0.5 + dx * 1.4, y: 0.5 + dy * 1.4 },
    ...(p.drift ? { drift: { kind: p.kind === "angular" ? ("spin" as const) : ("orbit" as const), period: 6, amount: 0.35 } } : {}),
  }
}

/** The motion blocks a link put on a title carry its id, so they come off with it and nothing else does. */
const mark = (linkId: string) => `fx:${linkId}:`

/** The target with the effect on it, and what it had before (kept from the first time: retuning an effect never loses
    what taking it off should put back). */
export function apply(c: Comp, t: Target, e: Effect, p: Params, was: unknown, linkId: string): { comp: Comp; was: unknown } {
  if (e.on === "video") {
    if (t.kind !== "video") return { comp: c, was }
    const fx = c.fx ?? {}
    if (e.id === "look") return { comp: { ...c, fx: { ...(p as SceneFx) } }, was: was === undefined ? (c.fx ?? null) : was }
    const gk = GRADE_KEYS[e.id]
    if (gk) {
      const before = was === undefined ? (fx.grade ? pick(fx.grade, gk) : {}) : was
      const grade: Grade = { exposure: 0, contrast: 0, saturation: 0, warmth: 0, ...fx.grade, ...(p as Partial<Grade>) }
      return { comp: { ...c, fx: { ...fx, grade } }, was: before }
    }
    const k = FX_KEYS[e.id]!
    const before = was === undefined ? pick(fx, k) : was
    const value = e.id === "dof" ? (p as Focus) : (p as AmountParams).amount
    return { comp: { ...c, fx: { ...fx, [k[0]]: value } }, was: before }
  }
  if (e.on === "words") {
    if (t.kind !== "words") return { comp: c, was }
    return { comp: setVariant(c, t.scene, (p as WordsParams).variant), was: was === undefined ? variantOf(c, t.scene) : was }
  }
  let before = was
  const comp = editText(c, t, (l, dur) => {
    const keys = KEYS[e.id]
    if (before === undefined) before = keys ? pick(l, keys) : null
    switch (e.id) {
      case "fill":
        return { ...l, paint: [fillPaint(p as FillParams)] }
      case "stroke":
        return { ...l, outline: true, color: (p as StrokeParams).color || ((before as Partial<TextLayer>).color ?? l.color) }
      case "plate":
        return { ...l, plate: true }
      case "blur":
        return { ...l, blur: (p as AmountParams).amount }
      case "fade":
        return { ...l, opacity: (p as AmountParams).amount }
      case "animator":
        return { ...l, enter: "custom", animation: p as TextAnim }
      case "typeon":
      case "stagger":
      case "sweep": {
        const q = p as EntranceParams
        return { ...l, enter: e.id === "typeon" ? "type" : e.id === "stagger" ? "words" : "sweep", entry: { at: q.at, dur: q.dur } }
      }
      case "exit": {
        const o = p as OutParams
        return { ...l, exit: { kind: o.kind, dur: o.dur, at: Math.max(0, dur - o.dur - 0.15), ease: EXPO } }
      }
      default: {
        // a motion block of its own, put on again
        const own = (l.tweens ?? []).filter((x) => !x.id.startsWith(mark(linkId)))
        let block: Tween
        if (e.id === "drift") {
          const d = p as DriftParams
          const v = d.dir === "up" ? [0, d.dist] : d.dir === "down" ? [0, -d.dist] : d.dir === "left" ? [d.dist, 0] : [-d.dist, 0]
          const len = d.dur > 0 ? d.dur : Math.max(0.5, dur - d.at)
          block = { id: `${mark(linkId)}0`, prop: "position", at: d.at, dur: len, from: v, to: v.map((x) => -x), ease: GLIDE }
        } else if (e.id === "scale") {
          const s = p as ScaleParams
          block = { id: `${mark(linkId)}0`, prop: "scale", at: s.at, dur: s.dur > 0 ? s.dur : Math.max(0.5, dur - s.at), from: [s.from], to: [s.to], ease: s.dur > 0 ? EXPO : GLIDE }
        } else {
          const f = p as FocusParams
          block = { id: `${mark(linkId)}0`, prop: "blur", at: f.at, dur: f.dur, from: [f.from], to: [0], ease: EXPO }
        }
        return { ...l, tweens: [...own, block] }
      }
    }
  })
  return { comp, was: before }
}

/** The target as it was before the effect. */
export function clear(c: Comp, t: Target, e: Effect, was: unknown, linkId: string): Comp {
  if (e.on === "video") {
    if (t.kind !== "video") return c
    if (e.id === "look") return { ...c, fx: (was as SceneFx | null) ?? undefined }
    const fx = c.fx ?? {}
    const gk = GRADE_KEYS[e.id]
    if (gk) {
      const grade = { exposure: 0, contrast: 0, saturation: 0, warmth: 0, ...fx.grade, ...Object.fromEntries(gk.map((k) => [k, (was as Partial<Grade> | null)?.[k] ?? 0])) }
      const any = Object.values(grade).some((v) => v)
      return { ...c, fx: { ...fx, grade: any ? grade : undefined } }
    }
    const k = FX_KEYS[e.id]![0]
    return { ...c, fx: { ...fx, [k]: (was as Partial<SceneFx> | null)?.[k] } }
  }
  if (e.on === "words") return t.kind === "words" ? setVariant(c, t.scene, (was as string | null | undefined) ?? null) : c
  return editText(c, t, (l) => {
    if (KEYS[e.id]) {
      const w = (was ?? {}) as Partial<TextLayer>
      const back = { ...l, ...w }
      // a title with no way in of its own comes in the way new titles do
      if (KEYS[e.id]!.includes("enter") && !w.enter) back.enter = "rise"
      return back
    }
    return { ...l, tweens: (l.tweens ?? []).filter((x) => !x.id.startsWith(mark(linkId))) }
  })
}

/* ---------------- what an effect's layer says ---------------- */

const pct = (x: number) => `${Math.round(x * 100)}%`
/** An effect's settings in a few words. */
export function summary(e: Effect, p: Params): string {
  switch (e.id) {
    case "fill": {
      const f = p as FillParams
      return `${f.kind} · ${f.drift ? "drifting" : "still"}`
    }
    case "stroke":
      return (p as StrokeParams).color || "the title's colour"
    case "plate":
      return "a soft dark plate"
    case "blur":
    case "fade":
    case "vignette":
    case "glow":
    case "noise":
    case "chroma":
      return pct((p as AmountParams).amount)
    case "animator": {
      const a = p as TextAnim
      const preset = TEXT_ANIMS.find((x) => JSON.stringify(x.anim) === JSON.stringify(a))
      return preset?.name ?? `${{ all: "the title", line: "by line", word: "by word", char: "by letter" }[a.by]} · ${a.dur.toFixed(2)} s`
    }
    case "typeon":
    case "stagger":
    case "sweep": {
      const q = p as EntranceParams
      return `${q.dur.toFixed(1)} s from ${q.at.toFixed(1)} s`
    }
    case "drift": {
      const d = p as DriftParams
      return `${d.dir} · ${d.dur > 0 ? `${d.dur.toFixed(1)} s` : "the whole scene"}`
    }
    case "scale": {
      const s = p as ScaleParams
      return `${s.from}× → ${s.to}×`
    }
    case "focus":
      return `${(p as FocusParams).dur.toFixed(1)} s`
    case "exit": {
      const o = p as OutParams
      return `${o.kind} · ${o.dur.toFixed(2)} s`
    }
    case "bc": {
      const b = p as BCParams
      return `light ${b.exposure >= 0 ? "+" : ""}${pct(b.exposure)} · contrast ${b.contrast >= 0 ? "+" : ""}${pct(b.contrast)}`
    }
    case "hs": {
      const h = p as HSParams
      return `colour ${h.saturation >= 0 ? "+" : ""}${pct(h.saturation)} · ${h.warmth >= 0 ? "warmer" : "cooler"}`
    }
    case "look": {
      const preset = FX_PRESETS.find((x) => JSON.stringify(x.fx) === JSON.stringify(p))
      return preset?.name ?? "your own grade"
    }
    case "dof":
      return `in focus at ${pct((p as Focus).at)}`
    case "words":
      return e.presets?.find((x) => (x.params as WordsParams).variant === (p as WordsParams).variant)?.name ?? (p as WordsParams).variant
  }
}

/** a Look's effects as a SceneFx (for its preview) */
export const fxOf = (e: Effect, p: Params): SceneFx => {
  switch (e.id) {
    case "look":
      return p as SceneFx
    case "bc":
    case "hs":
      return { grade: { exposure: 0, contrast: 0, saturation: 0, warmth: 0, ...(p as Partial<Grade>) } }
    case "vignette":
      return { vignette: (p as AmountParams).amount }
    case "glow":
      return { bloom: (p as AmountParams).amount }
    case "noise":
      return { grain: (p as AmountParams).amount }
    case "chroma":
      return { split: (p as AmountParams).amount }
    case "dof":
      return { focus: p as Focus }
    default:
      return {}
  }
}
