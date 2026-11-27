// The canvas, whole: what to add on the left, the board in the middle, the settings of what's picked on the right,
// and its tools in the app's bar (the select and the hand, and how close you are). Every video on it is a frame;
// picking one makes it the video the editor opens and Export makes.
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react"
import { createPortal } from "react-dom"
import { Check, CaretDown, Cursor, Hand, Minus, Plus } from "../icons"
import { Popover, Tip, closePopover } from "../ui"
import { uploadToLibrary, type MediaItem } from "../studio/Drawers"
import { TEMPLATES, total, type Comp, type Template } from "../studio/comp"
import { onCommand } from "../desktop"
import { BoardView, type BoardHandle, type Tool, type XY } from "./BoardView"
import { CanvasInspector } from "./Inspector"
import { CanvasLibrary } from "./Library"
import { DRAG_EFFECT, DRAG_MEDIA, DRAG_TEMPLATE } from "./dnd"
import { accepts, catOf, effectOf, type Category, type Effect } from "./effects"
import { aspectOf, combine, frameOf, heightOf, mediaComp, NODE_W, placeFor, sizeForAspect, sockets, STRIP_W, widthFor, type Board } from "./model"
import { addFrames, addNode, arrange, duplicate, link, remove } from "./ops"
import type { BoardStore } from "./store"

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "

export type CanvasProps = {
  store: BoardStore
  product: string
  accent?: string
  still: string
  linkFor: (c: Comp) => Promise<string>
  /** a template's video for this product, made the way the editor makes it */
  makeTemplate: (t: Template) => Promise<{ comp: Comp; name: string }>
  /** a blank video: one title to change */
  blank: () => Comp
  /** the film editor, on this video */
  onOpen: (id: string) => void
  /** this video is the one that's picked (the editor's and Export's) */
  onPick: (id: string) => void
  onArtist: () => void
  say: (s: string) => void
  /** where the canvas's tools go in the app's bar */
  bar: HTMLElement | null
  /** a frame to show and pick as the canvas opens (a video just made, or one opened from Home) */
  focus?: { id: string; n: number }
}

