// The infinite canvas: your videos on one board under a camera. Two fingers (or the wheel) move around it, a pinch (or
// Ctrl and the wheel) zooms where you point, Space or the hand drags it. Every video is an artboard in its own shape,
// playing: the ones most in view play live (a few at a time: a whole film drawn live is heavy), the rest hold their
// poster. Pick a video and it deals out its scenes under it, one card per scene, scene by scene, each its own still
// (its live picture when you point at it or pick it). Nothing on the board ever changes a video by being looked at: a
// video changes only when you link, unlink or tune an effect, or edit it.
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type MutableRefObject } from "react"
import { CompPoster } from "../FilmPoster"
import { starts, total, sceneLabel, type Comp } from "../studio/comp"
import { SIZES } from "../studio/config"
import { direct } from "../studio/director"
import { fillCss, isDark } from "../studio/look"
import { aspectOf, bounds, flowAt, heightOf, sceneComps, type Board, type BoardFrame, type Link, type View } from "./model"
import { SceneGraph, graphLayout } from "./SceneGraph"
import { assetsOf, type Asset, type AssetChange } from "./assets"
import { duplicate, move } from "./ops"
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
/** stills of a video at these moments, each told as it's ready (the engine's renderer) */
export type Stills = (c: Comp, times: number[], ready?: (urls: (string | undefined)[]) => void, px?: number) => Promise<string[]>

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
const shapeName = (size: string) => SIZES.find((x) => x.id === size)?.name.replace(/ 4K$/, "") ?? size
const MIN_Z = 0.08
const MAX_Z = 4
const clampZ = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z))
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches
/** how many videos play at once on their own (the picked one and the one pointed at come on top) */
const LIVE_CAP = 3

/** A scene, picked on the board: its id in a selection. */
export const sceneSel = (frame: string, scene: string) => `scene:${frame}|${scene}`
export const parseScene = (id: string): { frame: string; scene: string } | null => {
  if (!id.startsWith("scene:")) return null
  const [frame, scene] = id.slice(6).split("|")
  return frame && scene ? { frame, scene } : null
}

/* ---------------- where a picked video's scenes sit ---------------- */

const ROW_GAP = 64
const CARD_GAP = 20
/** Each scene's card under its video, left to right from its left edge: a row as tall as half the video (within
    reason), every card in the video's shape. */
export function sceneSlots(f: BoardFrame): { x: number; y: number; w: number; h: number }[] {
  const h0 = heightOf(f)
  const ar = aspectOf(f.comp)
  const h = Math.round(Math.min(220, Math.max(96, h0 * 0.48)))
  const w = Math.round(h * ar)
  const y = f.y + h0 + ROW_GAP
  return f.comp.scenes.map((_, i) => ({ x: f.x + i * (w + CARD_GAP), y, w, h }))
}
/** A video and its scenes' row (and the picked scene's parts), as one box. */
export function unfoldedBox(f: BoardFrame, scene?: string | null) {
  const s = sceneSlots(f)
  const last = s[s.length - 1]
  let box = { x: f.x, y: f.y - 28, w: Math.max(f.w, last ? last.x + last.w - f.x : f.w), h: (last ? last.y + last.h : f.y + heightOf(f)) - f.y + 28 }
  const i = scene ? f.comp.scenes.findIndex((x) => x.id === scene) : -1
  if (i >= 0) {
    const nodes = [...graphLayout(s[i], assetsOf(f.comp, scene!), s[i].w / s[i].h).values()]
    for (const r of nodes) {
      const x0 = Math.min(box.x, r.x)
      const y1 = Math.max(box.y + box.h, r.y + r.h)
      const x1 = Math.max(box.x + box.w, r.x + r.w)
      box = { x: x0, y: box.y, w: x1 - x0, h: y1 - box.y }
    }
  }
  return box
}
/** Just the picked scene and its parts. */
export function sceneBox(f: BoardFrame, scene: string) {
  const i = f.comp.scenes.findIndex((x) => x.id === scene)
  if (i < 0) return null
  const card = sceneSlots(f)[i]
  let box = { x: card.x, y: card.y - 24, w: card.w, h: card.h + 24 }
  for (const r of graphLayout(card, assetsOf(f.comp, scene), card.w / card.h).values()) {
    const x0 = Math.min(box.x, r.x)
    const x1 = Math.max(box.x + box.w, r.x + r.w)
    box = { x: x0, y: box.y, w: x1 - x0, h: Math.max(box.y + box.h, r.y + r.h) - box.y }
  }
  return box
}

