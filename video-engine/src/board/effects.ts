// The canvas's effects, the way a motion tool's effects menu lists them: Basic (a shadow, a blur, a fill, a stroke),
// Motion (a lower frame rate, a text animator, typing on, copies, one word after another, a light sweep, a drift, a
// scale, a focus pull, an exit), Color Correction (over the whole video), Stylize (halftone, dither, rough or blobby
// edges, glass and depth for a title; glow, noise, colour fringes, depth of field over the whole video), and a
// generated film's own ways in. An effect is a layer of its video: linked to a title (or to the whole video) it changes
// it; one effect can drive many titles, in many videos.
//
// Each effect owns some of its target's settings (its `group`): a title has one way in, one fill, one shadow…; linking
// an effect that owns the same thing takes the old one off first. What an effect sets is what the engine already draws
// (comp.ts, textanim.ts, textfx.ts, fx.tsx; a generated film's own variants and its words' looks, compose.ts, so its
// gates still decide the rest), and taking it off puts back exactly what was there. A few the menu lists aren't drawn
// by the engine yet (`soon`): they show, and say so.
import { TEXT_ANIMS, type TextAnim } from "../studio/textanim"
import { FX_PRESETS, type Focus, type Grade, type SceneFx } from "../studio/fx"
import { fit } from "../studio/compose"
import { recut } from "../studio/FlowTools"
import { newPaint, type Paint } from "../studio/paint"
import { tidyFx, type TextFx } from "../studio/textfx"
import type { Comp, Enter, TextLayer, Tween } from "../studio/comp"
import type { Flow } from "../studio/flow"
import type { Icon } from "../ui"
import {
  Aperture,
  BlendSquares,
  Blobby,
  Blur,
  Brightness,
  Chroma,
  Clock,
  Contrast,
  Counter,
  CursorText,
  Dither,
  Drift,
  Duplicate,
  Exit,
  Extrude,
  Focus as FocusIcon,
  Glass,
  GlowRings,
  Halftone,
  Hash,
  Lightning,
  Noise,
  Outline,
  Palette,
  PlaySquare,
  Prism,
  Roughen,
  Route,
  ScaleUp,
  Shadow,
  Sharpen,
  Sparkle,
  Square,
  Target,
  TextAlignLeft,
  TextT,
} from "../icons"
import { flowAt, type SocketKind, type Target as FxTarget } from "./model"

export type Section = "basic" | "motion" | "color" | "stylize" | "words"
/** The menu's sections, in its order; each its own colour (its effects' glyphs and chips). */
export const SECTIONS: { id: Section; name: string; color: string }[] = [
  { id: "basic", name: "Basic", color: "#8b6cf6" },
  { id: "motion", name: "Motion", color: "#3d7bff" },
  { id: "color", name: "Color Correction", color: "#13a9b8" },
  { id: "stylize", name: "Stylize", color: "#e0449b" },
  { id: "words", name: "Generated words", color: "#e0901a" },
]
export const sectionOf = (s: Section) => SECTIONS.find((x) => x.id === s)!

export type AmountParams = { amount: number }
export type FillParams = { kind: "linear" | "radial" | "angular"; a: string; b: string; angle: number; drift: boolean }
export type StrokeParams = { color: string }
export type FpsParams = { fps: number }
export type EchoParams = { copies: number }
export type EntranceParams = { at: number; dur: number }
export type DriftParams = { dir: "up" | "down" | "left" | "right"; dist: number; dur: number; at: number }
export type ScaleParams = { from: number; to: number; dur: number; at: number }
export type FocusParams = { from: number; dur: number; at: number }
export type OutParams = { kind: Enter; dur: number }
export type BCParams = { exposure: number; contrast: number }
export type HSParams = { saturation: number; warmth: number }
export type WordsParams = { variant: string }
export type Params = AmountParams | FillParams | StrokeParams | FpsParams | EchoParams | EntranceParams | DriftParams | ScaleParams | FocusParams | OutParams | BCParams | HSParams | WordsParams | TextAnim | SceneFx | Focus | Record<string, never>

/** What an effect goes onto: a title of the Studio's own (`text`), any title (`title`: a Studio title or a generated
    film's words), a generated film's words only, or the whole video. */
export type On = "text" | "title" | "words" | "video"

export type FxId =
  | "shadow"
  | "blur"
  | "fill"
  | "stroke"
  | "framerate"
  | "animator"
  | "typeon"
  | "counter"
  | "echo"
  | "path"
  | "tracker"
  | "stagger"
  | "ascii"
  | "timedisp"
  | "sweep"
  | "drift"
  | "scale"
  | "focus"
  | "exit"
  | "hs"
  | "vignette"
  | "bc"
  | "blend"
  | "look"
  | "sharpen"
  | "halftone"
  | "chroma"
  | "noise"
  | "glow"
  | "dither"
  | "rough"
  | "blob"
  | "glass"
  | "extrude"
  | "dof"
  | "words"
