// What the canvas does to a board, as plain functions: a board in, a board out. Wiring an effect puts it on its
// target; pulling a wire, or deleting its node, puts the target back the way it was.
import { uid, type Comp } from "../studio/comp"
import { apply, clash, clear, effectOf, fits, type Effect, type Params } from "./effects"
import { alive, copyFrame, frameOf, keyOf, sameTarget, type Board, type BoardFrame, type FxNode, type Link, type Target } from "./model"

const effectOfNode = (b: Board, nodeId: string): Effect | null => {
  const n = b.nodes.find((x) => x.id === nodeId)
  return (n && effectOf(n.fx)) ?? null
}

/** One frame changed. */
export const editFrame = (b: Board, id: string, fn: (f: BoardFrame) => BoardFrame): Board => ({ ...b, frames: b.frames.map((f) => (f.id === id ? fn(f) : f)) })
/** A frame's video replaced (the editor's changes landing on the board): wires whose title is gone go with it. */
export function putComp(b: Board, id: string, comp: Comp): Board {
  const f = b.frames.find((x) => x.id === id)
  if (!f || f.comp === comp) return b
  const next = editFrame(b, id, (x) => ({ ...x, comp }))
  const links = next.links.filter((l) => l.to.frame !== id || alive(next, l.to))
  return links.length === next.links.length ? next : { ...next, links }
}

export const addFrames = (b: Board, ...frames: BoardFrame[]): Board => ({ ...b, frames: [...b.frames, ...frames] })

/** An effect linked to a target: any effect on that target that owns the same thing (a title has one way in, one
    fill, one drift…; a Look owns a video's whole grade) is taken off first, then the effect goes on. */
export function link(b: Board, nodeId: string, to: Target): Board {
  const e = effectOfNode(b, nodeId)
  if (!e || !fits(e, to.kind)) return b
  if (b.links.some((l) => l.node === nodeId && sameTarget(l.to, to))) return b
  let next = b
  for (const l of b.links) {
    if (!sameTarget(l.to, to)) continue
    const o = effectOfNode(b, l.node)
    if (o && clash(o, e)) next = unlink(next, l.id)
  }
  const node = next.nodes.find((n) => n.id === nodeId)!
  const f = next.frames.find((x) => x.id === to.frame)
  if (!f) return b
  const id = uid()
  const { comp, was } = apply(f.comp, to, e, node.params as Params, undefined, id)
  return { ...editFrame(next, f.id, (x) => ({ ...x, comp })), links: [...next.links, { id, node: nodeId, to, was }] }
}

/** A link taken off: its target as it was before. */
export function unlink(b: Board, linkId: string): Board {
  const l = b.links.find((x) => x.id === linkId)
  if (!l) return b
  const e = effectOfNode(b, l.node)
  const f = b.frames.find((x) => x.id === l.to.frame)
  const rest = { ...b, links: b.links.filter((x) => x.id !== linkId) }
  if (!e || !f) return rest
  return editFrame(rest, f.id, (x) => ({ ...x, comp: clear(x.comp, l.to, e, l.was, l.id) }))
}

/** An effect's settings changed: every target it's linked to changes with it. */
export function setParams(b: Board, nodeId: string, params: Params): Board {
  const e = effectOfNode(b, nodeId)
  let next: Board = { ...b, nodes: b.nodes.map((n) => (n.id === nodeId ? { ...n, params: params as Record<string, unknown> } : n)) }
  if (!e) return next
  for (const l of next.links.filter((x) => x.node === nodeId)) {
    const f = next.frames.find((x) => x.id === l.to.frame)
    if (!f) continue
    const { comp } = apply(f.comp, l.to, e, params, l.was, l.id)
    next = editFrame(next, f.id, (x) => ({ ...x, comp }))
  }
  return next
}

/** A new effect layer in a video (`home`), with the effect's own settings. */
export function addNode(b: Board, fx: string, at: { x: number; y: number }, home?: string): { board: Board; id: string } {
  const e = effectOf(fx)
  if (!e) return { board: b, id: "" }
  const n: FxNode = { id: uid(), fx, params: structuredClone(e.params) as Record<string, unknown>, x: Math.round(at.x), y: Math.round(at.y), ...(home ? { home } : {}) }
  return { board: { ...b, nodes: [...b.nodes, n] }, id: n.id }
}