/** a scene's ground, while its still is on its way: its own colour, or a generated film's ground */
function groundOf(c: Comp, i: number, accent?: string): string {
  const s = c.scenes[i]
  const o = s && flowAt(c, s)
  const g = o?.f.scenes[o.j]?.ground as { tone?: string } | undefined
  if (g?.tone) return g.tone === "dark" ? "#0e0e10" : g.tone === "light" ? "#ececee" : g.tone === "white" ? "#ffffff" : g.tone === "image" ? "#1b1b1e" : `radial-gradient(120% 120% at 30% 20%, ${o!.f.accent ?? accent ?? "#3d6bff"}, #0e0e10)`
  return fillCss(s?.look?.fill ?? direct(c)[i]?.fill ?? c.fill)
}

/** a video's scene stills, rendered once per version of it (a newer version cancels the older one's render); a video's
    last stills stay up while its new version's are on their way */
const STILLS = new WeakMap<Comp, { urls: (string | undefined)[]; p: Promise<void>; subs: Set<() => void> }>()
const LAST = new Map<string, (string | undefined)[]>()
function useStills(frame: string, c: Comp, make: Stills | undefined, on: boolean) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!on || !make) return
    let hit = STILLS.get(c)
    if (!hit) {
      const at = starts(c)
      const times = c.scenes.map((s, i) => Math.min(total(c) - 0.04, at[i] + Math.min(s.duration - 0.05, Math.max(0.6, s.duration * 0.62))))
      const entry = { urls: [] as (string | undefined)[], p: Promise.resolve(), subs: new Set<() => void>() }
      const tell = (u: (string | undefined)[]) => {
        entry.urls = u
        if (u.length === c.scenes.length && u.every(Boolean)) LAST.set(frame, u)
        entry.subs.forEach((f) => f())
      }
      // a moment, so passing over videos doesn't ask for a render of each
      entry.p = new Promise<void>((ok) => setTimeout(ok, 450)).then(() =>
        make(c, times, tell, 420).then(tell, () => {
          // the renderer isn't running, or a newer version took its place: asked again next time
          STILLS.delete(c)
        }),
      )
      STILLS.set(c, (hit = entry))
    }
    const f = () => tick((n) => n + 1)
    hit.subs.add(f)
    f()
    return () => void hit!.subs.delete(f)
  }, [c, make, on, frame])
  const now = STILLS.get(c)?.urls ?? []
  const last = LAST.get(frame) ?? []
  return c.scenes.map((_, i) => now[i] ?? last[i])
}

/* ---------------- the board ---------------- */

