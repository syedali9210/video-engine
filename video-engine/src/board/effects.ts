// The canvas's effects, by what they do: how a title comes in, how it looks, how it moves once it's in, how it leaves,
// how a generated film's words come in, and a look over the whole video. Each is a node on the board; a wire from it
// into a title (or a video) puts the effect there, and every title wired to one node changes when the node does.
// Effects are plain settings over what the engine already draws: a title's animation (textanim.ts), its style (the
// Text panel's styles), its motion blocks and its Out (comp.ts), a generated film's own variants (compose.ts VARIANTS,
// so its gates still decide the rest), and the effects over a finished shot (fx.tsx).
import { TEXT_ANIMS, type TextAnim } from "../studio/textanim"
import { TEXT_STYLES } from "../studio/Drawers"
import { FX_PRESETS, type SceneFx } from "../studio/fx"
import { fit } from "../studio/compose"
import { recut } from "../studio/FlowTools"
import type { Comp, Enter, TextLayer, Tween } from "../studio/comp"
import type { Flow } from "../studio/flow"
import { flowAt, type SocketKind, type Target } from "./model"

export type Category = "in" | "style" | "motion" | "out" | "words" | "look"

/** The kinds of effect: each a colour of its own (on its node, its wires, its cards), what it's wired into. */
export const CATEGORIES: { id: Category; name: string; line: string; color: string; accepts: SocketKind }[] = [
  { id: "in", name: "Text in", line: "How a title comes in", color: "#4a86ff", accepts: "text" },
  { id: "style", name: "Text style", line: "How a title looks", color: "#a78bfa", accepts: "text" },
  { id: "motion", name: "Motion", line: "How a title moves once it's in", color: "#2fb383", accepts: "text" },
  { id: "out", name: "Text out", line: "How a title leaves", color: "#f5b334", accepts: "text" },
  { id: "words", name: "Generated words", line: "How a generated film's words come in", color: "#ff6fae", accepts: "words" },
  { id: "look", name: "Look", line: "A grade and finish over the whole video", color: "#22c5d6", accepts: "video" },
]
export const catOf = (c: Category) => CATEGORIES.find((x) => x.id === c)!

/** A title's style: the faces and flags the Text panel's styles set. */
export type StyleParams = Pick<TextLayer, "font" | "italic" | "outline" | "caps" | "boxed" | "plate" | "tracking"> & { size?: number; weight?: number; color?: string }
/** A motion block over the title's time in its scene: `dur` 0 runs the whole scene. */
export type MotionParams = { prop: "position" | "scale" | "opacity" | "blur"; from: number[]; to: number[]; at: number; dur: number; ease: string }
export type OutParams = { kind: Enter; dur: number }
export type WordsParams = { variant: string }
export type Params = TextAnim | StyleParams | MotionParams | OutParams | WordsParams | SceneFx

export type Effect = { id: string; cat: Category; name: string; hint: string; params: Params }

const EXPO = "cubic-bezier(0.16, 1, 0.3, 1)"
const GLIDE = "cubic-bezier(0.45, 0, 0.55, 1)"

const STYLE_KEYS = ["font", "italic", "outline", "caps", "boxed", "plate", "tracking", "size", "weight", "color"] as const

