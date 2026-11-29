// A video's layers, the way the dock lists them and the timeline beside it draws them, row for row: its effects
// (newest on top), then the whole video, then its titles in the order they play (the picked scene's only, when a scene
// is picked). Each row knows what it's linked to.
import { effectOf, type Effect } from "./effects"
import { rowId, sockets, type Board, type BoardFrame, type FxNode, type Link, type Socket } from "./model"
import { effectsIn, isLocked, linksInto } from "./ops"
import { titleOf, type TitleState } from "./titles"

export type FxRow = { kind: "fx"; id: string; node: FxNode; e: Effect; links: Link[] }
export type SocketRow = { kind: "socket"; id: string; socket: Socket; links: Link[]; title: TitleState | null; locked: boolean }
export type Row = FxRow | SocketRow

export function rowsOf(b: Board, f: BoardFrame, scene: string | null): Row[] {
  const fx: Row[] = effectsIn(b, f.id)
    .slice()
    .reverse()
    .flatMap((n) => {
      const e = effectOf(n.fx)
      return e ? [{ kind: "fx" as const, id: n.id, node: n, e, links: b.links.filter((l) => l.node === n.id && l.to.frame === f.id) }] : []
    })
  const own: Row[] = sockets(f)
    .filter((s) => !scene || s.target.kind === "video" || ("scene" in s.target && s.target.scene === scene))
    .map((s) => ({ kind: "socket" as const, id: rowId(f.id, s.key), socket: s, links: linksInto(b, s.target), title: titleOf(f.comp, s.target), locked: isLocked(b, s.target) }))
  return [...fx, ...own]
}

/** When an effect's layer is on in its video: the span of what it's linked to there (all of it, linked to nothing yet
    or to the whole video). */
export function fxSpan(r: FxRow, f: BoardFrame): [number, number] {
  const all = sockets(f)
  const spans = r.links.map((l) => all.find((s) => s.key === (l.to.kind === "video" ? "video" : l.to.kind === "text" ? `t:${l.to.scene}:${l.to.layer}` : `w:${l.to.scene}`))?.span).filter((x): x is [number, number] => !!x)
  if (!spans.length) return all[0].span
  return [Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))]
}