type Props = {
  store: BoardStore
  sel: Set<string>
  setSel: (s: Set<string>) => void
  tool: Tool
  /** the video open in the editor */
  active?: string
  /** the picked video: it plays */
  unfold: string | null
  /** the video whose scenes are out of their stack (the picked one, until it's clicked again) */
  fanned: string | null
  /** the picked scene of it: its parts come out as nodes */
  scene: string | null
  /** every video in view plays (a few at a time) */
  playAll: boolean
  /** videos held still (the dock's play) */
  held: Set<string>
  /** what floats over the board's edges (the panels), kept out of what fits */
  insets: { l: number; r: number; b: number }
  product: string
  accent?: string
  still: string
  linkFor: (c: Comp) => Promise<string>
  stills?: Stills
  /** the videos playing live, by id: the timeline reads their time */
  players: MutableRefObject<Map<string, HTMLIFrameElement>>
  /** a link being dragged from a layer, or an effect from the menu: videos and scenes take it */
  linking: boolean
  /** a picked video clicked again: its scenes go back into their stack, or out again */
  onToggleFan: (id: string) => void
  /** a scene's part changed on its node */
  onAsset: (frame: string, scene: string, key: string, ch: AssetChange) => void
  /** a picture to replace (the media panel opens to pick one) */
  onReplace: (frame: string, scene: string, a: Asset) => void
  onUnlink: (l: Link) => void
  /** a face being tried in the font picker, on one title's part */
  fontPreview: { id: string; family: string } | null
  /** the font picker, opened for a title's part, under what opened it */
  onFont: (id: string, anchor: DOMRect, value: string) => void
  /** something dropped from the dock or from the Finder, at a place on the board, maybe onto a video or a scene */
  onDrop: (e: DragEvent, at: XY, over: { frame?: string; scene?: string }) => void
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
  const [inView, setInView] = useState<string[]>([])
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [files, setFiles] = useState(false)
  const [panning, setPanning] = useState(false)
  const onZoom = useRef(p.onZoom)
  onZoom.current = p.onZoom
  const insetRef = useRef(p.insets)
  insetRef.current = p.insets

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
  // which videos are in view, biggest on screen first (they're the ones that play), once the camera settles
  const framesRef = useRef(board.frames)
  framesRef.current = board.frames
  const look = useCallback(() => {
    const r = host.current?.getBoundingClientRect()
    if (!r) return
    const c = cam.current
    const seen = framesRef.current
      .map((f) => {
        const x0 = Math.max(insetRef.current.l, f.x * c.z + c.x)
        const y0 = Math.max(0, f.y * c.z + c.y)
        const x1 = Math.min(r.width - insetRef.current.r, (f.x + f.w) * c.z + c.x)
        const y1 = Math.min(r.height - insetRef.current.b * 0.5, (f.y + heightOf(f)) * c.z + c.y)
        return { id: f.id, a: x1 > x0 && y1 > y0 && f.w * c.z > 90 ? (x1 - x0) * (y1 - y0) : 0 }
      })
      .filter((x) => x.a > 0)
      .sort((a, b) => b.a - a.a)
      .map((x) => x.id)
    setInView((v) => (v.join() === seen.join() ? v : seen))
  }, [])
  const lookT = useRef(0)
  // where the camera is, kept with the board a moment after it stops (never as a step back)
  const keepCam = useRef(0)
  const moved = useCallback(() => {
    paint()
    onZoom.current(cam.current.z)
    clearTimeout(keepCam.current)
    keepCam.current = window.setTimeout(() => store.set((b) => ({ ...b, view: { ...cam.current } }), { quiet: true }), 400)
    clearTimeout(lookT.current)
    lookT.current = window.setTimeout(look, 260)
  }, [paint, store, look])
  useLayoutEffect(paint, [paint])
  useEffect(() => {
    look()
  }, [board.frames, look])
  useEffect(
    () => () => {
      clearTimeout(keepCam.current)
      clearTimeout(lookT.current)
    },
    [],
  )
  useEffect(() => {
    const ro = new ResizeObserver(() => look())
    if (host.current) ro.observe(host.current)
    return () => ro.disconnect()
  }, [look])

  const toWorld = useCallback((cx: number, cy: number): XY => {
    const r = host.current!.getBoundingClientRect()
    const c = cam.current
    return { x: (cx - r.left - c.x) / c.z, y: (cy - r.top - c.y) / c.z }
  }, [])
  const zoomAround = useCallback(
    (k: number, cx?: number, cy?: number) => {
      const r = host.current!.getBoundingClientRect()
      const ins = insetRef.current
      const px = cx ?? r.left + ins.l + (r.width - ins.l - ins.r) / 2
      const py = cy ?? r.top + (r.height - ins.b) / 2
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
        const k = Math.min(1, (now - t0) / 320)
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
  /** a box on the board, as the camera should see it: a picked video comes with its scenes (and the picked scene's
      parts); a scene alone, with its parts */
  const boxFor = useCallback(
    (ids?: Set<string>) => {
      const now = store.now()
      if (ids?.size === 1) {
        const id = [...ids][0]
        const sc = parseScene(id)
        const fs = sc && now.frames.find((x) => x.id === sc.frame)
        if (fs && sc) return sceneBox(fs, sc.scene)
        const f = now.frames.find((x) => x.id === id)
        if (f && f.id === p.fanned) return unfoldedBox(f, p.scene)
      }
      return bounds(now, ids)
    },
    [store, p.fanned, p.scene],
  )
  const fitTries = useRef(0)
  const fit = useCallback(
    (ids?: Set<string>) => {
      const b = boxFor(ids)
      const r = host.current?.getBoundingClientRect()
      if (!b || !r) return
      // the board isn't laid out yet (a window still opening, a panel still sizing): try again next frame
      if (r.width < 240 || r.height < 200) {
        if (fitTries.current++ < 60) requestAnimationFrame(() => fit(ids))
        return
      }
      fitTries.current = 0
      const pad = 56
      const ins = insetRef.current
      const W = r.width - ins.l - ins.r
      const H = r.height - ins.b
      const z = clampZ(Math.min((W - pad * 2) / b.w, (H - pad * 2) / b.h, ids?.size ? 1.25 : 1))
      flyTo({ x: ins.l + W / 2 - (b.x + b.w / 2) * z, y: H / 2 - (b.y + b.h / 2) * z, z })
    },
    [flyTo, boxFor],
  )
  const reveal = useCallback(
    (ids: Set<string>) => {
      const b = boxFor(ids)
      const r = host.current?.getBoundingClientRect()
      if (!b || !r) return
      const c = cam.current
      const pad = 32
      const ins = insetRef.current
      const L = ins.l
      const R = r.width - ins.r
      const H = r.height - ins.b
      const sx = b.x * c.z + c.x
      const sy = b.y * c.z + c.y
      const sw = b.w * c.z
      const sh = b.h * c.z
      if (sx >= L + pad && sy >= pad && sx + sw <= R - pad && sy + sh <= H - pad) return
      if (sw <= R - L - pad * 2 && sh <= H - pad * 2) flyTo({ x: Math.min(L + pad - b.x * c.z, Math.max(R - pad - (b.x + b.w) * c.z, c.x)), y: Math.min(pad - b.y * c.z, Math.max(H - pad - (b.y + b.h) * c.z, c.y)), z: c.z })
      else fit(ids)
    },
    [boxFor, fit, flyTo],
  )
  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (k) => zoomAround(k),
      zoomTo: (z) => zoomAround(z / cam.current.z),
      fit,
      reveal,
      center: () => {
        const r = host.current!.getBoundingClientRect()
        const ins = insetRef.current
        return toWorld(r.left + ins.l + (r.width - ins.l - ins.r) / 2, r.top + (r.height - ins.b) / 2)
      },
      zoom: () => cam.current.z,
    }),
    [fit, reveal, toWorld, zoomAround],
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

  // a video's scenes, out of their stack, come into view with it (once they've started to move); a picked scene's
  // parts with it, close enough to read and edit
  useEffect(() => {
    if (!p.fanned) return
    const t = setTimeout(() => reveal(new Set([p.fanned!])), 140)
    return () => clearTimeout(t)
  }, [p.fanned]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!p.scene || !p.fanned) return
    const f = store.now().frames.find((x) => x.id === p.fanned)
    if (!f || !f.comp.scenes.some((s) => s.id === p.scene)) return
    const id = sceneSel(f.id, p.scene)
    const t = setTimeout(() => {
      const r = host.current?.getBoundingClientRect()
      const b = sceneBox(f, p.scene!)
      if (!r || !b) return
      // close enough to edit in place: zoom in to it when it's small on screen, else just bring it into view
      if (cam.current.z < 0.95 || b.w * cam.current.z > r.width - insetRef.current.l - insetRef.current.r - 64) fit(new Set([id]))
      else reveal(new Set([id]))
    }, 180)
    return () => clearTimeout(t)
  }, [p.scene, p.fanned]) // eslint-disable-line react-hooks/exhaustive-deps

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

  /* ---------- what plays: the picked video, the one pointed at (after a moment), and the biggest few in view ---------- */
  useEffect(() => {
    if (!hover) return setHot(null)
    const t = setTimeout(() => setHot(hover), 380)
    return () => clearTimeout(t)
  }, [hover])
  const live = useMemo(() => {
    const s = new Set<string>()
    if (reduced()) return s
    if (p.unfold) s.add(p.unfold)
    if (hot && !panning) s.add(hot)
    if (p.playAll) for (const id of inView) if (s.size < LIVE_CAP + (p.unfold ? 1 : 0)) s.add(id)
    return s
  }, [p.unfold, hot, panning, p.playAll, inView])

  /* ---------- pressing, dragging ---------- */
  const press = useRef<null | { kind: "move"; x: number; y: number; ids: Set<string>; base: Board; started: boolean; again?: string } | { kind: "pan"; x: number; y: number } | { kind: "marquee"; x: number; y: number; add: Set<string> }>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return
    const el = e.target as Element
    if (el.closest("button, input, textarea, label, a, [data-noboard], [data-asset]")) return
    cancelAnimationFrame(glide.current)
    const handy = e.button === 1 || tool === "hand" || space.current
    host.current!.setPointerCapture(e.pointerId)
    if (handy) {
      press.current = { kind: "pan", x: e.clientX, y: e.clientY }
      setPanning(true)
      return
    }
    // a scene of the picked video: picked on its own (its video stays the one the panel shows)
    const sc = el.closest<HTMLElement>("[data-scene]")
    if (sc) {
      setSel(new Set([sceneSel(sc.dataset.sceneOf!, sc.dataset.scene!)]))
      press.current = null
      return
    }
    const item = el.closest<HTMLElement>("[data-item]")
    if (item) {
      const id = item.dataset.item!
      let ids = sel
      if (e.shiftKey || e.metaKey) {
        ids = new Set([...sel].filter((x) => board.frames.some((f) => f.id === x)))
        if (ids.has(id)) ids.delete(id)
        else ids.add(id)
        setSel(ids)
      } else if (!sel.has(id)) {
        ids = new Set([id])
        setSel(ids)
      }
      // the picked video clicked again (not dragged): its scenes go back into their stack, or come out again
      const again = !e.shiftKey && !e.metaKey && p.unfold === id && sel.has(id) ? id : undefined
      const movable = new Set([...ids].filter((x) => board.frames.some((f) => f.id === x)))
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
      press.current = { kind: "move", x: e.clientX, y: e.clientY, ids: movable, base, started: false, again }
      return
    }
    // the empty board: a box that picks what it touches
    const r = host.current!.getBoundingClientRect()
    press.current = { kind: "marquee", x: e.clientX - r.left, y: e.clientY - r.top, add: e.shiftKey ? new Set([...sel].filter((x) => board.frames.some((f) => f.id === x))) : new Set() }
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
    setSel(ids)
  }
  const onPointerUp = () => {
    const pr = press.current
    press.current = null
    setMarquee(null)
    if (pr?.kind === "pan") setPanning(false)
    if (pr?.kind === "move" && !pr.started && pr.again) p.onToggleFan(pr.again)
  }

  /* ---------- dropping from the dock, or from the Finder ---------- */
  const ours = (e: DragEvent) => [...e.dataTransfer.types].some((t) => t.startsWith("application/x-engine-") || t === "Files")
  const onDragOver = (e: DragEvent) => {
    if (!ours(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "copy"
    if ([...e.dataTransfer.types].includes("Files")) setFiles(true)
  }
  const onDrop = (e: DragEvent) => {
    setFiles(false)
    if (!ours(e)) return
    e.preventDefault()
    const el = document.elementFromPoint(e.clientX, e.clientY) as Element | null
    const sc = el?.closest<HTMLElement>("[data-scene]")
    const frame = el?.closest<HTMLElement>("[data-frame]")
    p.onDrop(e, toWorld(e.clientX, e.clientY), { frame: sc?.dataset.sceneOf ?? frame?.dataset.frame, scene: sc?.dataset.scene })
  }

  /* ---------- the picked video's scenes: dealt out under it, folded back into it when it's unpicked ---------- */
  const [folds, setFolds] = useState<{ id: string; out: boolean }[]>([])
  useEffect(() => {
    setFolds((prev) => {
      const next = prev.map((x) => ({ ...x, out: x.id !== p.fanned }))
      if (p.fanned && !prev.some((x) => x.id === p.fanned && !x.out)) return [...next.filter((x) => x.id !== p.fanned), { id: p.fanned, out: false }]
      return next
    })
  }, [p.fanned])
  useEffect(() => {
    if (!folds.some((x) => x.out)) return
    const t = setTimeout(() => setFolds((prev) => prev.filter((x) => !x.out)), 620)
    return () => clearTimeout(t)
  }, [folds])

  // leaving a video for its scenes (across the gap between them) keeps it pointed at for a moment
  const leave = useRef(0)
  const onHover = useCallback((id: string | null) => {
    clearTimeout(leave.current)
    if (id) setHover(id)
    else leave.current = window.setTimeout(() => setHover(null), 220)
  }, [])
  useEffect(() => () => clearTimeout(leave.current), [])

  const frames = useMemo(() => new Map(board.frames.map((f) => [f.id, f])), [board.frames])
  return (
    <div
      ref={host}
      className={`bd-host ${tool === "hand" || spaceOn ? "bd-hand" : ""} ${panning ? "bd-panning" : ""}`}
      data-linking={p.linking || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDragOver={onDragOver}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return
        setFiles(false)
      }}
      onDrop={onDrop}
      // a double-click brings what's under it close: a scene with its parts, a video with its scenes (the board holds
      // the pointer while it's pressed, so the double-click lands here: what's under it says which)
      onDoubleClick={(e) => {
        const under = document.elementFromPoint(e.clientX, e.clientY) as Element | null
        if (under?.closest("[data-asset], [data-noboard], button, input, textarea")) return
        const sc = under?.closest<HTMLElement>("[data-scene]")
        if (sc?.dataset.sceneOf && sc.dataset.scene) return fit(new Set([sceneSel(sc.dataset.sceneOf, sc.dataset.scene)]))
        const f = under?.closest<HTMLElement>(".bd-frame")
        if (f?.dataset.frame) fit(new Set([f.dataset.frame]))
      }}
      role="application"
      aria-label="Canvas: your videos"
    >
      <div ref={world} className="bd-world">
        {folds.map((x) => {
          const f = frames.get(x.id)
          return f ? <SceneRow key={x.id} f={f} out={x.out} scene={x.out ? null : p.scene} accent={p.accent} linkFor={p.linkFor} stills={p.stills} /> : null
        })}
        {board.frames.map((f) => (
          <FrameCard key={f.id} f={f} selected={sel.has(f.id)} picked={p.unfold === f.id} fanned={folds.some((x) => x.id === f.id && !x.out)} active={p.active === f.id} live={live.has(f.id)} held={p.held.has(f.id)} product={p.product} accent={p.accent} still={p.still} linkFor={p.linkFor} players={p.players} onHover={onHover} />
        ))}
        {(() => {
          const f = p.fanned ? frames.get(p.fanned) : undefined
          const i = f && p.scene ? f.comp.scenes.findIndex((s) => s.id === p.scene) : -1
          if (!f || i < 0) return null
          return <PickedScene key={`${f.id}-${p.scene}`} board={board} f={f} scene={p.scene!} index={i} sel={sel} accent={p.accent} stills={p.stills} preview={p.fontPreview} onPick={(id) => setSel(new Set([id]))} onChange={(key, ch) => p.onAsset(f.id, p.scene!, key, ch)} onReplace={(a) => p.onReplace(f.id, p.scene!, a)} onUnlink={p.onUnlink} onFont={p.onFont} />
        })()}
      </div>
      {marquee && <div className="bd-marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
      {files && (
        <div className="bd-files" aria-hidden>
          <span>Drop to add</span>
        </div>
      )}
    </div>
  )
})