export function CanvasWorkspace(p: CanvasProps) {
  const { store, say } = p
  const view = useRef<BoardHandle>(null)
  const [sel, setSelState] = useState<Set<string>>(() => new Set(store.active && store.board.frames.some((f) => f.id === store.active) ? [store.active] : []))
  const [tool, setTool] = useState<Tool>("select")
  const [dragFx, setDragFx] = useState<Category | null>(null)
  const [zoom, setZoom] = useState(store.board.view.z)
  const setSel = useCallback((s: Set<string>) => setSelState(s), [])
  const board = store.board
  const picked = sel.size === 1 && board.frames.some((f) => sel.has(f.id)) ? [...sel][0] : null

  // one video picked: it's the one the editor opens and Export makes
  const onPick = useRef(p.onPick)
  onPick.current = p.onPick
  useEffect(() => {
    if (picked) onPick.current(picked)
  }, [picked])
  // what's picked and gone (undone, deleted) is unpicked
  useEffect(() => {
    const there = new Set([...board.frames.map((f) => f.id), ...board.nodes.map((n) => n.id), ...board.links.map((l) => l.id)])
    if ([...sel].some((id) => !there.has(id))) setSelState(new Set([...sel].filter((id) => there.has(id))))
  }, [board, sel])
  // a video to show as the canvas opens
  useEffect(() => {
    if (!p.focus) return
    const id = p.focus.id
    if (!store.now().frames.some((f) => f.id === id)) return
    setSelState(new Set([id]))
    requestAnimationFrame(() => view.current?.fit(new Set([id])))
  }, [p.focus]) // eslint-disable-line react-hooks/exhaustive-deps

  const where = (): XY => view.current?.center() ?? { x: 0, y: 0 }
  /** a video on the board: centred where it's dropped, or (clicked) after the others, in view */
  const putVideo = (comp: Comp, name: string, from: string, at?: XY) => {
    const w = widthFor(comp)
    const spot = at ? { x: Math.round(at.x - w / 2), y: Math.round(at.y - w / aspectOf(comp) / 2) } : placeFor(store.now(), w)
    const f = { ...frameOf(comp, name, spot, from), w }
    store.set((b) => addFrames(b, f))
    setSelState(new Set([f.id]))
    if (!at) requestAnimationFrame(() => view.current?.fit(new Set([f.id])))
    return f.id
  }
  const addTemplate = async (t: Template, at?: XY) => {
    say(`Making “${t.name}” for ${p.product}…`)
    try {
      const { comp, name } = await p.makeTemplate(t)
      putVideo(comp, name, t.id, at)
      say(`“${t.name}” is on the canvas`)
    } catch (e) {
      say(`“${t.name}” couldn't be made: ${(e as Error).message}`)
    }
  }
  const addMedia = (m: MediaItem, at?: XY) => putVideo(mediaComp(m.url, m.name, m.aspect, sizeForAspect(m.aspect)), m.name, "media", at)

  /** an effect onto the board: wired into a title or a video when it's dropped on one (on a video, every title it
      fits), else a node on its own */
  const addEffect = (fx: Effect, at?: XY, over?: { frame?: string; socket?: string }) => {
    const cat = catOf(fx.cat)
    const b0 = store.now()
    const f = over?.frame ? b0.frames.find((x) => x.id === over.frame) : picked && !at ? b0.frames.find((x) => x.id === picked) : undefined
    const targets = f ? sockets(f).filter((s) => accepts(fx.cat, s.target.kind) && (!over?.socket || s.key === over.socket)) : []
    // beside the video's strip, level with the first title it goes on
    const first = f && targets[0] ? sockets(f).indexOf(targets[0]) : 0
    const spot = at && !f ? { x: at.x - NODE_W / 2, y: at.y - 30 } : f ? { x: f.x + f.w + 16 + STRIP_W + 72 + 12 * (board.nodes.filter((n) => n.x > f.x + f.w).length % 4), y: f.y + 8 + first * 30 - 16 + 22 * (board.nodes.filter((n) => n.x > f.x + f.w).length % 4) } : (() => {
      const c = where()
      return { x: c.x - NODE_W / 2, y: c.y - 60 }
    })()
    let id = ""
    store.set((b) => {
      const r = addNode(b, fx.id, spot)
      id = r.id
      let next = r.board
      for (const s of targets) next = link(next, id, s.target)
      return next
    })
    setSelState(new Set([id]))
    // the new node in view, with the video it went onto
    requestAnimationFrame(() => view.current?.reveal(new Set(f ? [id, f.id] : [id])))
    if (f && targets.length) say(`${fx.name} is on ${targets.length === 1 ? `“${targets[0].label}”` : `${targets.length} titles`} in ${f.name}`)
    else if (f) say(`${fx.name} doesn't fit ${f.name}: ${cat.name} goes into ${cat.accepts === "words" ? "a generated film's words" : cat.accepts === "video" ? "a whole video" : "a title"}. It's beside it, ready to wire.`)
  }

  const onDrop = (e: DragEvent, at: XY, over: { frame?: string; socket?: string }) => {
    setDragFx(null)
    const dt = e.dataTransfer
    const tid = dt.getData(DRAG_TEMPLATE)
    if (tid) {
      const t = TEMPLATES.find((x) => x.id === tid)
      if (t) void addTemplate(t, at)
      return
    }
    const fid = dt.getData(DRAG_EFFECT)
    if (fid) {
      const fx = effectOf(fid)
      if (fx) addEffect(fx, at, over)
      return
    }
    const m = dt.getData(DRAG_MEDIA)
    if (m) {
      try {
        addMedia(JSON.parse(m) as MediaItem, at)
      } catch {
        // not one of ours
      }
      return
    }
    const list = [...dt.files].filter((f) => /^(image|video)\//.test(f.type))
    if (!list.length) return say("Only pictures and videos go on the canvas")
    void (async () => {
      let dx = 0
      for (const file of list) {
        try {
          const item = await uploadToLibrary(file)
          addMedia(item, { x: at.x + dx, y: at.y })
          dx += 560
        } catch (err) {
          say((err as Error).message)
        }
      }
    })()
  }

  /* ---------- what you do to what's picked ---------- */
  const dup = () => {
    const ids = new Set([...sel].filter((id) => board.frames.some((f) => f.id === id) || board.nodes.some((n) => n.id === id)))
    if (!ids.size) return
    // copies of videos go beside them, past their strips; copies of nodes a little apart
    const onlyFrames = [...ids].every((id) => board.frames.some((f) => f.id === id))
    const right = onlyFrames ? Math.max(...board.frames.filter((f) => ids.has(f.id)).map((f) => f.x + f.w)) - Math.min(...board.frames.filter((f) => ids.has(f.id)).map((f) => f.x)) + 16 + STRIP_W + 96 : 48
    const r = duplicate(store.now(), ids, right, onlyFrames ? 0 : 48)
    store.set(() => r.board)
    setSelState(new Set(r.ids))
    say(onlyFrames ? (r.ids.length === 1 ? "Another video, with the same effects wired in: change it without touching the first" : `${r.ids.length} copies`) : "Copied")
  }
  const del = () => {
    if (!sel.size) return
    store.set((b) => remove(b, sel))
    setSelState(new Set())
  }
  const combineThese = (ids: string[]) => {
    const b = store.now()
    const list = ids.map((id) => b.frames.find((f) => f.id === id)).filter((f): f is Board["frames"][number] => !!f)
    if (list.length < 2) return say("Pick two videos or more to combine them (Shift-click)")
    const comp = combine(list)
    const name = list.length === 2 ? `${list[0].name} + ${list[1].name}` : `${list[0].name} + ${list.length - 1} more`
    const w = widthFor(comp)
    const below = Math.max(...list.map((f) => f.y + heightOf(f))) + 120
    const f = { ...frameOf(comp, name, { x: Math.min(...list.map((x) => x.x)), y: Math.round(below) }, "combined"), w }
    store.set((x) => addFrames(x, f))
    setSelState(new Set([f.id]))
    requestAnimationFrame(() => view.current?.fit(new Set([f.id, ...ids])))
    say(`Combined into one video: ${list.length} parts, ${Math.round(total(comp))} s`)
  }
  const selectAll = () => setSelState(new Set([...board.frames.map((f) => f.id), ...board.nodes.map((n) => n.id)]))
  const wireAll = (node: string, frame: string) => {
    store.set((b) => {
      const f = b.frames.find((x) => x.id === frame)
      const n = b.nodes.find((x) => x.id === node)
      const e = n && effectOf(n.fx)
      if (!f || !e) return b
      let next = b
      for (const s of sockets(f)) if (accepts(e.cat, s.target.kind)) next = link(next, node, s.target)
      return next
    })
  }

  /* ---------- keys (and the desktop app's menu) ---------- */
  const ops = useRef({ dup, del, combineThese, selectAll })
  ops.current = { dup, del, combineThese, selectAll }
  const selRef = useRef(sel)
  selRef.current = sel
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest("input, textarea, select, [contenteditable], dialog, [role=dialog], [popover]")
    const k = (e: KeyboardEvent) => {
      if (typing(e.target) || e.defaultPrevented) return
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      const run = (f: () => void) => {
        e.preventDefault()
        f()
      }
      if (mod && key === "z") return run(() => (e.shiftKey ? store.redo() : store.undo()))
      if (mod && key === "y") return run(() => store.redo())
      if (mod && key === "d") return run(() => ops.current.dup())
      if (mod && key === "a") return run(() => ops.current.selectAll())
      if (mod && key === "j") return run(() => ops.current.combineThese(store.now().frames.filter((f) => selRef.current.has(f.id)).sort((a, b) => a.x - b.x || a.y - b.y).map((f) => f.id)))
      if (mod && (key === "=" || key === "+")) return run(() => view.current?.zoomBy(1.25))
      if (mod && key === "-") return run(() => view.current?.zoomBy(0.8))
      if (mod && key === "0") return run(() => view.current?.zoomTo(1))
      if (mod || e.altKey) return
      if (e.shiftKey && (e.code === "Digit1" || key === "!")) return run(() => view.current?.fit())
      if (e.shiftKey && (e.code === "Digit2" || key === "@")) return run(() => view.current?.fit(selRef.current))
      if (key === "delete" || key === "backspace") return run(() => ops.current.del())
      if (key === "escape") return run(() => setSelState(new Set()))
      if (key === "v") return run(() => setTool("select"))
      if (key === "h") return run(() => setTool("hand"))
      if (key === "enter") {
        const f = store.now().frames.find((x) => selRef.current.has(x.id))
        if (f && selRef.current.size === 1) run(() => p.onOpen(f.id))
        return
      }
      if (key.startsWith("arrow")) {
        const ids = selRef.current
        if (!ids.size) return
        const step = e.shiftKey ? 10 : 1
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0
        run(() => store.set((b) => ({ ...b, frames: b.frames.map((f) => (ids.has(f.id) ? { ...f, x: f.x + dx, y: f.y + dy } : f)), nodes: b.nodes.map((n) => (ids.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)) })))
      }
    }
    addEventListener("keydown", k)
    return () => removeEventListener("keydown", k)
  }, [store]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () =>
      onCommand((cmd) => {
        const o = ops.current
        if (cmd === "undo") store.undo()
        else if (cmd === "redo") store.redo()
        else if (cmd === "duplicate") o.dup()
        else if (cmd === "delete") o.del()
        else if (cmd === "select-all") o.selectAll()
        else if (cmd === "combine") o.combineThese(store.now().frames.filter((f) => selRef.current.has(f.id)).sort((a, b) => a.x - b.x || a.y - b.y).map((f) => f.id))
        else if (cmd === "zoom-in") view.current?.zoomBy(1.25)
        else if (cmd === "zoom-out") view.current?.zoomBy(0.8)
        else if (cmd === "zoom-fit") view.current?.fit()
        else if (cmd === "zoom-100") view.current?.zoomTo(1)
        else return false
        return true
      }),
    [store],
  )

  const tools = (
    <div className="cv-tools" data-noboard>
      <span role="radiogroup" aria-label="Tool" className="flex items-center gap-0.5">
        <Tip label="Pick and move" kbd="V">
          <button type="button" role="radio" aria-checked={tool === "select"} aria-label="Pick and move" onClick={() => setTool("select")} className="cv-tool">
            <Cursor size={16} aria-hidden />
          </button>
        </Tip>
        <Tip label="Move around the canvas" kbd="H">
          <button type="button" role="radio" aria-checked={tool === "hand"} aria-label="Move around the canvas" onClick={() => setTool("hand")} className="cv-tool">
            <Hand size={16} aria-hidden />
          </button>
        </Tip>
      </span>
      <span aria-hidden className="mx-1.5 h-4 w-px bg-[var(--border-2)]" />
      <Tip label="Zoom out" kbd={`${MOD}−`}>
        <button type="button" aria-label="Zoom out" onClick={() => view.current?.zoomBy(0.8)} className="cv-tool">
          <Minus size={15} aria-hidden />
        </button>
      </Tip>
      <button type="button" popoverTarget="cv-zoom" className="cv-zoom" aria-label={`Zoom: ${Math.round(zoom * 100)}%`}>
        {Math.round(zoom * 100)}%
        <CaretDown size={11} aria-hidden />
      </button>
      <Tip label="Zoom in" kbd={`${MOD}+`}>
        <button type="button" aria-label="Zoom in" onClick={() => view.current?.zoomBy(1.25)} className="cv-tool">
          <Plus size={15} aria-hidden />
        </button>
      </Tip>
      <Popover id="cv-zoom" align="center" label="Zoom">
        <div className="w-[220px] p-1.5">
          {(
            [
              ["Fit everything", "⇧1", () => view.current?.fit()],
              ["Fit what's picked", "⇧2", () => view.current?.fit(sel)],
              ["50%", "", () => view.current?.zoomTo(0.5)],
              ["100%", `${MOD}0`, () => view.current?.zoomTo(1)],
              ["200%", "", () => view.current?.zoomTo(2)],
            ] as [string, string, () => void][]
          ).map(([name, kbd, run]) => (
            <button
              key={name}
              type="button"
              onClick={(e) => {
                run()
                closePopover(e.currentTarget)
              }}
              className="pick-opt"
            >
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {kbd && <span className="pick-n">{kbd}</span>}
              <span className="grid w-4 place-items-center">{name === `${Math.round(zoom * 100)}%` && <Check size={14} aria-hidden />}</span>
            </button>
          ))}
          <div className="mx-2 my-1 border-t" />
          <button
            type="button"
            onClick={(e) => {
              store.set((b) => arrange(b, b.frames.slice().sort((x, y) => x.y - y.y || x.x - y.x).map((f) => f.id)))
              closePopover(e.currentTarget)
              requestAnimationFrame(() => view.current?.fit())
            }}
            className="pick-opt"
          >
            <span className="min-w-0 flex-1 truncate">Line up every video</span>
          </button>
        </div>
      </Popover>
    </div>
  )

  return (
    <div className="ed-body cv-body relative">
      <CanvasLibrary
        product={p.product}
        accent={p.accent}
        picked={picked}
        onTemplate={(t) => void addTemplate(t)}
        onBlank={() => putVideo(p.blank(), "Blank video", "blank")}
        onArtist={p.onArtist}
        onEffect={(fx) => addEffect(fx)}
        onMedia={(m) => addMedia(m)}
        setDragFx={setDragFx}
      />
      <main aria-label="Canvas" className="ed-centre relative">
        <div className="ed-stage cv-stage">
          <BoardView ref={view} store={store} sel={sel} setSel={setSel} tool={tool} active={store.active} dragFx={dragFx} product={p.product} accent={p.accent} still={p.still} linkFor={p.linkFor} onOpen={p.onOpen} onDrop={onDrop} onZoom={setZoom} say={say} />
        </div>
      </main>
      <CanvasInspector store={store} sel={sel} setSel={setSel} active={store.active} onOpen={p.onOpen} onCombine={combineThese} onDuplicate={dup} onFly={(ids) => (setSelState(ids), view.current?.fit(ids))} onWireAll={wireAll} say={say} />
      {p.bar && createPortal(tools, p.bar)}
    </div>
  )
}
