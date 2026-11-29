// The canvas: every video you're making, side by side on one infinite board. Each video is a frame (its own
// composition, drawn in its own shape, playing when you point at it); effects are nodes, wired into a video's titles
// or into the whole video; videos can be duplicated, dropped in from a template or from your media, and combined into
// one. Plain data: the canvas edits it, the engine's server keeps it (server/board.ts), and the film editor opens any
// frame as it always has.
import { direct } from "../studio/director"
import { fxFor } from "../studio/fx"
import { reframe, type Focus } from "../studio/formats"
import { LIBRARY } from "../studio/library"
import FOCUS from "../studio/lib/focus.json"
import { flowOf } from "../studio/FlowTools"
import { scene as newScene, sceneLabel, starts, uid, type Comp, type ComponentLayer, type Scene, type TextLayer } from "../studio/comp"
import { SIZES } from "../studio/config"
import type { Flow } from "../studio/flow"

/** A video on the board: where it sits (its top-left, in board pixels) and how wide it's drawn; its height follows its
    shape. */
export type BoardFrame = {
  id: string
  name: string
  x: number
  y: number
  w: number
  comp: Comp
  /** where it came from: a template's id, "blank", "media", "copy" or "combined" */
  from?: string
  /** when it was last changed (ISO), for Home's "edited … ago" */
  at?: string
  /** the project it's in (none: it's in Drafts) */
  project?: string
}
/** A project: a folder of videos with a canvas of its own, the way a design tool keeps its files. Videos in no project
    are Drafts. `view`: where its canvas was looking. */
export type Project = { id: string; name: string; at?: string; view?: View }
/** where a video lives: a project's id, or Drafts */
export type Scope = string | null
export const scopeOf = (f: BoardFrame): Scope => f.project ?? null
/** An effect: which one, its settings, and the video it was added to (its layer is listed there, linked or not;
    linked, it's listed with every video it's linked into). `x`, `y`: where it sat on the board (kept, unused). */
export type FxNode = {
  id: string
  fx: string
  params: Record<string, unknown>
  x: number
  y: number
  home?: string
  /** turned off (its eye): its links kept, nothing it changes is on until it's turned on again */
  off?: boolean
  /** locked: its settings, links and place can't be changed until it's unlocked */
  locked?: boolean
}
/** An effect's settings saved under a name (the effects menu's "Save preset"), offered in its properties. */
export type Preset = { id: string; fx: string; name: string; params: Record<string, unknown> }
/** What an effect is wired into: a title, a generated film's words, or the whole video. */
export type Target = { kind: "text"; frame: string; scene: string; layer: string } | { kind: "words"; frame: string; scene: string } | { kind: "video"; frame: string }
/** A wire: an effect into a target. `was` keeps what the target had before the effect, so pulling the wire puts it back. */
export type Link = { id: string; node: string; to: Target; was?: unknown }
export type View = { x: number; y: number; z: number }
/** `locks`: title rows locked against changes (their row ids, rowId) */
export type Board = { v: 1; frames: BoardFrame[]; nodes: FxNode[]; links: Link[]; view: View; presets?: Preset[]; locks?: string[]; projects?: Project[] }

export const EMPTY: Board = { v: 1, frames: [], nodes: [], links: [], view: { x: 120, y: 120, z: 0.75 } }

/* ---------------- sizes ---------------- */

/** A frame's width over its height: its film's shape. */
export const aspectOf = (c: Comp) => {
  const z = SIZES.find((s) => s.id === c.size) ?? SIZES[0]
  return z.w / z.h
}
/** How wide a new frame is drawn: about the same area whatever its shape, so a vertical film isn't a sliver. */
export const widthFor = (c: Comp) => Math.round(Math.sqrt(520 * 292 * aspectOf(c)))
export const heightOf = (f: BoardFrame) => f.w / aspectOf(f.comp)

/** A frame's box on the board. */
export const boxOf = (f: BoardFrame) => ({ x: f.x, y: f.y, w: f.w, h: heightOf(f) })

