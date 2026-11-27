// The infinite canvas: the board under a camera. Two fingers (or the wheel) move around it, a pinch (or Ctrl and the
// wheel) zooms where you point, Space or the hand drags it. Frames are your videos, each in its own shape, playing
// while you point at one (one at a time: a whole film drawn live is heavy) or while its play is pressed. Beside a
// video, a strip of what an effect can be wired into: the whole video, then every title. Effects are nodes; drag
// from a node's dot onto a title (or the other way) to wire it. Nothing on the board ever changes a video by being
// looked at: a video changes only when you wire, unwire or tune an effect, or edit it.
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react"
import { Pause, Play, TextT, FilmSlate, Sparkle } from "../icons"
import { CompPoster } from "../FilmPoster"
import { total, type Comp } from "../studio/comp"
import { SIZES } from "../studio/config"
import { catOf, effectOf, summary, type Category, type Params } from "./effects"
import { EffectPreview } from "./previews"
import { aspectOf, bounds, heightOf, keyOf, nodeIn, NODE_W, ROW_H, socketAt, sockets, STRIP_PAD, STRIP_W, type Board, type BoardFrame, type FxNode, type SocketKind, type View } from "./model"
import { duplicate, link, move } from "./ops"
import type { BoardStore } from "./store"

export type Tool = "select" | "hand"
export type XY = { x: number; y: number }
export type BoardHandle = {
  zoomBy: (k: number) => void
  zoomTo: (z: number) => void
  fit: (ids?: Set<string>) => void
  /** these in view: nothing moves if they are, the board slides if they'd fit, else it zooms out to them */
  reveal: (ids: Set<string>) => void
  /** the middle of what's on screen, on the board */
  center: () => XY
  zoom: () => number
}
type Wiring = { from: { node: string } | { frame: string; key: string; kind: SocketKind }; at: XY }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
const shapeName = (size: string) => SIZES.find((x) => x.id === size)?.name.replace(/ 4K$/, "") ?? size
const MIN_Z = 0.08
const MAX_Z = 4
const clampZ = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z))
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** a wire from a socket (on a strip's edge) to a node's input */
export function curve(a: XY, b: XY) {
  const dx = Math.max(56, Math.abs(b.x - a.x) * 0.45)
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`
}

type Props = {
  store: BoardStore
  sel: Set<string>
  setSel: (s: Set<string>) => void
  tool: Tool
  active?: string
  /** an effect being dragged in from the library (its kind): every strip opens, the titles it fits light up */
  dragFx: Category | null
  product: string
  accent?: string
  still: string
  linkFor: (c: Comp) => Promise<string>
  onOpen: (id: string) => void
  /** something dropped from the library or from the Finder, at a place on the board, maybe onto a title or a video */
  onDrop: (e: DragEvent, at: XY, over: { frame?: string; socket?: string }) => void
  onZoom: (z: number) => void
  say: (s: string) => void
}

export const BoardView = forwardRef<BoardHandle, Props>(function BoardView(p, ref) {
  const { store, sel, setSel, tool } = p
  const board = store.board
  const host = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const cam = useRef<View>({ ...board.view })
  const space = useRef(false)
  const [spaceOn, setSpaceOn] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const [hot, setHot] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [wiring, setWiring] = useState<Wiring | null>(null)
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [dropKey, setDropKey] = useState<string | null>(null)
  const [files, setFiles] = useState(false)
  const [panning, setPanning] = useState(false)
  const onZoom = useRef(p.onZoom)
  onZoom.current = p.onZoom

  /* ---------- the camera ---------- */
  const paint = useCallback(() => {
    const el = world.current
    if (!el) return
    const c = cam.current
    el.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) scale(${c.z})`
    el.style.setProperty("--z", String(c.z))
    el.toggleAttribute("data-far", c.z < 0.42)
    host.current?.style.setProperty("--grid", `${Math.max(8, 24 * c.z)}px`)
    host.current?.style.setProperty("--gx", `${c.x}px`)
    host.current?.style.setProperty("--gy", `${c.y}px`)
  }, [])
  // where the camera is, kept with the board a moment after it stops (never as a step back)
  const keepCam = useRef(0)
  const moved = useCallback(() => {
    paint()
    onZoom.current(cam.current.z)
    clearTimeout(keepCam.current)
    keepCam.current = window.setTimeout(() => store.set((b) => ({ ...b, view: { ...cam.current } }), { quiet: true }), 400)
  }, [paint, store])
  useLayoutEffect(paint, [paint])
  useEffect(() => () => clearTimeout(keepCam.current), [])

  const toWorld = useCallback((cx: number, cy: number): XY => {
    const r = host.current!.getBoundingClientRect()
    const c = cam.current
    return { x: (cx - r.left - c.x) / c.z, y: (cy - r.top - c.y) / c.z }
  }, [])
  const zoomAround = useCallback(
    (k: number, cx?: number, cy?: number) => {
      const r = host.current!.getBoundingClientRect()
      const px = cx ?? r.left + r.width / 2
      const py = cy ?? r.top + r.height / 2
      const c = cam.current
      const z = clampZ(c.z * k)
      const wx = (px - r.left - c.x) / c.z
      const wy = (py - r.top - c.y) / c.z
      cam.current = { x: px - r.left - wx * z, y: py - r.top - wy * z, z }
      moved()
    },
    [moved],
  )
  // a camera move from one place to another, short and eased (none under reduced motion)
  const glide = useRef(0)
  const flyTo = useCallback(
    (to: View) => {
      cancelAnimationFrame(glide.current)
      const from = { ...cam.current }
      if (reduced()) {
        cam.current = to
        return moved()
      }
      const t0 = performance.now()
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / 260)
        const e = 1 - (1 - k) ** 3
        cam.current = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, z: from.z + (to.z - from.z) * e }
        paint()
        if (k < 1) glide.current = requestAnimationFrame(step)
        else moved()
      }
      glide.current = requestAnimationFrame(step)
    },
    [moved, paint],
  )
  const fitTries = useRef(0)
  const fit = useCallback(
    (ids?: Set<string>) => {
      const now = store.now()
      // a video comes with the effects wired into it
      const with_ = ids && ids.size ? new Set([...ids, ...now.links.filter((l) => ids.has(l.to.frame)).map((l) => l.node)]) : undefined
      const b = bounds(now, with_)
      const r = host.current?.getBoundingClientRect()
      if (!b || !r) return
      // the board isn't laid out yet (a window still opening, a panel still sizing): try again next frame
      if (r.width < 240 || r.height < 200) {
        if (fitTries.current++ < 60) requestAnimationFrame(() => fit(ids))
        return
      }
      fitTries.current = 0
      const pad = 72
      const z = clampZ(Math.min((r.width - pad * 2) / b.w, (r.height - pad * 2) / b.h, ids?.size ? 1.4 : 1))
      flyTo({ x: r.width / 2 - (b.x + b.w / 2) * z, y: r.height / 2 - (b.y + b.h / 2) * z, z })
    },
    [flyTo, store],
  )
  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (k) => zoomAround(k),
      zoomTo: (z) => zoomAround(z / cam.current.z),
      fit,
      reveal: (ids) => {
        const b = bounds(store.now(), ids)
        const r = host.current?.getBoundingClientRect()
        if (!b || !r) return
        const c = cam.current
        const pad = 32
        const sx = b.x * c.z + c.x
        const sy = b.y * c.z + c.y
        const sw = b.w * c.z
        const sh = b.h * c.z
        if (sx >= pad && sy >= pad && sx + sw <= r.width - pad && sy + sh <= r.height - pad) return
        if (sw <= r.width - pad * 2 && sh <= r.height - pad * 2) flyTo({ x: r.width / 2 - (b.x + b.w / 2) * c.z, y: r.height / 2 - (b.y + b.h / 2) * c.z, z: c.z })
        else fit(ids)
      },
      center: () => {
        const r = host.current!.getBoundingClientRect()
        return toWorld(r.left + r.width / 2, r.top + r.height / 2)
      },
      zoom: () => cam.current.z,
    }),
    [fit, flyTo, store, toWorld, zoomAround],
  )
  // the first time there's something on the board and nowhere saved to look, everything in view
  const fitted = useRef(false)
  useEffect(() => {
    if (fitted.current || !board.frames.length) return
    fitted.current = true
    const v = board.view
    // a camera kept from a board too small to have seen anything (or never moved) is set again on what's there
    if ((v.x === 120 && v.y === 120 && v.z === 0.75) || v.z <= MIN_Z + 1e-6) requestAnimationFrame(() => fit())
  }, [board.frames.length, board.view, fit])

  // the wheel and the trackpad: two fingers move, a pinch (Ctrl) or Cmd and the wheel zoom where you point
  useEffect(() => {
    const el = host.current!
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest(".bd-scroll")) return
      e.preventDefault()
      cancelAnimationFrame(glide.current)
      const line = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
      if (e.ctrlKey || e.metaKey) return zoomAround(Math.exp(-e.deltaY * line * (e.ctrlKey ? 0.0105 : 0.0022)), e.clientX, e.clientY)
      const c = cam.current
      cam.current = { ...c, x: c.x - e.deltaX * line, y: c.y - e.deltaY * line }
      moved()
    }
    // Safari's own pinch
    let last = 1
    const gs = (e: Event) => {
      e.preventDefault()
      last = 1
    }
    const gc = (e: Event) => {
      e.preventDefault()
      const g = e as Event & { scale: number; clientX: number; clientY: number }
      zoomAround(g.scale / last, g.clientX, g.clientY)
      last = g.scale
    }
    el.addEventListener("wheel", wheel, { passive: false })
    el.addEventListener("gesturestart", gs)
    el.addEventListener("gesturechange", gc)
    return () => {
      el.removeEventListener("wheel", wheel)
      el.removeEventListener("gesturestart", gs)
      el.removeEventListener("gesturechange", gc)
    }
  }, [moved, zoomAround])

  // Space held: the hand, for as long as it's down
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest("input, textarea, select, [contenteditable]")
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e.target) || e.repeat) return
      e.preventDefault()
      space.current = true
      setSpaceOn(true)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space") return
      space.current = false
      setSpaceOn(false)
    }
    addEventListener("keydown", down)
    addEventListener("keyup", up)
    return () => {
      removeEventListener("keydown", down)
      removeEventListener("keyup", up)
    }
  }, [])

  /* ---------- pointing at a video plays it (after a moment, so passing over a row of them doesn't) ---------- */
  useEffect(() => {
    if (!hover) return setHot(null)
    const t = setTimeout(() => setHot(hover), 380)
    return () => clearTimeout(t)
  }, [hover])
  const live = pinned ?? (panning || wiring ? null : hot)

  /* ---------- pressing, dragging ---------- */
  const press = useRef<null | { kind: "move"; x: number; y: number; ids: Set<string>; base: Board; started: boolean } | { kind: "pan"; x: number; y: number } | { kind: "marquee"; x: number; y: number; add: Set<string> } | { kind: "wire" }>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return
    const el = e.target as Element
    if (el.closest("button, input, a, [data-noboard]")) return
    cancelAnimationFrame(glide.current)
    const handy = e.button === 1 || tool === "hand" || space.current
    host.current!.setPointerCapture(e.pointerId)
    if (handy) {
      press.current = { kind: "pan", x: e.clientX, y: e.clientY }
      setPanning(true)
      return
    }
    const nodeIn = el.closest<HTMLElement>("[data-node-in]")
    const sock = el.closest<HTMLElement>("[data-socket]")
    if (nodeIn || sock) {
      const at = toWorld(e.clientX, e.clientY)
      setWiring(nodeIn ? { from: { node: nodeIn.dataset.nodeIn! }, at } : { from: { frame: sock!.dataset.frame!, key: sock!.dataset.socket!, kind: sock!.dataset.kind as SocketKind }, at })
      press.current = { kind: "wire" }
      return
    }
    const wire = el.closest<SVGElement>("[data-link]")
    if (wire) {
      const id = wire.dataset.link!
      setSel(e.shiftKey ? new Set([...sel, id]) : new Set([id]))
      press.current = null
      return
    }
    const item = el.closest<HTMLElement>("[data-item]")
    if (item) {
      const id = item.dataset.item!
      let ids = sel
      if (e.shiftKey || e.metaKey) {
        ids = new Set(sel)
        if (ids.has(id)) ids.delete(id)
        else ids.add(id)
        setSel(ids)
      } else if (!sel.has(id)) {
        ids = new Set([id])
        setSel(ids)
      }
      const movable = new Set([...ids].filter((x) => board.frames.some((f) => f.id === x) || board.nodes.some((n) => n.id === x)))
      let base = board
      // Option-drag: copies, dragged (another video from this one)
      if (e.altKey && movable.size) {
        const d = duplicate(board, movable, 0, 0)
        base = d.board
        store.set(() => d.board)
        const copies = new Set(d.ids)
        setSel(copies)
        press.current = { kind: "move", x: e.clientX, y: e.clientY, ids: copies, base, started: true }
        return
      }
      press.current = { kind: "move", x: e.clientX, y: e.clientY, ids: movable, base, started: false }
      return
    }
    // the empty board: a box that picks what it touches
    const r = host.current!.getBoundingClientRect()
    press.current = { kind: "marquee", x: e.clientX - r.left, y: e.clientY - r.top, add: e.shiftKey ? new Set(sel) : new Set() }
    if (!e.shiftKey) setSel(new Set())
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const pr = press.current
    if (!pr) return
    if (pr.kind === "pan") {
      const c = cam.current
      cam.current = { ...c, x: c.x + e.clientX - pr.x, y: c.y + e.clientY - pr.y }
      pr.x = e.clientX
      pr.y = e.clientY
      moved()
      return
    }
    if (pr.kind === "wire") {
      const at = toWorld(e.clientX, e.clientY)
      setWiring((w) => (w ? { ...w, at } : w))
      return
    }
    if (pr.kind === "move") {
      const dx = (e.clientX - pr.x) / cam.current.z
      const dy = (e.clientY - pr.y) / cam.current.z
      if (!pr.started) {
        if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) < 4) return
        pr.started = true
        store.checkpoint()
      }
      store.set(() => move(pr.base, pr.ids, dx, dy), { quiet: true })
      return
    }
    const r = host.current!.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    const box = { x: Math.min(pr.x, x), y: Math.min(pr.y, y), w: Math.abs(x - pr.x), h: Math.abs(y - pr.y) }
    setMarquee(box)
    const c = cam.current
    const wb = { x: (box.x - c.x) / c.z, y: (box.y - c.y) / c.z, w: box.w / c.z, h: box.h / c.z }
    const hit = (x0: number, y0: number, w: number, h: number) => x0 < wb.x + wb.w && x0 + w > wb.x && y0 < wb.y + wb.h && y0 + h > wb.y
    const ids = new Set(pr.add)
    for (const f of board.frames) if (hit(f.x, f.y, f.w, heightOf(f))) ids.add(f.id)
    for (const n of board.nodes) if (hit(n.x, n.y, NODE_W, 120)) ids.add(n.id)
    setSel(ids)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const pr = press.current
    press.current = null
    setMarquee(null)
    if (pr?.kind === "pan") setPanning(false)
    if (pr?.kind === "wire" && wiring) {
      const el = document.elementFromPoint(e.clientX, e.clientY)
      const nodeIn = el?.closest<HTMLElement>("[data-node-in]")
      const sock = el?.closest<HTMLElement>("[data-socket]")
      const from = wiring.from
      setWiring(null)
      let nodeId: string | null = null
      let target: { frame: string; key: string } | null = null
      if ("node" in from && sock) {
        nodeId = from.node
        target = { frame: sock.dataset.frame!, key: sock.dataset.socket! }
      } else if (!("node" in from) && nodeIn) {
        nodeId = nodeIn.dataset.nodeIn!
        target = { frame: from.frame, key: from.key }
      }
      if (!nodeId || !target) return
      const f = board.frames.find((x) => x.id === target!.frame)
      const s = f && sockets(f).find((x) => x.key === target!.key)
      const n = board.nodes.find((x) => x.id === nodeId)
      const e2 = n && effectOf(n.fx)
      if (!s || !e2) return
      if (catOf(e2.cat).accepts !== s.target.kind) return p.say(`${catOf(e2.cat).name} goes into ${catOf(e2.cat).accepts === "video" ? "a whole video" : catOf(e2.cat).accepts === "words" ? "a generated film's words" : "a title"}`)
      store.set((b) => link(b, nodeId!, s.target))
      p.say(`${e2.name} is on “${s.label}”`)
    }
  }

  /* ---------- dropping from the library, or from the Finder ---------- */
  const ours = (e: DragEvent) => [...e.dataTransfer.types].some((t) => t.startsWith("application/x-engine-") || t === "Files")
  const onDragOver = (e: DragEvent) => {
    if (!ours(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "copy"
    if ([...e.dataTransfer.types].includes("Files")) setFiles(true)
    const row = (document.elementFromPoint(e.clientX, e.clientY) as Element | null)?.closest<HTMLElement>("[data-socket]")
    const k = row ? `${row.dataset.frame}|${row.dataset.socket}` : null
    setDropKey((d) => (d === k ? d : k))
  }
  const onDrop = (e: DragEvent) => {
    setFiles(false)
    setDropKey(null)
    if (!ours(e)) return
    e.preventDefault()
    const el = document.elementFromPoint(e.clientX, e.clientY) as Element | null
    const row = el?.closest<HTMLElement>("[data-socket]")
    const frame = el?.closest<HTMLElement>("[data-frame]")
    p.onDrop(e, toWorld(e.clientX, e.clientY), { frame: row?.dataset.frame ?? frame?.dataset.frame, socket: row?.dataset.socket })
  }

  /* ---------- what's drawn ---------- */
  const frames = useMemo(() => new Map(board.frames.map((f) => [f.id, f])), [board.frames])
  const nodes = useMemo(() => new Map(board.nodes.map((n) => [n.id, n])), [board.nodes])
  // per frame: its sockets' wires' colours, by socket
  const wired = useMemo(() => {
    const m = new Map<string, Map<string, string[]>>()
    for (const l of board.links) {
      const n = nodes.get(l.node)
      const e = n && effectOf(n.fx)
      if (!e) continue
      const byKey = m.get(l.to.frame) ?? new Map<string, string[]>()
      const k = keyOf(l.to)
      byKey.set(k, [...(byKey.get(k) ?? []), catOf(e.cat).color])
      m.set(l.to.frame, byKey)
    }
    return m
  }, [board.links, nodes])
  const accept: SocketKind | null = p.dragFx ? catOf(p.dragFx).accepts : wiring && "node" in wiring.from ? (() => {
    const n = nodes.get((wiring.from as { node: string }).node)
    const e = n && effectOf(n.fx)
    return e ? catOf(e.cat).accepts : null
  })() : null
  const wiringFromSocket = wiring && !("node" in wiring.from) ? (wiring.from as { kind: SocketKind }).kind : null

  // leaving a video for its strip (across the gap between them) keeps it pointed at for a moment
  const leave = useRef(0)
  const onHover = useCallback((id: string | null) => {
    clearTimeout(leave.current)
    if (id) setHover(id)
    else leave.current = window.setTimeout(() => setHover(null), 220)
  }, [])
  useEffect(() => () => clearTimeout(leave.current), [])
  const onPlay = useCallback((id: string) => setPinned((x) => (x === id ? null : id)), [])

  const wires = board.links.flatMap((l) => {
    const n = nodes.get(l.node)
    const f = frames.get(l.to.frame)
    const e = n && effectOf(n.fx)
    const a = f && socketAt(f, keyOf(l.to))
    if (!n || !a || !e) return []
    return [{ id: l.id, d: curve(a, nodeIn(n)), color: catOf(e.cat).color }]
  })
  let temp: string | null = null
  if (wiring) {
    if ("node" in wiring.from) {
      const n = nodes.get(wiring.from.node)
      if (n) temp = curve(wiring.at, nodeIn(n))
    } else {
      const f = frames.get(wiring.from.frame)
      const a = f && socketAt(f, wiring.from.key)
      if (a) temp = curve(a, wiring.at)
    }
  }

  return (
    <div
      ref={host}
      className={`bd-host ${tool === "hand" || spaceOn ? "bd-hand" : ""} ${panning ? "bd-panning" : ""} ${wiring ? "bd-wiring" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDragOver={onDragOver}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return
        setFiles(false)
        setDropKey(null)
      }}
      onDrop={onDrop}
      // a double-click on a video opens it on its timeline (the board holds the pointer while it's pressed, so the
      // double-click lands here: what's under it says which video)
      onDoubleClick={(e) => {
        const f = (document.elementFromPoint(e.clientX, e.clientY) as Element | null)?.closest<HTMLElement>(".bd-frame")
        if (f?.dataset.frame && !(e.target as Element).closest("button")) p.onOpen(f.dataset.frame)
      }}
      role="application"
      aria-label="Canvas: your videos and their effects"
    >
      <div ref={world} className="bd-world">
        <svg className="bd-wires" width="1" height="1" aria-hidden>
          {wires.map((w) => (
            <g key={w.id}>
              <path className="bd-wire-hit" data-link={w.id} d={w.d} />
              <path className="bd-wire" d={w.d} style={{ stroke: w.color }} data-sel={sel.has(w.id) || undefined} />
            </g>
          ))}
          {temp && <path className="bd-wire bd-wire-temp" d={temp} />}
        </svg>
        {board.frames.map((f) => (
          <FrameCard key={f.id} f={f} selected={sel.has(f.id)} active={p.active === f.id} live={live === f.id} playing={pinned === f.id} product={p.product} accent={p.accent} still={p.still} linkFor={p.linkFor} onHover={onHover} onPlay={onPlay} />
        ))}
        {board.frames.map((f) => {
          const links = wired.get(f.id)
          const show = sel.has(f.id) || hover === f.id || !!p.dragFx || !!wiring || !!links
          if (!show) return null
          return <Strip key={`s${f.id}`} f={f} links={links} accept={accept} from={wiringFromSocket} drop={dropKey?.startsWith(`${f.id}|`) ? dropKey.slice(f.id.length + 1) : null} onHover={onHover} />
        })}
        {board.nodes.map((n) => (
          <NodeCard key={n.id} n={n} params={n.params as Params} selected={sel.has(n.id)} wired={board.links.filter((l) => l.node === n.id).length} target={!!wiringFromSocket} />
        ))}
      </div>
      {marquee && <div className="bd-marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
      {files && (
        <div className="bd-files" aria-hidden>
          <span>Drop to put each picture or video on the canvas as a video of its own</span>
        </div>
      )}
      {!board.frames.length && !board.nodes.length && (
        <div className="bd-empty">
          <p className="bd-empty-t">Your canvas</p>
          <p className="bd-empty-s">Drag a template here from the left, or drop a picture or a video from your Mac.</p>
        </div>
      )}
    </div>
  )
})

/* ---------------- a video ---------------- */

const FrameCard = memo(function FrameCard({ f, selected, active, live, playing, product, accent, still, linkFor, onHover, onPlay }: { f: BoardFrame; selected: boolean; active: boolean; live: boolean; playing: boolean; product: string; accent?: string; still: string; linkFor: (c: Comp) => Promise<string>; onHover: (id: string | null) => void; onPlay: (id: string) => void }) {
  const ar = aspectOf(f.comp)
  const [link, setLink] = useState<string | null>(null)
  const [ready, setReady] = useState<string | null>(null)
  useEffect(() => {
    if (!live) return
    let on = true
    linkFor(f.comp).then(
      (l) => on && setLink(l),
      () => on && setLink(null),
    )
    return () => {
      on = false
    }
  }, [live, f.comp, linkFor])
  const show = live && !!link && !reduced()
  return (
    <div
      className="bd-frame"
      data-item={f.id}
      data-frame={f.id}
      aria-selected={selected}
      aria-label={`${f.name}, a video`}
      style={{ left: f.x, top: f.y, width: f.w, height: f.w / ar }}
      onPointerEnter={() => onHover(f.id)}
      onPointerLeave={() => onHover(null)}
    >
      <div className="bd-label">
        <span className="bd-label-n">{f.name}</span>
        <span className="bd-label-m">
          {clock(total(f.comp))} · {shapeName(f.comp.size)}
        </span>
        {active && <span className="bd-label-on">Open</span>}
      </div>
      <div className="bd-shot">
        <CompPoster bare comp={f.comp} product={product} accent={accent} still={still} />
        {show && <iframe key={link} src={link!} title={`${f.name}, playing`} tabIndex={-1} aria-hidden onLoad={() => setTimeout(() => setReady(link), 650)} data-ready={ready === link || undefined} />}
      </div>
      <button type="button" className="bd-play" data-on={playing || undefined} aria-label={playing ? `Stop ${f.name}` : `Play ${f.name}`} onClick={() => onPlay(f.id)}>
        {playing ? <Pause size={12} weight="fill" /> : <Play size={12} weight="fill" />}
      </button>
    </div>
  )
})

/* ---------------- what an effect can be wired into, beside a video ---------------- */

const Strip = memo(function Strip({ f, links, accept, from, drop, onHover }: { f: BoardFrame; links?: Map<string, string[]>; accept: SocketKind | null; from: SocketKind | null; drop: string | null; onHover: (id: string | null) => void }) {
  const list = sockets(f)
  return (
    <div className="bd-strip" style={{ left: f.x + f.w + 16, top: f.y, width: STRIP_W, paddingBlock: STRIP_PAD }} onPointerEnter={() => onHover(f.id)} onPointerLeave={() => onHover(null)}>
      {list.map((s) => {
        const colors = links?.get(s.key) ?? []
        const ok = accept ? accept === s.target.kind : undefined
        return (
          <div key={s.key} className="bd-row" data-socket={s.key} data-frame={f.id} data-kind={s.target.kind} data-ok={ok} data-drop={drop === s.key || undefined} data-dim={from ? true : undefined} style={{ height: ROW_H }} title={`${s.label} · ${s.sub}`}>
            <span className="bd-row-g" aria-hidden>
              {s.target.kind === "video" ? <FilmSlate size={13} /> : s.target.kind === "words" ? <Sparkle size={13} /> : <TextT size={13} />}
            </span>
            <span className="bd-row-t">{s.label}</span>
            <span className="bd-row-s">{s.target.kind === "video" ? s.sub : s.scene + 1}</span>
            {colors.length > 0 && (
              <span className="bd-row-dots" aria-hidden>
                {colors.slice(0, 4).map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
            )}
            <span className="bd-sock" aria-hidden style={colors[0] ? ({ "--k": colors[0] } as CSSProperties) : undefined} />
          </div>
        )
      })}
    </div>
  )
})

/* ---------------- an effect ---------------- */

const NodeCard = memo(function NodeCard({ n, params, selected, wired, target }: { n: FxNode; params: Params; selected: boolean; wired: number; /** a wire is being drawn from a title: every node can take it */ target: boolean }) {
  // its preview moves only while it's pointed at or picked: a board of effects never animates on its own
  const [hot, setHot] = useState(false)
  const e = effectOf(n.fx)
  if (!e) return null
  const cat = catOf(e.cat)
  return (
    <div className="bd-node" data-item={n.id} data-node={n.id} data-hot={hot || selected || undefined} aria-selected={selected} aria-label={`${e.name}, ${cat.name}`} style={{ left: n.x, top: n.y, width: NODE_W, "--k": cat.color } as CSSProperties} onPointerEnter={() => setHot(true)} onPointerLeave={() => setHot(false)}>
      <span className="bd-node-in" data-node-in={n.id} data-target={target || undefined} title="Drag from here onto a title to wire it" />
      <div className="bd-node-head">
        <i aria-hidden />
        <span className="bd-node-n">{e.name}</span>
        <span className="bd-node-c">{cat.name}</span>
      </div>
      <div className="bd-node-shot">
        <EffectPreview e={e} params={params} still={!hot && !selected} />
      </div>
      <div className="bd-node-foot">
        <span className="truncate">{summary(e.cat, params)}</span>
        <span className="bd-node-w">{wired ? `${wired} wired` : "not wired"}</span>
      </div>
    </div>
  )
})