/* ---------------- the picked scene's parts ---------------- */

/** the picked scene's parts, with what they're shown on: the scene's ground and its still */
function PickedScene({ board, f, scene, index, sel, accent, stills, preview, onPick, onChange, onReplace, onUnlink, onFont }: { board: Board; f: BoardFrame; scene: string; index: number; sel: Set<string>; accent?: string; stills?: Stills; preview: { id: string; family: string } | null; onPick: (id: string) => void; onChange: (key: string, ch: AssetChange) => void; onReplace: (a: Asset) => void; onUnlink: (l: Link) => void; onFont: (id: string, anchor: DOMRect, value: string) => void }) {
  const urls = useStills(f.id, f.comp, stills, true)
  const s = f.comp.scenes[index]
  const o = s && flowAt(f.comp, s)
  const tone = (o?.f.scenes[o.j]?.ground as { tone?: string } | undefined)?.tone
  const dark = tone ? tone !== "light" && tone !== "white" : isDark(s?.look?.fill ?? direct(f.comp)[index]?.fill ?? f.comp.fill ?? "")
  return <SceneGraph board={board} f={f} scene={scene} index={index} card={sceneSlots(f)[index]} ground={groundOf(f.comp, index, accent)} dark={dark} still={urls[index]} sel={sel} preview={preview} onPick={onPick} onChange={onChange} onReplace={onReplace} onUnlink={onUnlink} onFont={onFont} />
}

