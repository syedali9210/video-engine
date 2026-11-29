// A project's canvas (or Drafts'): the board as one project sees it, its own videos only, its own camera. Everything
// done on it lands on the whole board (one file, one history): its videos replaced by what the canvas made of them, a
// new one put in the project, the rest of the board as it was.
import type { BoardStore } from "./store"
import { scopeOf, type Board, type Scope, type View } from "./model"

const DRAFTS = "\u0000drafts"
const cache = new WeakMap<Board, Map<string, Board>>()

/** the board as a project sees it (the same object for the same board, so nothing redraws for nothing) */
export function viewOf(b: Board, scope: Scope): Board {
  const key = scope ?? DRAFTS
  let m = cache.get(b)
  if (!m) cache.set(b, (m = new Map()))
  const hit = m.get(key)
  if (hit) return hit
  const view: View = scope ? ((b.projects ?? []).find((p) => p.id === scope)?.view ?? { x: 120, y: 120, z: 0.75 }) : b.view
  const out: Board = { ...b, frames: b.frames.filter((f) => scopeOf(f) === scope), view }
  m.set(key, out)
  return out
}

/** what a project's canvas made, put back into the whole board */
function putBack(full: Board, part: Board, scope: Scope): Board {
  const others = full.frames.filter((f) => scopeOf(f) !== scope)
  const mine = part.frames.map((f) => (scopeOf(f) === scope ? f : { ...f, project: scope ?? undefined }))
  const projects = scope ? (full.projects ?? []).map((p) => (p.id === scope ? { ...p, view: part.view } : p)) : full.projects
  return { ...part, frames: [...others, ...mine], view: scope ? full.view : part.view, projects }
}

/** A project's canvas: a store over the whole board that shows and changes that project's videos only. */
export function scoped(store: BoardStore, scope: Scope): BoardStore {
  const see = (b: Board) => viewOf(b, scope)
  return {
    ...store,
    board: see(store.board),
    set: (fn, o) =>
      see(
        store.set((b) => {
          const part = see(b)
          const next = fn(part)
          return next === part ? b : putBack(b, next, scope)
        }, o),
      ),
    undo: () => {
      const b = store.undo()
      return b && see(b)
    },
    redo: () => {
      const b = store.redo()
      return b && see(b)
    },
    now: () => see(store.now()),
  }
}