/** Frames, effects and links deleted: a deleted link, or a deleted effect's, is taken off (its target put back); a
    deleted frame's links go with it, and so do its effects linked nowhere else. */
export function remove(b: Board, ids: Set<string>): Board {
  let next = b
  for (const l of b.links) if ((ids.has(l.node) || ids.has(l.id)) && !ids.has(l.to.frame)) next = unlink(next, l.id)
  const links = next.links.filter((l) => !ids.has(l.node) && !ids.has(l.to.frame) && !ids.has(l.id))
  return {
    ...next,
    frames: next.frames.filter((f) => !ids.has(f.id)),
    // an effect goes with its video when it's linked into nothing that stays
    nodes: next.nodes.filter((n) => !ids.has(n.id) && !(n.home && ids.has(n.home) && !links.some((l) => l.node === n.id))),
    links,
  }
}

/** The effects listed in a video's layers: those linked into it, and those added to it and linked nowhere yet. */
export const effectsIn = (b: Board, frameId: string): FxNode[] => b.nodes.filter((n) => n.home === frameId || b.links.some((l) => l.node === n.id && l.to.frame === frameId))

/** Things moved on the board. */
export const move = (b: Board, ids: Set<string>, dx: number, dy: number): Board => ({
  ...b,
  frames: b.frames.map((f) => (ids.has(f.id) ? { ...f, x: Math.round(f.x + dx), y: Math.round(f.y + dy) } : f)),
  nodes: b.nodes.map((n) => (ids.has(n.id) ? { ...n, x: Math.round(n.x + dx), y: Math.round(n.y + dy) } : n)),
})

/** Copies of frames (their wires too, into the same nodes: change a node and both videos change) and of nodes, a
    little apart; the copies' ids back. */
export function duplicate(b: Board, ids: Set<string>, dx = 48, dy = 48): { board: Board; ids: string[] } {
  const made: string[] = []
  let next = b
  for (const f of b.frames.filter((x) => ids.has(x.id))) {
    const copy = copyFrame(f, { x: f.x + dx, y: f.y + dy })
    const wires: Link[] = []
    let comp = copy.comp
    for (const l of b.links.filter((x) => x.to.frame === f.id)) {
      const id = uid()
      wires.push({ ...l, id, to: { ...l.to, frame: copy.id } })
      // a motion block carries its wire's id: the copy's carries its own
      comp = { ...comp, scenes: comp.scenes.map((s) => ({ ...s, layers: s.layers.map((y) => (y.kind === "text" && y.tweens?.some((t) => t.id.startsWith(`fx:${l.id}:`)) ? { ...y, tweens: y.tweens.map((t) => (t.id.startsWith(`fx:${l.id}:`) ? { ...t, id: t.id.replace(`fx:${l.id}:`, `fx:${id}:`) } : t)) } : y)) })) }
    }
    next = { ...next, frames: [...next.frames, { ...copy, comp }], links: [...next.links, ...wires] }
    made.push(copy.id)
  }
  for (const n of b.nodes.filter((x) => ids.has(x.id))) {
    const copy = { ...n, id: uid(), params: structuredClone(n.params), x: n.x + dx, y: n.y + dy }
    next = { ...next, nodes: [...next.nodes, copy] }
    made.push(copy.id)
  }
  return { board: next, ids: made }
}

/** A frame for a video, put on the board. */
export const putVideo = (b: Board, comp: Comp, name: string, at: { x: number; y: number }, from?: string): { board: Board; id: string } => {
  const f = frameOf(comp, name, at, from)
  return { board: addFrames(b, f), id: f.id }
}

/** The wires into one target. */
export const linksInto = (b: Board, t: Target) => b.links.filter((l) => l.to.frame === t.frame && keyOf(l.to) === keyOf(t))

/** Frames in a row, left to right in the order given, top-aligned, evenly apart. */
export function arrange(b: Board, ids: string[], gap = 96): Board {
  const list = ids.map((id) => b.frames.find((f) => f.id === id)).filter((f): f is BoardFrame => !!f)
  if (!list.length) return b
  let x = Math.min(...list.map((f) => f.x))
  const y = Math.min(...list.map((f) => f.y))
  const at = new Map<string, { x: number; y: number }>()
  for (const f of list) {
    at.set(f.id, { x, y })
    x += f.w + gap
  }
  return { ...b, frames: b.frames.map((f) => (at.has(f.id) ? { ...f, ...at.get(f.id)! } : f)) }
}
