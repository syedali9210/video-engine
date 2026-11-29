// A video's scenes as the canvas changes them: how long one plays, how it comes in (a Studio scene's cut, or a
// generated film's own transition into it, so its engine still times it), how its words come in, its place in the
// order, taking one out. A generated film's scene changes through its plan: fitted again (so every scene still plays
// all of itself) and re-cut.
import { fit, TRANSITIONS as FLOW_CUTS, type Transition as FlowCut } from "../studio/compose"
import { recut } from "../studio/FlowTools"
import { TRANSITIONS as CUTS, type Transition } from "../studio/sceneCuts"
import type { Comp } from "../studio/comp"
import type { Flow } from "../studio/flow"
import { flowAt } from "./model"

const flowOfScene = (c: Comp, sceneId: string) => {
  const s = c.scenes.find((x) => x.id === sceneId)
  return s ? flowAt(c, s) : null
}
const refit = (c: Comp, f: Flow) => recut(c, fit(f))

/** a scene is a generated film's */
export const isGenerated = (c: Comp, sceneId: string) => !!flowOfScene(c, sceneId)

/* ---------------- how long ---------------- */

/** how long a scene plays (a generated one's plan says; the generator may make it longer so it plays all of itself) */
export function lengthOf(c: Comp, sceneId: string) {
  const o = flowOfScene(c, sceneId)
  return o ? o.f.scenes[o.j].dur : (c.scenes.find((x) => x.id === sceneId)?.duration ?? 0)
}
export function setLength(c: Comp, sceneId: string, dur: number): Comp {
  const o = flowOfScene(c, sceneId)
  if (o) return refit(c, { ...o.f, scenes: o.f.scenes.map((x, k) => (k === o.j ? { ...x, dur } : x)) })
  return { ...c, scenes: c.scenes.map((s) => (s.id === sceneId ? { ...s, duration: dur } : s)) }
}

/* ---------------- how it comes in ---------------- */

export type CutChoice = { id: string; name: string; hint?: string }
const FLOW_NAMES: Record<FlowCut, string> = { morph: "Morph", iris: "Iris", push: "Push", blur: "Blur", slide: "Slide", snap: "Snap", dot: "Dot", wipe: "Wipe", sweep: "Sweep" } as Record<FlowCut, string>
/** the ways into a scene it can take (a generated one: its engine's own, and "the engine's pick") */
export function cutsFor(c: Comp, sceneId: string): CutChoice[] {
  if (flowOfScene(c, sceneId)) return [{ id: "", name: "Engine's pick", hint: "The generator picks the cut that fits the scenes either side." }, ...FLOW_CUTS.map((id) => ({ id, name: FLOW_NAMES[id] ?? id }))]
  return CUTS.map((x) => ({ id: x.id, name: x.name, hint: x.hint }))
}
export function cutOf(c: Comp, sceneId: string): string {
  const o = flowOfScene(c, sceneId)
  if (o) return o.f.style?.transitions?.[o.j] ?? ""
  return c.scenes.find((x) => x.id === sceneId)?.transition ?? "cut"
}
export function setCut(c: Comp, sceneId: string, id: string): Comp {
  const o = flowOfScene(c, sceneId)
  if (o) {
    const list = Array.from({ length: o.f.scenes.length }, (_, k) => (k === o.j ? ((id || null) as FlowCut | null) : (o.f.style?.transitions?.[k] ?? null)))
    return refit(c, { ...o.f, style: { ...(o.f.style ?? {}), transitions: list } })
  }
  return { ...c, scenes: c.scenes.map((s) => (s.id === sceneId ? { ...s, transition: id as Transition } : s)) }
}

/* ---------------- how a generated scene's words come in ---------------- */

export const WORD_WAYS: CutChoice[] = [
  { id: "", name: "Engine's pick" },
  { id: "pullback", name: "Pull back" },
  { id: "wipe", name: "Wipe" },
  { id: "rise", name: "Rise" },
  { id: "word", name: "Word by word" },
  { id: "type", name: "Typed" },
  { id: "swipe", name: "Swipe" },
  { id: "pop", name: "Pop" },
]
export function wordsWayOf(c: Comp, sceneId: string): string {
  const o = flowOfScene(c, sceneId)
  return o?.f.style?.variants?.[o.j] ?? ""
}
export function setWordsWay(c: Comp, sceneId: string, id: string): Comp {
  const o = flowOfScene(c, sceneId)
  if (!o) return c
  const variants = Array.from({ length: o.f.scenes.length }, (_, k) => (k === o.j ? id || null : (o.f.style?.variants?.[k] ?? null)))
  return refit(c, { ...o.f, style: { ...(o.f.style ?? {}), variants } })
}

/* ---------------- order ---------------- */

/** a scene moved one place earlier (-1) or later (+1): the video's parts play in the new order */
export function moveScene(c: Comp, sceneId: string, by: -1 | 1): Comp {
  const i = c.scenes.findIndex((s) => s.id === sceneId)
  const j = i + by
  if (i < 0 || j < 0 || j >= c.scenes.length) return c
  const scenes = [...c.scenes]
  ;[scenes[i], scenes[j]] = [scenes[j], scenes[i]]
  return { ...c, scenes }
}
/** a scene taken out of the video (never its last one) */
export function removeScene(c: Comp, sceneId: string): Comp {
  if (c.scenes.length < 2) return c
  return { ...c, scenes: c.scenes.filter((s) => s.id !== sceneId), ...(c.voice ? { voice: { ...c.voice, lines: c.voice.lines.filter((l) => l.scene !== sceneId) } } : {}) }
}