/** Where a new frame goes: right of everything (or of the given frames), on the same top line. */
export function placeFor(b: Board, _w: number, beside?: BoardFrame[]): { x: number; y: number } {
  const list = beside?.length ? beside : b.frames
  if (!list.length) return { x: 0, y: 0 }
  const right = Math.max(...list.map((f) => f.x + f.w))
  const top = Math.min(...list.map((f) => f.y))
  return { x: Math.round(right + GAP), y: Math.round(top) }
}
const GAP = 96

/* ---------------- frames ---------------- */

export function frameOf(comp: Comp, name: string, at: { x: number; y: number }, from?: string): BoardFrame {
  return { id: uid(), name, x: at.x, y: at.y, w: widthFor(comp), comp, from, at: new Date().toISOString() }
}

/** A video made of one picture or video of yours, filling the frame. */
export function mediaComp(src: string, file: string, aspect: number, size: string): Comp {
  const frameAspect = (SIZES.find((s) => s.id === size) ?? SIZES[0]).w / (SIZES.find((s) => s.id === size) ?? SIZES[0]).h
  // as wide as the frame when it's wider than its picture, else as tall
  const w = aspect >= frameAspect ? 1 : aspect / frameAspect
  const layer = { id: uid(), kind: "image" as const, name: file, src, file, aspect, box: { x: 0.5, y: 0.5, w }, radius: 0, enter: "fade" as const }
  return {
    v: 2,
    size,
    fps: 30,
    kind: "video",
    fill: "#0b0b0c",
    effect: "none",
    ink: "",
    amount: 0.5,
    light: "studio",
    shadow: false,
    reflections: 0,
    scenes: [newScene(file, [layer], { duration: /\.(mp4|mov|webm)(\?|$)/i.test(src) ? 8 : 4, transition: "cut" })],
  }
}

/** The shape a picture reads best in. */
export const sizeForAspect = (a: number) => (a > 1.5 ? "16x9" : a > 1.15 ? "4x3" : a > 0.9 ? "1x1" : a > 0.7 ? "4x5" : "9x16")

/** A copy of a video, with every one of its ids kept (a frame's ids only need to be its own). */
export const copyFrame = (f: BoardFrame, at: { x: number; y: number }): BoardFrame => ({ ...f, id: uid(), name: f.name.endsWith(" copy") ? f.name : `${f.name} copy`, x: at.x, y: at.y, from: "copy", at: new Date().toISOString() })

/** Each scene of a video as a video of its own (the canvas plays a picked scene by itself), made once per version. */
const SUBS = new WeakMap<Comp, Comp[]>()
export function sceneComps(c: Comp): Comp[] {
  let hit = SUBS.get(c)
  if (!hit) SUBS.set(c, (hit = c.scenes.map((s) => ({ ...c, scenes: [s], voice: undefined }))))
  return hit
}

/* ---------------- combining ---------------- */

/** Videos played one after another as one: each in the first one's shape (re-framed, never boxed), keeping its own
    grounds and effects, the first one's music over all of it, a soft dissolve where one ends and the next begins.
    A generated film keeps its own plan: each part is marked, so a change to one part's cut or words never re-cuts
    another's (FlowTools.ts recut). */
export function combine(frames: BoardFrame[]): Comp {
  const first = frames[0].comp
  const size = first.size
  const shape = (s: string) => (s === "16x9-4k" ? "16x9" : s)
  const voiceLines: NonNullable<Comp["voice"]>["lines"] = []
  const scenes: Scene[] = frames.flatMap((f, k) => {
    let c = shape(f.comp.size) === shape(size) ? f.comp : reframe(f.comp, size, LIBRARY, FOCUS as Focus)
    // a generated film's plan is marked as this part's, so its scenes are cut together and no one else's
    c = { ...c, scenes: c.scenes.map((s) => ({ ...s, layers: s.layers.map((l) => (isFlowCut(l) ? partOf(l, `${f.id}-${k}`) : l)) })) }
    const looks = direct(c)
    const ids = new Map<string, string>()
    const out = c.scenes.map((s, i) => {
      const id = uid()
      ids.set(s.id, id)
      const { why: _w, auto: _a, ...look } = looks[i]
      return {
        ...s,
        id,
        look: { ...look, ...s.look },
        fx: c.fx ? fxFor(c.fx, s.fx) : s.fx,
        transition: i === 0 && k > 0 ? (s.transition === "cut" ? "dissolve" : s.transition) : s.transition,
      } as Scene
    })
    for (const line of c.voice?.lines ?? []) if (ids.has(line.scene)) voiceLines.push({ ...line, scene: ids.get(line.scene)! })
    return out
  })
  return {
    ...first,
    size,
    fx: undefined,
    auto: false,
    scenes,
    ...(first.voice ? { voice: { ...first.voice, lines: voiceLines } } : {}),
  }
}