export type Effect = {
  id: FxId
  section: Section
  name: string
  hint: string
  icon: Icon
  on: On
  /** what of its target it owns: two effects that own the same thing never sit on one target */
  group: string
  params: Params
  /** starting points, picked in its properties */
  presets?: { name: string; params: Params }[]
  /** listed, not drawn by the engine yet */
  soon?: true
}

const EXPO = "cubic-bezier(0.16, 1, 0.3, 1)"
const GLIDE = "cubic-bezier(0.45, 0, 0.55, 1)"
const amount = (a: number) => ({ amount: a }) satisfies AmountParams
const strengths = (...list: [string, number][]) => list.map(([name, a]) => ({ name, params: amount(a) }))

export const EFFECTS: Effect[] = [
  // basic: how a title looks
  { id: "shadow", section: "basic", name: "Shadow", hint: "A soft shadow under the letters, lifting them off the picture.", icon: Shadow, on: "title", group: "shadow", params: amount(0.5), presets: strengths(["Soft", 0.25], ["Lifted", 0.5], ["Deep", 0.9]) },
  { id: "blur", section: "basic", name: "Blur", hint: "Soft, all the time it's on.", icon: Blur, on: "text", group: "blur", params: amount(0.6) },
  { id: "fill", section: "basic", name: "Fill", hint: "A gradient through the letters, drifting if you like.", icon: Square, on: "text", group: "fill", params: { kind: "linear", a: "#7c9cff", b: "#ff6fae", angle: 0, drift: true } satisfies FillParams },
  { id: "stroke", section: "basic", name: "Stroke", hint: "Only the letters' edges.", icon: Outline, on: "text", group: "stroke", params: { color: "" } satisfies StrokeParams },
  // motion: how a title comes in, moves, leaves
  {
    id: "framerate",
    section: "motion",
    name: "Framerate",
    hint: "Its motion in steps, at fewer frames a second: a stop-motion feel.",
    icon: PlaySquare,
    on: "title",
    group: "fps",
    params: { fps: 8 } satisfies FpsParams,
    presets: [
      { name: "Choppy", params: { fps: 6 } satisfies FpsParams },
      { name: "Stop motion", params: { fps: 8 } satisfies FpsParams },
      { name: "Animated", params: { fps: 12 } satisfies FpsParams },
    ],
  },
  { id: "animator", section: "motion", name: "Text Animator", hint: "Piece by piece: by letter, word or line, from an offset, a turn, a blur.", icon: TextT, on: "text", group: "in", params: TEXT_ANIMS[0].anim, presets: TEXT_ANIMS.map((a) => ({ name: a.name, params: a.anim })) },
  { id: "typeon", section: "motion", name: "Type On", hint: "Typed out, with a caret.", icon: CursorText, on: "text", group: "in", params: { at: 0.3, dur: 1.2 } satisfies EntranceParams },
  { id: "counter", section: "motion", name: "Counter", hint: "Numbers in the title count up to themselves.", icon: Counter, on: "text", group: "count", params: {}, soon: true },
  { id: "echo", section: "motion", name: "Duplicator", hint: "Copies of the title stacked under it, each fainter.", icon: Duplicate, on: "title", group: "echo", params: { copies: 2 } satisfies EchoParams },
  { id: "path", section: "motion", name: "Follow Path", hint: "Travels along a path you draw.", icon: Route, on: "text", group: "path", params: {}, soon: true },
  { id: "tracker", section: "motion", name: "Tracker", hint: "Sticks to something moving in the picture.", icon: Target, on: "text", group: "track", params: {}, soon: true },
  { id: "stagger", section: "motion", name: "Stagger", hint: "One word after another.", icon: TextAlignLeft, on: "text", group: "in", params: { at: 0.3, dur: 1 } satisfies EntranceParams },
  { id: "ascii", section: "motion", name: "ASCII", hint: "Letters drawn out of characters.", icon: Hash, on: "text", group: "ascii", params: {}, soon: true },
  { id: "timedisp", section: "motion", name: "Time Displacement", hint: "Parts of it running behind the rest.", icon: Clock, on: "text", group: "time", params: {}, soon: true },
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
  { id: "hs", section: "color", name: "Hue & Saturation", hint: "Richer or quieter colour, warmer or cooler.", icon: Contrast, on: "video", group: "hs", params: { saturation: 0.15, warmth: 0.1 } satisfies HSParams },
  { id: "vignette", section: "color", name: "Vignette", hint: "The edges fall into shadow.", icon: Aperture, on: "video", group: "vignette", params: amount(0.5) },
  { id: "bc", section: "color", name: "Brightness & Contrast", hint: "Lighter or darker, flatter or punchier.", icon: Brightness, on: "video", group: "bc", params: { exposure: 0.05, contrast: 0.2 } satisfies BCParams },
  { id: "blend", section: "color", name: "Blend", hint: "The title mixed into the picture under it: screen, multiply, overlay.", icon: BlendSquares, on: "text", group: "blend", params: {}, soon: true },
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
  // stylize: a title's look, or over the whole video
  { id: "sharpen", section: "stylize", name: "Sharpen", hint: "Crisper edges over the whole video.", icon: Sharpen, on: "video", group: "sharpen", params: {}, soon: true },
  { id: "halftone", section: "stylize", name: "Halftone", hint: "The letters made of dots, like print.", icon: Halftone, on: "title", group: "fill", params: amount(0.4), presets: strengths(["Fine", 0.1], ["Print", 0.4], ["Coarse", 0.85]) },
  { id: "chroma", section: "stylize", name: "Chromatic Aberration", hint: "Colour splits at the edges.", icon: Chroma, on: "video", group: "chroma", params: amount(0.4) },
  { id: "noise", section: "stylize", name: "Noise", hint: "Fine grain that moves like film.", icon: Noise, on: "video", group: "noise", params: amount(0.35) },
  { id: "glow", section: "stylize", name: "Glow", hint: "Only the bright parts bloom.", icon: GlowRings, on: "video", group: "glow", params: amount(0.5) },
  { id: "dither", section: "stylize", name: "Dither", hint: "The letters made of a checker of pixels.", icon: Dither, on: "title", group: "fill", params: amount(0.3), presets: strengths(["Fine", 0.05], ["Pixel", 0.3], ["Chunky", 0.8]) },
  { id: "rough", section: "stylize", name: "Roughen Edges", hint: "Torn, uneven edges, like a stamp.", icon: Roughen, on: "title", group: "rough", params: amount(0.5), presets: strengths(["Worn", 0.2], ["Stamped", 0.5], ["Torn", 0.9]) },
  { id: "blob", section: "stylize", name: "Blobby", hint: "Letters melted into soft blobs.", icon: Blobby, on: "title", group: "blob", params: amount(0.4), presets: strengths(["Soft", 0.2], ["Melted", 0.5], ["Puddle", 0.9]) },
  { id: "glass", section: "stylize", name: "Glass", hint: "See-through letters with a bright edge.", icon: Glass, on: "title", group: "fill", params: amount(0.6) },
  { id: "extrude", section: "stylize", name: "Extrude", hint: "Letters with depth, their sides going back.", icon: Extrude, on: "title", group: "extrude", params: amount(0.5), presets: strengths(["Shallow", 0.2], ["Block", 0.5], ["Deep", 0.95]) },
  { id: "dof", section: "stylize", name: "Depth of Field", hint: "A band in focus that racks across the frame.", icon: Prism, on: "video", group: "dof", params: { at: 0.35, to: 0.62, size: 0.28, blur: 0.6, angle: -6 } satisfies Focus },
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
/** Whether an effect goes onto this kind of target. */
export const fits = (e: Effect, kind: SocketKind) => !e.soon && (e.on === kind || (e.on === "title" && (kind === "text" || kind === "words")))
/** What an effect goes onto, in a few words. */
export const onWords = (e: Effect) => (e.on === "video" ? "a whole video" : e.on === "words" ? "a generated film's words" : e.on === "text" ? "a title of your own" : "a title")
/** Two effects that can't both be on one target: they own the same thing (a Look owns a video's whole grade). */
export const clash = (a: Effect, b: Effect) => a.group === b.group || (a.on === "video" && b.on === "video" && (a.group === "look" || b.group === "look"))

/* ---------------- a title's own look (textfx.ts), on a title of the Studio's or a generated film's words ---------------- */

/** each look effect's setting in a title's look */
export const LOOK_KEY: Partial<Record<FxId, keyof TextFx>> = { shadow: "shadow", halftone: "halftone", dither: "dither", glass: "glass", extrude: "extrude", rough: "rough", blob: "blob", echo: "echo", framerate: "fps" }
const FILLS = new Set<FxId>(["halftone", "dither", "glass"])
const lookValue = (id: FxId, p: Params) => (id === "echo" ? (p as EchoParams).copies : id === "framerate" ? (p as FpsParams).fps : (p as AmountParams).amount)

/** a generated film's words' look (its plan's style.fx), by its scene */
export function wordsFx(c: Comp, sceneId: string): TextFx | undefined {
  const s = c.scenes.find((x) => x.id === sceneId)
  const o = s && flowAt(c, s)
  return o?.f.style?.fx?.[o.j] ?? undefined
}
/** a generated film's words given another look: only its plan's style changes (no timing does), its scenes re-cut */
export function setWordsFx(c: Comp, sceneId: string, fn: (fx: TextFx | undefined) => TextFx | undefined): Comp {
  const s = c.scenes.find((x) => x.id === sceneId)
  const o = s && flowAt(c, s)
  if (!o) return c
  const f: Flow = o.f
  const list = Array.from({ length: f.scenes.length }, (_, k) => f.style?.fx?.[k] ?? null)
  list[o.j] = tidyFx(fn(list[o.j] ?? undefined)) ?? null
  const style = { ...(f.style ?? {}), fx: list.some(Boolean) ? list : undefined }
  return recut(c, { ...f, style })
}

/* ---------------- putting an effect on, taking it off ---------------- */

const KEYS: Partial<Record<FxId, (keyof TextLayer)[]>> = {
  fill: ["paint"],
  stroke: ["outline", "color"],
  blur: ["blur"],
  animator: ["enter", "animation"],
  typeon: ["enter", "entry"],
  stagger: ["enter", "entry"],
  sweep: ["enter", "entry"],
  exit: ["exit"],
}
const FX_KEYS: Partial<Record<FxId, (keyof SceneFx)[]>> = { vignette: ["vignette"], glow: ["bloom"], noise: ["grain"], chroma: ["split"], dof: ["focus"] }
const GRADE_KEYS: Partial<Record<FxId, (keyof Grade)[]>> = { bc: ["exposure", "contrast"], hs: ["saturation", "warmth"] }

export const editText = (c: Comp, t: FxTarget, fn: (l: TextLayer, sceneDur: number) => TextLayer): Comp =>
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

/** What a title's look had before a look effect went on (its own setting, and a fill's gradient). */
type LookWas = { v?: number; paint?: Paint[] }

/** The target with the effect on it, and what it had before (kept from the first time: retuning an effect never loses
    what taking it off should put back). */
export function apply(c: Comp, t: FxTarget, e: Effect, p: Params, was: unknown, linkId: string): { comp: Comp; was: unknown } {
  if (e.soon) return { comp: c, was }
  // a title's look: its setting in the title's look (a Studio title's `fx`, a generated film's style.fx)
  const lk = LOOK_KEY[e.id]
  if (lk) {
    const value = lookValue(e.id, p)
    if (t.kind === "words") {
      const before: LookWas = (was as LookWas | undefined) ?? { v: wordsFx(c, t.scene)?.[lk] as number | undefined }
      return { comp: setWordsFx(c, t.scene, (fx) => ({ ...fx, [lk]: value })), was: before }
    }
    if (t.kind !== "text") return { comp: c, was }
    let before = was as LookWas | undefined
    const comp = editText(c, t, (l) => {
      if (!before) before = { v: l.fx?.[lk] as number | undefined, ...(FILLS.has(e.id) && l.paint ? { paint: l.paint } : {}) }
      return { ...l, fx: tidyFx({ ...l.fx, [lk]: value }), ...(FILLS.has(e.id) ? { paint: undefined } : {}) }
    })
    return { comp, was: before }
  }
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
      case "blur":
        return { ...l, blur: (p as AmountParams).amount }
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
export function clear(c: Comp, t: FxTarget, e: Effect, was: unknown, linkId: string): Comp {
  if (e.soon) return c
  const lk = LOOK_KEY[e.id]
  if (lk) {
    const w = (was ?? {}) as LookWas
    if (t.kind === "words") return setWordsFx(c, t.scene, (fx) => ({ ...fx, [lk]: w.v }))
    return editText(c, t, (l) => ({ ...l, fx: tidyFx({ ...l.fx, [lk]: w.v }), ...(w.paint ? { paint: w.paint } : {}) }))
  }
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
  if (e.soon) return "coming soon"
  switch (e.id) {
    case "fill": {
      const f = p as FillParams
      return `${f.kind} · ${f.drift ? "drifting" : "still"}`
    }
    case "stroke":
      return (p as StrokeParams).color || "the title's colour"
    case "framerate":
      return `${(p as FpsParams).fps} frames a second`
    case "echo": {
      const n = (p as EchoParams).copies
      return `${n} ${n === 1 ? "copy" : "copies"}`
    }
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
    default: {
      const named = e.presets?.find((x) => JSON.stringify(x.params) === JSON.stringify(p))
      return named?.name ?? pct((p as AmountParams).amount ?? 0)
    }
  }
}

/** a video effect's look as a SceneFx (for its preview) */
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

/** a look effect's setting as a title's look (for its preview) */
export const lookOf = (e: Effect, p: Params): TextFx | null => {
  const k = LOOK_KEY[e.id]
  return k ? ({ [k]: lookValue(e.id, p) } as TextFx) : null
}