/* ---------------- a live picture ---------------- */

/** A video playing (the web player): a new version loads behind the one on screen and takes its place once it's ready,
    so an edit never flashes back to the poster. `held`: told to hold still. */
function LivePlayer({ link, title, held, onFrame, delay = 650 }: { link: string | null; title: string; held?: boolean; onFrame?: (el: HTMLIFrameElement | null) => void; delay?: number }) {
  const [list, setList] = useState<string[]>([])
  const [ready, setReady] = useState<string | null>(null)
  const els = useRef(new Map<string, HTMLIFrameElement>())
  useEffect(() => {
    if (!link) {
      setList([])
      setReady(null)
      return
    }
    setList((l) => (l.includes(link) ? l : [...l.filter((x) => x === ready), link]))
  }, [link]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = ready && list.includes(ready) ? ready : null
  const onFrameRef = useRef(onFrame)
  onFrameRef.current = onFrame
  useEffect(() => {
    onFrameRef.current?.(current ? (els.current.get(current) ?? null) : null)
  }, [current])
  useEffect(() => () => onFrameRef.current?.(null), [])
  useEffect(() => {
    if (current) els.current.get(current)?.contentWindow?.postMessage({ engineFilm: "play", on: !held }, location.origin)
  }, [held, current])
  return (
    <>
      {list.map((l) => (
        <iframe
          key={l}
          ref={(el) => {
            if (el) els.current.set(l, el)
            else els.current.delete(l)
          }}
          src={l}
          title={title}
          tabIndex={-1}
          aria-hidden
          onLoad={() =>
            setTimeout(() => {
              setReady(l)
              setList((x) => (x.includes(l) ? x.slice(x.indexOf(l)) : x))
            }, delay)
          }
          data-ready={l === ready || undefined}
        />
      ))}
    </>
  )
}

/* ---------------- a video ---------------- */

const FrameCard = memo(function FrameCard({ f, selected, picked, fanned, active, live, held, product, accent, still, linkFor, players, onHover }: { f: BoardFrame; selected: boolean; picked: boolean; fanned: boolean; active: boolean; live: boolean; held: boolean; product: string; accent?: string; still: string; linkFor: (c: Comp) => Promise<string>; players: MutableRefObject<Map<string, HTMLIFrameElement>>; onHover: (id: string | null) => void }) {
  const ar = aspectOf(f.comp)
  const [link, setLink] = useState<string | null>(null)
  useEffect(() => {
    if (!live) return setLink(null)
    let on = true
    linkFor(f.comp).then(
      (l) => on && setLink(l),
      () => on && setLink(null),
    )
    return () => {
      on = false
    }
  }, [live, f.comp, linkFor])
  // the picture playing now, for the timeline to read its time
  const onFrame = useCallback(
    (el: HTMLIFrameElement | null) => {
      if (el) players.current.set(f.id, el)
      else players.current.delete(f.id)
    },
    [f.id, players],
  )
  return (
    <div className="bd-frame" data-item={f.id} data-frame={f.id} aria-selected={selected} data-picked={picked || undefined} data-fanned={fanned || undefined} aria-label={`${f.name}, a video${f.comp.scenes.length > 1 ? `, ${f.comp.scenes.length} scenes` : ""}`} style={{ left: f.x, top: f.y, width: f.w, height: f.w / ar }} onPointerEnter={() => onHover(f.id)} onPointerLeave={() => onHover(null)}>
      {/* its scenes, stacked behind it like a deck (they come out of it when it's picked) */}
      {f.comp.scenes.length > 1 && (
        <div className="bd-deck" aria-hidden>
          {f.comp.scenes.length > 2 && <i />}
          <i />
        </div>
      )}
      <div className="bd-label">
        <span className="bd-label-n">{f.name}</span>
        <span className="bd-label-m">
          {clock(total(f.comp))} · {shapeName(f.comp.size)}
        </span>
      </div>
      <div className="bd-shot">
        <CompPoster bare comp={f.comp} product={product} accent={accent} still={still} />
        <LivePlayer link={live ? link : null} title={`${f.name}, playing`} held={held} onFrame={onFrame} />
      </div>
    </div>
  )
})

/* ---------------- a picked video's scenes, scene by scene ---------------- */

function SceneRow({ f, out, scene, accent, linkFor, stills }: { f: BoardFrame; out: boolean; scene: string | null; accent?: string; linkFor: (c: Comp) => Promise<string>; stills?: Stills }) {
  const slots = sceneSlots(f)
  const h0 = heightOf(f)
  const urls = useStills(f.id, f.comp, stills, !out)
  const subs = sceneComps(f.comp)
  // dealt out: each card starts on the video (scaled to it) and flies to its place, one after another
  const [phase, setPhase] = useState<"from" | "in" | "out">("from")
  useLayoutEffect(() => {
    if (out) return setPhase("out")
    setPhase("from")
    let b = 0
    const a = requestAnimationFrame(() => (b = requestAnimationFrame(() => setPhase("in"))))
    return () => {
      cancelAnimationFrame(a)
      cancelAnimationFrame(b)
    }
  }, [out])
  const [hover, setHover] = useState<string | null>(null)
  const [hot, setHot] = useState<string | null>(null)
  useEffect(() => {
    if (!hover) return setHot(null)
    const t = setTimeout(() => setHot(hover), 300)
    return () => clearTimeout(t)
  }, [hover])
  const lens = f.comp.scenes.map((s) => s.duration)
  return (
    <div className="bd-scenes" aria-label={`${f.name}, scene by scene`} data-out={out || undefined}>
      <div className="bd-scenes-rail" style={{ left: f.x, top: f.y + h0 + 14, width: Math.max(0, slots[slots.length - 1].x + slots[slots.length - 1].w - f.x), "--n": slots.length } as CSSProperties} data-phase={phase} />
      {f.comp.scenes.map((s, i) => {
        const r = slots[i]
        const k = f.w / r.w
        // from the deck behind the video: a little below and right of it, each turned a touch
        const d = Math.min(14, 6 + i * 2)
        const from = `translate(${(f.x + d - r.x).toFixed(1)}px, ${(f.y + d - r.y).toFixed(1)}px) scale(${k.toFixed(4)}) rotate(${i % 2 ? 1.6 : -1.4}deg)`
        return (
          <SceneCard
            key={s.id}
            frame={f.id}
            id={s.id}
            i={i}
            n={slots.length}
            name={sceneLabel(s.name) || `Scene ${i + 1}`}
            len={lens[i]}
            r={r}
            from={from}
            phase={phase}
            picked={scene === s.id}
            ground={groundOf(f.comp, i, accent)}
            still={urls[i]}
            live={!out && phase === "in" && !reduced() && (hot === s.id || scene === s.id)}
            sub={subs[i]}
            linkFor={linkFor}
            onHover={setHover}
          />
        )
      })}
    </div>
  )
}

const SceneCard = memo(function SceneCard({ frame, id, i, n, name, len, r, from, phase, picked, ground, still, live, sub, linkFor, onHover }: { frame: string; id: string; i: number; n: number; name: string; len: number; r: { x: number; y: number; w: number; h: number }; from: string; phase: "from" | "in" | "out"; picked: boolean; ground: string; still?: string; live: boolean; sub: Comp; linkFor: (c: Comp) => Promise<string>; onHover: (id: string | null) => void }) {
  const [link, setLink] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    if (!live) return setLink(null)
    let on = true
    linkFor(sub).then(
      (l) => on && setLink(l),
      () => on && setLink(null),
    )
    return () => {
      on = false
    }
  }, [live, sub, linkFor])
  return (
    <div
      className="bd-scene"
      data-scene={id}
      data-scene-of={frame}
      data-phase={phase}
      aria-selected={picked}
      aria-label={`Scene ${i + 1}: ${name}`}
      style={{ left: r.x, top: r.y, width: r.w, height: r.h, "--from": from, "--i": i, "--n": n } as CSSProperties}
      onPointerEnter={() => onHover(id)}
      onPointerLeave={() => onHover(null)}
    >
      <div className="bd-scene-label">
        <span className="bd-scene-i">{i + 1}</span>
        <span className="bd-scene-n">{name}</span>
        <span className="bd-scene-m">{len.toFixed(1)} s</span>
      </div>
      <div className="bd-scene-shot" style={{ background: ground }}>
        {/* the still shown last stays under the new one until it has loaded */}
        {shown && shown !== still && <img key={shown} src={shown} alt="" draggable={false} data-shown />}
        {still && <img key={still} src={still} alt="" draggable={false} decoding="async" data-shown={shown === still || undefined} onLoad={() => setShown(still)} />}
        <LivePlayer link={live ? link : null} title={`Scene ${i + 1}, playing`} delay={500} />
      </div>
    </div>
  )
})
