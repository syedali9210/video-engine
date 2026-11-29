// A video's titles as the canvas edits them, whichever kind they are: a title of the Studio's own (a text layer) or a
// generated film's words (its plan's words scene, drawn by the generator). Their words, their switches in the layer
// list (depth, a plate, shown or hidden) and, for a Studio title, its face, size, weight and colour. A generated film is
// fitted again when its words change (new words can need longer) and re-cut; its looks change only its plan's style.
import { fit } from "../studio/compose"
import { recut } from "../studio/FlowTools"
import { shape as newShape, text as newText, type Comp, type ShapeLayer, type TextLayer } from "../studio/comp"
import { newPaint } from "../studio/paint"
import { tidyFx, type TextFx } from "../studio/textfx"
import { editText, setWordsFx, wordsFx } from "./effects"
import { flowAt, type Target } from "./model"

export type TitleState = {
  words: string
  /** its letters have depth (the 3D switch: textfx extrude) */
  depth: boolean
  /** on a soft dark plate (the plate switch) */
  plate: boolean
  hidden: boolean
  fx?: TextFx
  /** a title of the Studio's own (null: a generated film's words) */
  layer: TextLayer | null
}

export function titleOf(c: Comp, t: Target): TitleState | null {
  if (t.kind === "text") {
    const l = c.scenes.find((s) => s.id === t.scene)?.layers.find((x) => x.id === t.layer)
    if (l?.kind !== "text") return null
    return { words: l.text, depth: l.fx?.extrude != null, plate: !!l.plate, hidden: !!l.hidden, fx: l.fx, layer: l }
  }
  if (t.kind === "words") {
    const s = c.scenes.find((x) => x.id === t.scene)
    const o = s && flowAt(c, s)
    const fs = o?.f.scenes[o.j]
    if (fs?.kind !== "words") return null
    const fx = wordsFx(c, t.scene)
    return { words: fs.text, depth: fx?.extrude != null, plate: !!fx?.plate, hidden: !!fx?.hidden, fx, layer: null }
  }
  return null
}

/** A title's switches set: depth (extruded letters at a middle depth), a plate, hidden. */
export function setSwitches(c: Comp, t: Target, patch: { depth?: boolean; plate?: boolean; hidden?: boolean }): Comp {
  const look = (fx: TextFx | undefined): TextFx | undefined =>
    tidyFx({
      ...fx,
      ...(patch.depth !== undefined ? { extrude: patch.depth ? (fx?.extrude ?? 0.5) : undefined } : {}),
      ...(t.kind === "words" && patch.plate !== undefined ? { plate: patch.plate || undefined } : {}),
      ...(t.kind === "words" && patch.hidden !== undefined ? { hidden: patch.hidden || undefined } : {}),
    })
  if (t.kind === "words") return setWordsFx(c, t.scene, look)
  return editText(c, t, (l) => ({
    ...l,
    fx: look(l.fx),
    ...(patch.plate !== undefined ? { plate: patch.plate || undefined } : {}),
    ...(patch.hidden !== undefined ? { hidden: patch.hidden || undefined } : {}),
  }))
}

/** A title's words changed. A generated film's: the film fitted again (new words can need longer) and re-cut. */
export function setWords(c: Comp, t: Target, text: string): Comp {
  if (t.kind === "text") return editText(c, t, (l) => ({ ...l, text }))
  if (t.kind !== "words") return c
  const s = c.scenes.find((x) => x.id === t.scene)
  const o = s && flowAt(c, s)
  const fs = o?.f.scenes[o.j]
  if (!o || fs?.kind !== "words") return c
  const next = recut(c, fit({ ...o.f, scenes: o.f.scenes.map((x, k) => (k === o.j ? { ...fs, text } : x)) }))
  return { ...next, scenes: next.scenes.map((sc) => (sc.id === t.scene && sc.name.startsWith("words:") ? { ...sc, name: `words: ${text.replace(/\s*\|\s*/g, " ")}` } : sc)) }
}

/** A Studio title's type: its face, size, weight, colour, alignment, case. */
export function setType(c: Comp, t: Target, patch: Partial<Pick<TextLayer, "font" | "family" | "size" | "weight" | "color" | "align" | "italic" | "caps" | "tracking" | "opacity">>): Comp {
  return editText(c, t, (l) => ({ ...l, ...patch }))
}

/** The library face a title is set in (fonts.ts), if any: a Studio title's own, or a generated scene's words' (its
    plan's style, by scene). */
export function familyOf(c: Comp, t: Target): string | undefined {
  if (t.kind === "text") {
    const l = c.scenes.find((s) => s.id === t.scene)?.layers.find((x) => x.id === t.layer)
    return l?.kind === "text" ? l.family : undefined
  }
  if (t.kind !== "words") return undefined
  const s = c.scenes.find((x) => x.id === t.scene)
  const o = s && flowAt(c, s)
  return o?.f.style?.family?.[o.j] ?? undefined
}
/** A title set in another face (undefined: its role's own). A generated film's words: only its plan's style changes,
    no timing does, and its scenes are re-cut. */
export function setFamily(c: Comp, t: Target, family: string | undefined): Comp {
  if (t.kind === "text") return editText(c, t, (l) => ({ ...l, family }))
  if (t.kind !== "words") return c
  const s = c.scenes.find((x) => x.id === t.scene)
  const o = s && flowAt(c, s)
  if (!o) return c
  const f = o.f
  const list = Array.from({ length: f.scenes.length }, (_, k) => f.style?.family?.[k] ?? null)
  list[o.j] = family ?? null
  return recut(c, { ...f, style: { ...(f.style ?? {}), family: list.some(Boolean) ? list : undefined } })
}

/** A new title in a scene, picked to type into: near the top when the scene has words in the middle already. */
export function addTitle(c: Comp, sceneId: string): { comp: Comp; layer: string } {
  const s = c.scenes.find((x) => x.id === sceneId) ?? c.scenes[0]
  const busy = s.layers.some((l) => l.kind === "text" && Math.abs(l.box.y - 0.5) < 0.15) || s.layers.some((l) => l.kind === "component" && l.anim === "film-flow")
  const l: TextLayer = { ...newText("Your title", { x: 0.5, y: busy ? 0.16 : 0.5, w: 0.8 }, busy ? 4.2 : 6.5, 650, "rise"), font: "display" }
  return { comp: { ...c, scenes: c.scenes.map((x) => (x.id === s.id ? { ...x, layers: [...x.layers, l] } : x)) }, layer: l.id }
}

/** A plain shape in a scene: a card or a dot, in the video's accent. */
export function addShape(c: Comp, sceneId: string, kind: ShapeLayer["shape"], accent: string): Comp {
  const s = c.scenes.find((x) => x.id === sceneId) ?? c.scenes[0]
  const l = newShape(kind, [newPaint("solid", accent)], { x: 0.5, y: 0.5, w: kind === "ellipse" ? 0.16 : 0.32 })
  return { ...c, scenes: c.scenes.map((x) => (x.id === s.id ? { ...x, layers: [...x.layers, l] } : x)) }
}