export const EFFECTS: Effect[] = [
  ...TEXT_ANIMS.map((a) => ({ id: `in-${a.id}`, cat: "in" as const, name: a.name, hint: a.hint, params: a.anim })),
  ...TEXT_STYLES.map((s) => {
    const { font, italic, outline, caps, boxed, plate, tracking, size, weight } = s.layer
    return { id: `style-${s.id}`, cat: "style" as const, name: s.name, hint: `Set as ${s.name.toLowerCase()}: ${s.sample.split("\n")[0]}`, params: { font, italic, outline, caps, boxed, plate, tracking, size, weight } as StyleParams }
  }),
  { id: "motion-drift-up", cat: "motion", name: "Drift up", hint: "Rises a little the whole time it's on.", params: { prop: "position", from: [0, 0.018], to: [0, -0.018], at: 0, dur: 0, ease: GLIDE } },
  { id: "motion-drift-across", cat: "motion", name: "Drift across", hint: "Slides gently sideways while it's on.", params: { prop: "position", from: [-0.02, 0], to: [0.02, 0], at: 0, dur: 0, ease: GLIDE } },
  { id: "motion-push", cat: "motion", name: "Slow push", hint: "Grows a touch, slowly, the way a camera pushes in.", params: { prop: "scale", from: [1], to: [1.08], at: 0, dur: 0, ease: GLIDE } },
  { id: "motion-settle", cat: "motion", name: "Settle", hint: "Starts a little big and settles into place.", params: { prop: "scale", from: [1.12], to: [1], at: 0, dur: 1.4, ease: EXPO } },
  { id: "motion-focus", cat: "motion", name: "Focus in", hint: "Comes out of a soft blur into focus.", params: { prop: "blur", from: [1.2], to: [0], at: 0, dur: 1.1, ease: EXPO } },
  { id: "out-fade", cat: "out", name: "Fade out", hint: "Fades away before the scene ends.", params: { kind: "fade", dur: 0.5 } },
  { id: "out-rise", cat: "out", name: "Rise out", hint: "Lifts and fades away.", params: { kind: "rise", dur: 0.6 } },
  { id: "out-scale", cat: "out", name: "Shrink out", hint: "Shrinks away into the middle.", params: { kind: "scale", dur: 0.5 } },
  { id: "out-blur", cat: "out", name: "Blur out", hint: "Goes soft and disappears.", params: { kind: "blur", dur: 0.6 } },
  ...(
    [
      ["pullback", "Pull back", "Thrown in huge, then pulled back from."],
      ["wipe", "Wipe", "Wiped on, line by line."],
      ["rise", "Rise", "Rises into place."],
      ["word", "Word by word", "One word after another."],
      ["type", "Type", "Typed out, with a caret."],
      ["swipe", "Swipe", "Swiped in from the side."],
      ["pop", "Pop", "Lands whole and settles: the most playful."],
    ] as const
  ).map(([variant, name, hint]) => ({ id: `words-${variant}`, cat: "words" as const, name, hint, params: { variant } as WordsParams })),
  ...FX_PRESETS.filter((p) => p.id !== "clean").map((p) => ({ id: `look-${p.id}`, cat: "look" as const, name: p.name, hint: p.hint, params: p.fx })),
  { id: "look-glow", cat: "look", name: "Glow", hint: "Only the bright parts bloom.", params: { bloom: 0.55 } },
  { id: "look-grain", cat: "look", name: "Film grain", hint: "Fine grain that moves like film.", params: { grain: 0.4 } },
  { id: "look-vignette", cat: "look", name: "Vignette", hint: "The edges fall into shadow.", params: { vignette: 0.55 } },
]
export const effectOf = (id: string) => EFFECTS.find((e) => e.id === id)
export const accepts = (cat: Category, kind: SocketKind) => catOf(cat).accepts === kind

/* ---------------- putting an effect on a target, and taking it off ---------------- */

const editText = (c: Comp, t: Target, fn: (l: TextLayer, sceneDur: number) => TextLayer): Comp => {
  if (t.kind !== "text") return c
  return {
    ...c,
    scenes: c.scenes.map((s) => (s.id !== t.scene ? s : { ...s, layers: s.layers.map((l) => (l.id === t.layer && l.kind === "text" ? fn(l, s.duration) : l)) })),
  }
}
const pick = <T extends object, K extends keyof T>(o: T, keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, o[k]])) as Pick<T, K>

/** A generated film's words, given another of its own variants (null: the engine's choice), the film fitted again so
    every scene still plays all of itself, and only that film's scenes re-cut. */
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

/** The motion blocks a wire put on a title carry its id, so they come off with it and nothing else does. */
const mark = (linkId: string) => `fx:${linkId}:`

/** The target with the effect on it, and what it had before (kept from the first time, so changing the effect's
    settings never loses what pulling the wire should put back). */