const isFlowCut = (l: Scene["layers"][number]): l is ComponentLayer => l.kind === "component" && l.anim === "film-flow" && l.from !== undefined
/** a generated film's plan, marked as one part of a combined video */
function partOf(l: ComponentLayer, part: string): ComponentLayer {
  const o = flowOf(l)
  if (!o) return l
  return { ...l, values: { ...(l.values as object), spec: JSON.stringify({ ...o.f, part }) } }
}

/* ---------------- what an effect can be wired into ---------------- */

export type SocketKind = Target["kind"]
/** `span`: when it's on, seconds into its video (its scene's, for a title; all of it, for the whole video) */
export type Socket = { key: string; target: Target; label: string; sub: string; scene: number; span: [number, number]; hidden?: boolean }

const flowCache = new WeakMap<Comp, Map<string, { f: Flow; j: number } | null>>()
/** a scene's generated film and which of its scenes it shows, once per composition */
export function flowAt(c: Comp, s: Scene) {
  let m = flowCache.get(c)
  if (!m) flowCache.set(c, (m = new Map()))
  if (!m.has(s.id)) {
    const cut = s.layers.find(isFlowCut)
    m.set(s.id, cut ? flowOf(cut) : null)
  }
  return m.get(s.id) ?? null
}

const socketCache = new WeakMap<BoardFrame, Socket[]>()
/** Everything in a video an effect can be wired into, in the order it plays: the whole video, then every title (a
    title of its own, or a generated film's words). */
export function sockets(f: BoardFrame): Socket[] {
  const hit = socketCache.get(f)
  if (hit) return hit
  const at = starts(f.comp)
  const L = at.length ? at[at.length - 1] + f.comp.scenes[f.comp.scenes.length - 1].duration : 0
  const out: Socket[] = [{ key: "video", target: { kind: "video", frame: f.id }, label: "Whole video", sub: `${f.comp.scenes.length} ${f.comp.scenes.length === 1 ? "scene" : "scenes"}`, scene: -1, span: [0, L] }]
  f.comp.scenes.forEach((s, i) => {
    const span: [number, number] = [at[i], at[i] + s.duration]
    // (a hidden title keeps its row, so its eye can bring it back)
    for (const l of s.layers)
      if (l.kind === "text" && l.text.trim()) out.push({ key: `t:${s.id}:${l.id}`, target: { kind: "text", frame: f.id, scene: s.id, layer: l.id }, label: oneLine(l.text), sub: `Scene ${i + 1}`, scene: i, span, ...(l.hidden ? { hidden: true } : {}) })
    const o = flowAt(f.comp, s)
    const fs = o?.f.scenes[o.j]
    if (fs?.kind === "words" && fs.text.trim()) out.push({ key: `w:${s.id}`, target: { kind: "words", frame: f.id, scene: s.id }, label: oneLine(fs.text), sub: `Scene ${i + 1} · generated`, scene: i, span, ...(o?.f.style?.fx?.[o.j]?.hidden ? { hidden: true } : {}) })
  })
  socketCache.set(f, out)
  return out
}
const oneLine = (s: string) => s.replace(/\s*\|\s*/g, " ").replace(/\s+/g, " ").trim()

/** A title (or a video's own row) picked in its video's layers: its id in a selection. */
export const rowId = (frame: string, key: string) => `row:${frame}|${key}`
export const parseRow = (id: string): { frame: string; key: string } | null => {
  if (!id.startsWith("row:")) return null
  const [frame, key] = id.slice(4).split("|")
  return frame && key ? { frame, key } : null
}

