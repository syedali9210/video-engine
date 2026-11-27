// The board's state: kept on the engine's server (server/board.ts: the same board in the browser and the desktop
// app) and in this window's storage for an instant start, with its own undo history. A burst of changes (a drag, a
// slider) is one step back.
import { useCallback, useEffect, useRef, useState } from "react"
import { boardOf, type Board } from "./model"

const KEY = "anim-engine:board"
const AT = "anim-engine:board-at"
export type Kept = { board: Board; active?: string; at: string }

function local(): Kept | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") as Kept | null
    const board = raw && boardOf(raw.board)
    return board ? { board, active: raw!.active, at: localStorage.getItem(AT) ?? raw!.at ?? "" } : null
  } catch {
    return null
  }
}
function keepLocal(k: Kept) {
  try {
    localStorage.setItem(KEY, JSON.stringify(k))
    localStorage.setItem(AT, k.at)
  } catch {
    // too big for this window's storage, or a private window: the server's copy is the one that lasts
  }
}

export type BoardStore = {
  board: Board
  /** the video open in the editor (and Export's), kept with the board */
  active: string | undefined
  /** a change; `quiet` leaves no step back (a drag after its checkpoint, the editor's own edits landing) */
  set: (fn: (b: Board) => Board, o?: { quiet?: boolean }) => Board
  setActive: (id: string | undefined) => void
  /** the board as it is now: the next step back (before a drag) */
  checkpoint: () => void
  undo: () => Board | null
  redo: () => Board | null
  canUndo: boolean
  canRedo: boolean
  /** the server's copy has been read (or there isn't one): from then on, every change is kept */
  ready: boolean
  /** the latest board, between renders */
  now: () => Board
}

/** `seed`: the board to start with when there's none yet (the video that was open becomes its first frame).
    `merge`: the server's board, newer than this window's, with anything of this window's it must keep (its own open
    video, when that isn't on the board). `arrived`: the board that came of it (made elsewhere: the desktop app,
    another browser), now this window's. */
export function useBoard(seed: () => { board: Board; active?: string }, arrived?: (k: Kept) => void, merge?: (server: Kept, mine: Kept) => Kept): BoardStore {
  const first = useRef<Kept | null>(null)
  if (!first.current) first.current = local() ?? { ...seed(), at: "" }
  const [board, setBoard] = useState<Board>(first.current.board)
  const [active, setActiveState] = useState<string | undefined>(first.current.active)
  const ref = useRef(board)
  const activeRef = useRef(active)
  const past = useRef<Board[]>([])
  const future = useRef<Board[]>([])
  const last = useRef(0)
  const [, tick] = useState(0)
  const [ready, setReady] = useState(false)
  const atRef = useRef(first.current.at)

  const set = useCallback((fn: (b: Board) => Board, o: { quiet?: boolean } = {}) => {
    const cur = ref.current
    const next = fn(cur)
    if (next === cur) return cur
    if (!o.quiet) {
      const t = performance.now()
      // a burst of changes, typing or a slider, is one step back
      if (t - last.current > 500 || !past.current.length) {
        past.current.push(cur)
        if (past.current.length > 120) past.current.shift()
      }
      last.current = t
      future.current = []
      tick((n) => n + 1)
    }
    ref.current = next
    setBoard(next)
    return next
  }, [])
  const checkpoint = useCallback(() => {
    past.current.push(ref.current)
    if (past.current.length > 120) past.current.shift()
    future.current = []
    last.current = performance.now()
    tick((n) => n + 1)
  }, [])
  const travel = (from: { current: Board[] }, to: { current: Board[] }) => {
    const b = from.current.pop()
    if (!b) return null
    to.current.push(ref.current)
    last.current = 0
    ref.current = b
    setBoard(b)
    tick((n) => n + 1)
    return b
  }
  const undo = useCallback(() => travel(past, future), [])
  const redo = useCallback(() => travel(future, past), [])
  const setActive = useCallback((id: string | undefined) => {
    activeRef.current = id
    setActiveState(id)
  }, [])

  // the server's copy, once: newer than this window's, it wins (the desktop app and the browser share it)
  const arrivedRef = useRef(arrived)
  arrivedRef.current = arrived
  useEffect(() => {
    let live = true
    fetch("/__board/get")
      .then((r) => (r.ok ? (r.json() as Promise<{ board?: unknown; active?: string; at?: string } | null>) : null))
      .then((j) => {
        if (!live || !j) return
        const b = boardOf(j.board)
        const mine = first.current?.at ?? ""
        if (b && j.at && j.at > mine) {
          const server: Kept = { board: b, active: b.frames.some((f) => f.id === j.active) ? j.active : undefined, at: j.at }
          const k = merge && first.current ? merge(server, first.current) : server
          atRef.current = j.at
          ref.current = k.board
          setBoard(k.board)
          activeRef.current = k.active
          setActiveState(k.active)
          past.current = []
          future.current = []
          arrivedRef.current?.(k)
        }
      })
      .catch(() => {
        // no engine server (a static build): this window's storage is all there is
      })
      .finally(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [])

  // kept a moment after each change (here at once on the way out); on the server only once its copy has been read, so
  // a fresh window never writes over a board made elsewhere. This window's copy carries the time of the last copy the
  // server took: a newer one there (made in another window) wins the next time either opens.
  useEffect(() => {
    const t = setTimeout(() => {
      const at = new Date().toISOString()
      const k: Kept = { board: ref.current, active: activeRef.current, at }
      const mine = () => keepLocal({ ...k, at: atRef.current })
      if (!ready) return mine()
      fetch("/__board/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(k) }).then(
        (r) => {
          if (!r.ok) return mine()
          atRef.current = at
          keepLocal(k)
        },
        mine,
      )
    }, 700)
    const now = () => keepLocal({ board: ref.current, active: activeRef.current, at: atRef.current })
    addEventListener("pagehide", now)
    return () => {
      clearTimeout(t)
      removeEventListener("pagehide", now)
    }
  }, [board, active, ready])

  return { board, active, set, setActive, checkpoint, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0, ready, now: () => ref.current }
}