export function apply(c: Comp, t: Target, cat: Category, p: Params, was: unknown, linkId: string): { comp: Comp; was: unknown } {
  if (cat === "look") {
    if (t.kind !== "video") return { comp: c, was }
    return { comp: { ...c, fx: { ...(p as SceneFx) } }, was: was === undefined ? (c.fx ?? null) : was }
  }
  if (cat === "words") {
    if (t.kind !== "words") return { comp: c, was }
    return { comp: setVariant(c, t.scene, (p as WordsParams).variant), was: was === undefined ? variantOf(c, t.scene) : was }
  }
  let before = was
  const comp = editText(c, t, (l, dur) => {
    if (cat === "in") {
      if (before === undefined) before = { enter: l.enter, animation: l.animation }
      return { ...l, enter: "custom", animation: p as TextAnim }
    }
    if (cat === "style") {
      if (before === undefined) before = pick(l, STYLE_KEYS)
      const s = p as StyleParams
      const own = before as Partial<TextLayer>
      return {
        ...l,
        font: s.font ?? "text",
        italic: !!s.italic,
        outline: !!s.outline,
        caps: !!s.caps,
        boxed: !!s.boxed,
        plate: !!s.plate,
        tracking: s.tracking,
        size: s.size ?? own.size ?? l.size,
        weight: s.weight ?? own.weight ?? l.weight,
        color: s.color || own.color || l.color,
      }
    }
    if (cat === "out") {
      if (before === undefined) before = l.exit ?? null
      const o = p as OutParams
      return { ...l, exit: { kind: o.kind, dur: o.dur, at: Math.max(0, dur - o.dur - 0.15), ease: EXPO } }
    }
    // motion: its own blocks, put on again
    const m = p as MotionParams
    const own = (l.tweens ?? []).filter((x) => !x.id.startsWith(mark(linkId)))
    const len = m.dur > 0 ? m.dur : Math.max(0.5, dur - m.at)
    const block: Tween = { id: `${mark(linkId)}0`, prop: m.prop, at: m.at, dur: len, from: m.from, to: m.to, ease: m.ease }
    if (before === undefined) before = null
    return { ...l, tweens: [...own, block] }
  })
  return { comp, was: before }
}

/** The target as it was before the wire. */
export function clear(c: Comp, t: Target, cat: Category, was: unknown, linkId: string): Comp {
  if (cat === "look") return t.kind === "video" ? { ...c, fx: (was as SceneFx | null) ?? undefined } : c
  if (cat === "words") return t.kind === "words" ? setVariant(c, t.scene, (was as string | null | undefined) ?? null) : c
  return editText(c, t, (l) => {
    if (cat === "in") {
      const w = (was ?? {}) as { enter?: TextLayer["enter"]; animation?: TextAnim }
      return { ...l, enter: w.enter && w.enter !== "custom" ? w.enter : w.animation ? "custom" : "rise", animation: w.animation }
    }
    if (cat === "style") return { ...l, ...((was ?? {}) as Partial<TextLayer>) }
    if (cat === "out") return { ...l, exit: (was as TextLayer["exit"] | null) ?? undefined }
    return { ...l, tweens: (l.tweens ?? []).filter((x) => !x.id.startsWith(mark(linkId))) }
  })
}

/* ---------------- what a node shows ---------------- */

/** A node's settings in a few words, under its name. */
export function summary(cat: Category, p: Params): string {
  if (cat === "in") {
    const a = p as TextAnim
    const by = { all: "the title", line: "line by line", word: "word by word", char: "letter by letter" }[a.by]
    return `${by} · ${a.dur.toFixed(2)} s`
  }
  if (cat === "style") {
    const s = p as StyleParams
    return [s.font === "serif" ? "Serif" : s.font === "display" ? "Display" : s.font === "mono" ? "Mono" : "Sans", s.size ? `${s.size}` : "", s.italic ? "italic" : "", s.outline ? "outline" : "", s.caps ? "caps" : ""].filter(Boolean).join(" · ")
  }
  if (cat === "motion") {
    const m = p as MotionParams
    return `${m.prop} · ${m.dur > 0 ? `${m.dur.toFixed(1)} s` : "the whole scene"}`
  }
  if (cat === "out") {
    const o = p as OutParams
    return `${o.kind} · ${o.dur.toFixed(2)} s`
  }
  if (cat === "words") return `the generator's “${(p as WordsParams).variant}”`
  const fx = p as SceneFx
  const on = [fx.bloom && "bloom", fx.grade && "grade", fx.vignette && "vignette", fx.grain && "grain", fx.split && "split", fx.focus && "focus"].filter(Boolean)
  return on.length ? on.join(" · ") : "nothing yet"
}