export const keyOf = (t: Target) => (t.kind === "video" ? "video" : t.kind === "text" ? `t:${t.scene}:${t.layer}` : `w:${t.scene}`)
export const sameTarget = (a: Target, b: Target) => a.frame === b.frame && keyOf(a) === keyOf(b)

/** The title a text target points at, if it's still there. */
export function textAt(c: Comp, t: Target): TextLayer | null {
  if (t.kind !== "text") return null
  const l = c.scenes.find((s) => s.id === t.scene)?.layers.find((x) => x.id === t.layer)
  return l?.kind === "text" ? l : null
}
/** Whether a target still exists in its video (a title deleted in the editor takes its wires with it). */
export function alive(b: Board, t: Target) {
  const f = b.frames.find((x) => x.id === t.frame)
  if (!f) return false
  if (t.kind === "video") return true
  return sockets(f).some((s) => s.key === keyOf(t))
}

/** A frame's label in the editor's words: its scene's name for a socket. */
export const sceneName = (c: Comp, id: string) => {
  const i = c.scenes.findIndex((s) => s.id === id)
  return i < 0 ? "" : `Scene ${i + 1}: ${sceneLabel(c.scenes[i].name)}`
}

/* ---------------- the board's bounds ---------------- */

export function bounds(b: Board, only?: Set<string>): { x: number; y: number; w: number; h: number } | null {
  // the videos (their labels above them included); effects live in the videos' layers, not on the board
  const boxes = b.frames.filter((f) => !only || only.has(f.id)).map((f) => ({ x: f.x, y: f.y - 28, w: f.w, h: heightOf(f) + 28 }))
  if (!boxes.length) return null
  const x = Math.min(...boxes.map((r) => r.x))
  const y = Math.min(...boxes.map((r) => r.y))
  return { x, y, w: Math.max(...boxes.map((r) => r.x + r.w)) - x, h: Math.max(...boxes.map((r) => r.y + r.h)) - y }
}

/** A board read from anywhere (the server, storage): what it knows, in shape, or nothing. */
export function boardOf(raw: unknown): Board | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Partial<Board>
  if (r.v !== 1 || !Array.isArray(r.frames)) return null
  const frames = r.frames.filter((f): f is BoardFrame => !!f && typeof f === "object" && typeof f.id === "string" && !!f.comp && Array.isArray(f.comp.scenes) && f.comp.scenes.length > 0).map((f) => ({ ...f, x: Number(f.x) || 0, y: Number(f.y) || 0, w: Math.max(120, Number(f.w) || widthFor(f.comp)), name: String(f.name ?? "Video") }))
  const nodes = (Array.isArray(r.nodes) ? r.nodes : []).filter((n): n is FxNode => !!n && typeof n.id === "string" && typeof n.fx === "string")
  const presets = (Array.isArray(r.presets) ? r.presets : []).filter((x): x is Preset => !!x && typeof x.id === "string" && typeof x.fx === "string" && typeof x.name === "string" && !!x.params && typeof x.params === "object")
  const locks = (Array.isArray(r.locks) ? r.locks : []).filter((x): x is string => typeof x === "string")
  const projects = (Array.isArray(r.projects) ? r.projects : []).filter((x): x is Project => !!x && typeof x.id === "string" && typeof x.name === "string")
  // a video in a project that's gone is back in Drafts
  for (const f of frames) if (f.project && !projects.some((x) => x.id === f.project)) delete f.project
  const b: Board = { v: 1, frames, nodes, links: [], view: r.view && Number.isFinite(r.view.z) ? r.view : EMPTY.view, ...(presets.length ? { presets } : {}), ...(locks.length ? { locks } : {}), ...(projects.length ? { projects } : {}) }
  b.links = (Array.isArray(r.links) ? r.links : []).filter((l): l is Link => !!l && typeof l.id === "string" && nodes.some((n) => n.id === l.node) && !!l.to && alive(b, l.to))
  return b
}
