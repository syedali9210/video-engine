// The canvas's foot, the way a motion tool's is made: one card. On its left, white, the dock: the tools (play, play
// every video | pick, a new video, a title, media, a shape, fit, effects), Edit with AI and Generate, then the picked
// video's layers, each a row with its switches (3D, a plate, lock, shown) and a socket. On its right, grey, the
// timeline: the picked layer's name, the clock, the scenes as a bar to pick from, and each layer's bar beside its row
// with what's linked to it as chips, the playhead running over them. Drag from a socket onto a layer (or a video, a
// scene, a title on the board) and a wire follows the pointer; let go and they're linked. Effects, Media and Videos
// grow up out of the dock (its own buttons open and switch them: no second switcher on top), joined to it by a neck
// with soft inward curves, the two casting one shadow.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type MutableRefObject, type PointerEvent as RPE, type ReactNode } from "react"
import { AiMagic, CaretDown, CaretRight, Cube, Cursor, Eye, EyeSlash, FilmStrip, FrameCorners, Hand, Image as ImageIcon, Lock, MagicWand, MagnifyingGlass, Mask, Pause, Play, Plus, Sparkle, Square, TextPlain, TextT, Unlock, VideoReplay, X } from "../icons"
import { Popover, Tip, closePopover } from "../ui"
import { Clip } from "../Home"
import { FilmPoster, madeOf } from "../FilmPoster"
import { CATEGORIES as FILM_KINDS } from "../refs"
import { MediaDrawer, type MediaItem } from "../studio/Drawers"
import { TEMPLATES, total, type Template } from "../studio/comp"
import { sceneSel, type Tool } from "./BoardView"
import { DRAG_EFFECT, DRAG_MEDIA, DRAG_TEMPLATE } from "./dnd"
import { EffectsMenu } from "./EffectsMenu"
import { effectOf, fits, onWords, sectionOf, type Effect } from "./effects"
import { fxSpan, rowsOf, type Row } from "./layers"
import { keyOf, parseRow, sockets, type BoardFrame, type FxNode, type Preset, type Target } from "./model"
import { link, putComp, setLocked, setOff, setRowLock, unlink } from "./ops"
import { setSwitches } from "./titles"
import type { BoardStore } from "./store"

/** what grows up out of the dock */
export type Drawer = "effects" | "media" | "new"
const DRAWERS: { id: Drawer; name: string }[] = [
  { id: "effects", name: "Effects" },
  { id: "media", name: "Media" },
  { id: "new", name: "Videos" },
]

type Props = {
  store: BoardStore
  /** the video the panel shows (the picked one, or the last one picked) */
  frame: BoardFrame | null
  sel: Set<string>
  setSel: (s: Set<string>) => void
  scene: string | null
  tool: Tool
  setTool: (t: Tool) => void
  drawer: Drawer | null
  setDrawer: (d: Drawer | null) => void
  held: boolean
  onPlay: () => void
  playAll: boolean
  setPlayAll: (on: boolean) => void
  players: MutableRefObject<Map<string, HTMLIFrameElement>>
  product: string
  accent?: string
  /** a picked part waiting for a picture from Media: its name */
  replacing: string | null
  onCancelReplace: () => void
  onTemplate: (t: Template) => void
  onBlank: () => void
  onArtist: () => void
  /** Claude's chat, open and ready to type into */
  onEditWithAI: () => void
  onMedia: (m: MediaItem) => void
  onFit: () => void
  onAddTitle: () => void
  onAddShape: (kind: "rect" | "ellipse") => void
  onAddEffect: (e: Effect) => void
  onPreset: (x: Preset) => void
  onSavePreset: (name: string) => void
  onDragFx: (e: Effect | null) => void
  dragFx: Effect | null
  onLinking: (on: boolean) => void
  say: (s: string) => void
}

/** A wire being drawn from a layer's socket: from an effect, or from a title (or the whole video). */
type Wire = { from: { node: string } | { target: Target; frame: string }; x0: number; y0: number; x: number; y: number }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

export function BottomPanel(p: Props) {
  const { store, frame: f, setSel } = p
  const b = store.board
  const rows = useMemo(() => (f ? rowsOf(b, f, p.scene) : []), [b, f, p.scene])
  const L = f ? Math.max(0.1, total(f.comp)) : 1
  const pickedRow = useMemo(() => [...p.sel].find((id) => rows.some((r) => r.id === id)) ?? null, [p.sel, rows])
  const pr = rows.find((r) => r.id === pickedRow)

  /* ---------- the wire: from a socket, following the pointer, onto a layer, a video, a scene or a title on the board ---------- */
  const [wire, setWire] = useState<Wire | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const wireRef = useRef(wire)
  wireRef.current = wire
  const startWire = (e: RPE, from: Wire["from"]) => {
    e.preventDefault()
    e.stopPropagation()
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setWire({ from, x0: r.left + r.width / 2, y0: r.top + r.height / 2, x: e.clientX, y: e.clientY })
    p.onLinking(true)
  }
  /** what's under the pointer that a wire can land on: a layer, or a title on the board */
  const rowUnder = (el: Element | null): string | null => {
    const row = el?.closest<HTMLElement>("[data-row]")?.dataset.row
    if (row) return row
    const asset = el?.closest<HTMLElement>("[data-asset]")?.dataset.asset
    return asset?.startsWith("row:") ? asset : null
  }
  useEffect(() => {
    if (!wire) return
    const move = (e: PointerEvent) => {
      setWire((w) => (w ? { ...w, x: e.clientX, y: e.clientY } : w))
      const row = rowUnder(document.elementFromPoint(e.clientX, e.clientY))
      setOver((o) => (o === row ? o : row))
    }
    const up = (e: PointerEvent) => {
      const w = wireRef.current
      setWire(null)
      setOver(null)
      p.onLinking(false)
      if (w) drop(w, document.elementFromPoint(e.clientX, e.clientY))
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      setWire(null)
      setOver(null)
      p.onLinking(false)
    }
    addEventListener("pointermove", move)
    addEventListener("pointerup", up)
    addEventListener("keydown", key)
    return () => {
      removeEventListener("pointermove", move)
      removeEventListener("pointerup", up)
      removeEventListener("keydown", key)
    }
  }, [!!wire]) // eslint-disable-line react-hooks/exhaustive-deps

  /** a wire let go over something: linked, if it takes it */
  const drop = (w: Wire, el: Element | null) => {
    const now = store.now()
    const rowIdOf = rowUnder(el)
    if ("node" in w.from) {
      const nodeId = w.from.node
      const n = now.nodes.find((x) => x.id === nodeId)
      const e = n && effectOf(n.fx)
      if (!n || !e) return
      const pr = rowIdOf ? parseRow(rowIdOf) : null
      if (pr) {
        const g = now.frames.find((x) => x.id === pr.frame)
        const s = g && sockets(g).find((x) => x.key === pr.key)
        if (!s) return
        if (!fits(e, s.target.kind)) return p.say(`${e.name} goes on ${onWords(e)}`)
        store.set((x) => link(x, nodeId, s.target))
        return
      }
      // onto a video, or one of its scenes, on the board: every title (or the whole video) it fits there
      const sc = el?.closest<HTMLElement>("[data-scene]")
      const fr = el?.closest<HTMLElement>("[data-frame]")
      const fid = sc?.dataset.sceneOf ?? fr?.dataset.frame
      const g = fid && now.frames.find((x) => x.id === fid)
      if (!g) return
      const targets = sockets(g).filter((s) => fits(e, s.target.kind) && (!sc || s.target.kind === "video" || ("scene" in s.target && s.target.scene === sc.dataset.scene)))
      const list = e.on === "video" ? targets.filter((s) => s.target.kind === "video") : targets.filter((s) => s.target.kind !== "video")
      if (!list.length) return p.say(`No ${onWords(e)} ${sc ? "in that scene" : `in ${g.name}`}`)
      store.set((x) => list.reduce((acc, s) => link(acc, nodeId, s.target), x))
      return
    }
    const target = w.from.target
    if (rowIdOf && now.nodes.some((x) => x.id === rowIdOf)) {
      const n = now.nodes.find((x) => x.id === rowIdOf)!
      const e = effectOf(n.fx)
      if (!e) return
      if (!fits(e, target.kind)) return p.say(`${e.name} goes on ${onWords(e)}`)
      store.set((x) => link(x, n.id, target))
    }
  }
  const wiringEffect = (() => {
    if (!wire || !("node" in wire.from)) return null
    const id = wire.from.node
    const n = store.now().nodes.find((x) => x.id === id)
    return (n && effectOf(n.fx)) ?? null
  })()
  const wiringTarget = wire && !("node" in wire.from) ? wire.from.target : null
  const takes = (r: Row): boolean | undefined => {
    const e = wiringEffect ?? p.dragFx
    if (e) return r.kind === "socket" ? fits(e, r.socket.target.kind) && !r.locked : false
    if (wiringTarget) return r.kind === "fx" ? fits(r.e, wiringTarget.kind) && !r.node.locked : false
    return undefined
  }

  /* ---------- an effect dragged from Effects onto a layer ---------- */
  const onRowDragOver = (e: DragEvent, r: Row) => {
    if (![...e.dataTransfer.types].includes(DRAG_EFFECT) || !takes(r)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = "copy"
    setOver(r.id)
  }
  const onRowDrop = (e: DragEvent, r: Row) => {
    const id = e.dataTransfer.getData(DRAG_EFFECT)
    setOver(null)
    p.onDragFx(null)
    const fx = id && effectOf(id)
    if (!fx || r.kind !== "socket" || !fits(fx, r.socket.target.kind)) return
    e.preventDefault()
    setSel(new Set([r.id]))
    requestAnimationFrame(() => p.onAddEffect(fx))
  }

  /* ---------- a row's switches ---------- */
  const onSwitch = (r: Row, what: SwitchKind) => {
    if (r.kind === "fx") {
      if (what === "lock") store.set((x) => setLocked(x, r.id, !r.node.locked))
      if (what === "eye") store.set((x) => setOff(x, r.id, !r.node.off))
      return
    }
    if (what === "lock") return store.set((x) => setRowLock(x, r.socket.target, !r.locked))
    if (!r.title || r.locked) return
    const t = r.socket.target
    const patch = what === "3d" ? { depth: !r.title.depth } : what === "mask" ? { plate: !r.title.plate } : { hidden: !r.title.hidden }
    store.set((x) => {
      const g = x.frames.find((y) => y.id === t.frame)
      return g ? putComp(x, g.id, setSwitches(g.comp, t, patch)) : x
    })
  }

  /* ---------- the playhead and the clock: the picked video's own time, as it plays ---------- */
  const card = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!f) return
    let raf = 0
    let shown = ""
    const step = () => {
      raf = requestAnimationFrame(step)
      const el = head.current
      const rl = ruler.current
      const c = card.current
      if (!el || !rl || !c) return
      let t: number | undefined
      try {
        t = (p.players.current.get(f.id)?.contentWindow as (Window & { engineTime?: number }) | null | undefined)?.engineTime
      } catch {
        t = undefined
      }
      const ok = t !== undefined && Number.isFinite(t)
      const words = `${ok ? clock(Math.min(L, Math.max(0, t!))) : "0:00"} / ${clock(L)}`
      if (time.current && words !== shown) time.current.textContent = shown = words
      if (!ok) return void (el.style.opacity = "0")
      const r = rl.getBoundingClientRect()
      const cr = c.getBoundingClientRect()
      el.style.opacity = "1"
      el.style.top = `${r.top - cr.top}px`
      el.style.transform = `translateX(${(r.left - cr.left + (Math.min(L, Math.max(0, t!)) / L) * r.width).toFixed(1)}px)`
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [f, L, p.players])
  const jump = (t: number) => {
    if (f) p.players.current.get(f.id)?.contentWindow?.postMessage({ engineFilm: "jump", t }, location.origin)
  }

  const tool = (label: string, kbd: string | undefined, icon: ReactNode, run: () => void, o: { on?: boolean; well?: boolean; disabled?: boolean } = {}) => (
    <Tip label={label} kbd={kbd} side="top">
      <button type="button" className="ft-tool" data-well={o.well || undefined} aria-label={label} aria-pressed={o.on} disabled={o.disabled} onClick={run}>
        {icon}
      </button>
    </Tip>
  )
  const toggle = (d: Drawer) => p.setDrawer(p.drawer === d ? null : d)
  const PickedGlyph = pr ? (pr.kind === "fx" ? pr.e.icon : pr.socket.target.kind === "video" ? FilmStrip : pr.socket.target.kind === "words" ? Sparkle : TextT) : FilmStrip

  return (
    <section className="ft" aria-label="Layers and timeline" data-time={f ? "" : undefined}>
      <div className="ft-shape" data-open={p.drawer ? "" : undefined}>
      {p.drawer && <span className="ft-neck" aria-hidden />}
      {p.drawer && (
        <div className="ft-drawer" data-d={p.drawer} role="region" aria-label={DRAWERS.find((d) => d.id === p.drawer)?.name}>
          <div className="ft-drawer-top">
            <h2 className="ft-drawer-t">{DRAWERS.find((d) => d.id === p.drawer)?.name}</h2>
            <button type="button" className="ft-x" aria-label="Close" title="Close" onClick={() => p.setDrawer(null)}>
              <X size={13} aria-hidden />
            </button>
          </div>
          <div className="ft-drawer-body" key={p.drawer}>
            {p.drawer === "effects" ? (
              <EffectsMenu presets={b.presets ?? []} saving={pickedRow && b.nodes.some((n) => n.id === pickedRow) ? (effectOf(b.nodes.find((n) => n.id === pickedRow)!.fx)?.name ?? null) : null} onAdd={p.onAddEffect} onPreset={p.onPreset} onSave={p.onSavePreset} onDeletePreset={(id) => store.set((x) => ({ ...x, presets: (x.presets ?? []).filter((y) => y.id !== id) }))} onGenerate={p.onArtist} onDrag={p.onDragFx} />
            ) : p.drawer === "media" ? (
              <div className="ft-media">
                {p.replacing && (
                  <div className="ft-replace">
                    <ImageIcon size={14} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">
                      For <b>{p.replacing}</b>
                    </span>
                    <button type="button" onClick={p.onCancelReplace}>
                      Cancel
                    </button>
                  </div>
                )}
                <MediaDrawer
                  onUse={p.onMedia}
                  onDrag={(e, m) => {
                    e.dataTransfer.setData(DRAG_MEDIA, JSON.stringify(m))
                    e.dataTransfer.effectAllowed = "copy"
                  }}
                />
              </div>
            ) : (
              <Videos product={p.product} accent={p.accent} onTemplate={p.onTemplate} onBlank={p.onBlank} />
            )}
          </div>
        </div>
      )}
      <div className="ft-card" ref={card}>
        <div className="ft-dock">
          <div className="ft-tools" role="toolbar" aria-label="Tools">
            {tool(p.held || !f ? "Play" : "Pause", undefined, p.held || !f ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />, p.onPlay, { well: true, disabled: !f })}
            {tool(p.playAll ? "Every video plays" : "Only the picked video plays", undefined, <VideoReplay size={16} aria-hidden />, () => p.setPlayAll(!p.playAll), { well: true, on: p.playAll })}
            <span className="ft-sep" aria-hidden />
            {p.tool === "hand" ? tool("Hand", "H", <Hand size={16} aria-hidden />, () => p.setTool("select"), { on: true }) : tool("Select", "V", <Cursor size={16} aria-hidden />, () => p.setTool("hand"), { on: true })}
            {tool("Videos", undefined, <FilmStrip size={16} aria-hidden />, () => toggle("new"), { on: p.drawer === "new" })}
            {tool("Title", "T", <TextPlain size={16} aria-hidden />, p.onAddTitle, { disabled: !f })}
            {tool("Media", undefined, <ImageIcon size={16} aria-hidden />, () => toggle("media"), { on: p.drawer === "media" })}
            <Tip label="Shape" side="top">
              <button type="button" className="ft-tool ft-tool-menu" aria-label="Shape" popoverTarget="ft-shapes" disabled={!f}>
                <Square size={15} aria-hidden />
                <CaretDown size={10} aria-hidden />
              </button>
            </Tip>
            <Popover id="ft-shapes" side="top" align="center" label="Shapes">
              <div className="w-[160px] p-1.5">
                {(
                  [
                    ["rect", "Rectangle"],
                    ["ellipse", "Circle"],
                  ] as const
                ).map(([k, name]) => (
                  <button
                    key={k}
                    type="button"
                    className="pick-opt"
                    onClick={(e) => {
                      closePopover(e.currentTarget)
                      p.onAddShape(k)
                    }}
                  >
                    <span className={`grid h-4 w-4 place-items-center ${k === "ellipse" ? "rounded-full" : "rounded-[3px]"} border-[1.5px] border-current`} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                  </button>
                ))}
              </div>
            </Popover>
            {tool("Fit", "⇧2", <FrameCorners size={16} aria-hidden />, p.onFit)}
            {tool("Effects", "E", <MagicWand size={16} aria-hidden />, () => toggle("effects"), { on: p.drawer === "effects" })}
          </div>
          <div className="ft-ai">
            <button type="button" onClick={p.onEditWithAI}>
              <AiMagic size={14} aria-hidden />
              Edit with AI
            </button>
            <button type="button" onClick={p.onArtist}>
              <AiMagic size={14} aria-hidden />
              Generate
            </button>
          </div>
        </div>
        {f && (
          <div className="ft-head">
            <div className="ft-head-top">
              <span className="ft-pill" key={pr?.id ?? f.id}>
                <PickedGlyph size={14} aria-hidden />
                <span className="truncate">{pr ? (pr.kind === "fx" ? pr.e.name : pr.socket.label) : f.name}</span>
              </span>
              <span className="ft-clock" ref={time}>
                0:00 / {clock(L)}
              </span>
            </div>
            <div className="ft-ruler" ref={ruler} role="radiogroup" aria-label={`${f.name}'s scenes`}>
              {f.comp.scenes.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={p.scene === s.id}
                  style={{ flexGrow: s.duration }}
                  title={`Scene ${i + 1} · ${s.duration.toFixed(1)} s`}
                  onClick={() => {
                    setSel(new Set([sceneSel(f.id, s.id)]))
                    jump(f.comp.scenes.slice(0, i).reduce((a, x) => a + x.duration, 0) + 0.02)
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        )}
        {f && rows.length > 0 && (
          <div className="ft-rows bd-scroll scroll-thin">
            {rows.map((r) => (
              <LayerLine key={r.id} r={r} f={f} L={L} nodes={b.nodes} picked={pickedRow === r.id} over={over === r.id} takes={takes(r)} onPick={() => setSel(new Set([r.id]))} onSocket={(e) => startWire(e, r.kind === "fx" ? { node: r.id } : { target: r.socket.target, frame: r.socket.target.frame })} onSwitch={(w) => onSwitch(r, w)} onUnlink={(id) => store.set((x) => unlink(x, id))} onDragOver={(e) => onRowDragOver(e, r)} onDrop={(e) => onRowDrop(e, r)} onDragLeave={() => setOver((o) => (o === r.id ? null : o))} />
            ))}
          </div>
        )}
        {f && <div className="ft-playhead" ref={head} aria-hidden />}
      </div>
      </div>
      {wire && (
        <svg className="lk-wire" aria-hidden>
          <path d={`M ${wire.x0} ${wire.y0} C ${wire.x0 + Math.max(40, Math.abs(wire.x - wire.x0) * 0.5)} ${wire.y0}, ${wire.x - Math.max(40, Math.abs(wire.x - wire.x0) * 0.5)} ${wire.y}, ${wire.x} ${wire.y}`} />
          <circle cx={wire.x0} cy={wire.y0} r="4.5" className="lk-wire-a" />
          <circle cx={wire.x} cy={wire.y} r="5.5" className="lk-wire-b" />
        </svg>
      )}
    </section>
  )
}

/* ---------------- a layer: its row in the dock, its bar in the timeline ---------------- */

type SwitchKind = "3d" | "mask" | "lock" | "eye"

function LayerLine({ r, f, L, nodes, picked, over, takes, onPick, onSocket, onSwitch, onUnlink, onDragOver, onDrop, onDragLeave }: { r: Row; f: BoardFrame; L: number; nodes: FxNode[]; picked: boolean; over: boolean; takes: boolean | undefined; onPick: () => void; onSocket: (e: RPE) => void; onSwitch: (w: SwitchKind) => void; onUnlink: (id: string) => void; onDragOver: (e: DragEvent) => void; onDrop: (e: DragEvent) => void; onDragLeave: () => void }) {
  const fx = r.kind === "fx" ? r : null
  const so = r.kind === "socket" ? r : null
  const kind = fx ? "fx" : so!.socket.target.kind
  const locked = fx ? !!fx.node.locked : so!.locked
  const hidden = fx ? !!fx.node.off : !!so!.title?.hidden
  const whole = so?.socket.target.kind === "video"
  const sw = (w: SwitchKind, label: string, on: boolean, icon: ReactNode, disabled = false) => (
    <button type="button" className="ft-sw" aria-label={label} aria-pressed={on} title={label} disabled={disabled} onClick={() => onSwitch(w)}>
      {icon}
    </button>
  )
  const Glyph = fx ? fx.e.icon : kind === "video" ? FilmStrip : kind === "words" ? Sparkle : TextT
  const span = fx ? fxSpan(fx, f) : so!.socket.span
  const all = sockets(f)
  const chips = r.links.map((l) => {
    if (fx) return { id: l.id, name: all.find((x) => x.key === keyOf(l.to))?.label ?? "A title", color: "#2f9bff", off: !!fx.node.off }
    const n = nodes.find((x) => x.id === l.node)
    const e = n && effectOf(n.fx)
    return { id: l.id, name: e?.name ?? "Effect", color: e ? sectionOf(e.section).color : "var(--ai)", off: !!n?.off }
  })
  const end = span[0] / L > 0.62
  const gap = <span className="ft-sw-gap" />
  return (
    <>
      <div className="ft-row" data-row={r.id} data-kind={kind} aria-selected={picked} data-over={over || undefined} data-takes={takes} data-off={hidden || undefined} onDragOver={onDragOver} onDrop={onDrop} onDragLeave={onDragLeave}>
        <button type="button" className="ft-row-main" onClick={onPick} aria-label={fx ? `${fx.e.name}, an effect` : so!.socket.label}>
          <CaretRight size={11} aria-hidden className="ft-row-caret" />
          <Glyph size={14} aria-hidden className="ft-row-g" />
          <span className="ft-row-n">{fx ? fx.e.name : so!.socket.label}</span>
        </button>
        <span className="ft-sws">
          {so && !whole ? sw("3d", "3D", !!so.title?.depth, <Cube size={14} aria-hidden />, locked) : gap}
          {so && !whole ? sw("mask", "Plate", !!so.title?.plate, <Mask size={14} aria-hidden />, locked) : gap}
          {whole ? gap : sw("lock", locked ? "Unlock" : "Lock", locked, locked ? <Lock size={14} aria-hidden /> : <Unlock size={14} aria-hidden />)}
          {whole ? gap : sw("eye", hidden ? "Show" : "Hide", hidden, hidden ? <EyeSlash size={14} aria-hidden /> : <Eye size={14} aria-hidden />, locked)}
          <span className="ft-sock" role="button" tabIndex={-1} aria-label={fx ? `Link ${fx.e.name}: drag onto a title` : "Link: drag onto an effect"} title="Drag to link" data-linked={r.links.length > 0 || undefined} onPointerDown={onSocket} />
        </span>
      </div>
      <div className="ft-track" data-row={r.id} aria-selected={picked} data-over={over || undefined} data-takes={takes} data-kind={kind} onDragOver={onDragOver} onDrop={onDrop} onPointerDown={onPick}>
        <div className="ft-bar" style={{ left: `${(span[0] / L) * 100}%`, width: `calc(${((span[1] - span[0]) / L) * 100}% - 2px)` }} data-off={hidden || undefined}>
          <i aria-hidden />
        </div>
        <div className="ft-chips" data-end={end || undefined} style={end ? { right: `calc(${(1 - span[1] / L) * 100}% + 6px)` } : { left: `calc(${(span[0] / L) * 100}% + 14px)` }}>
          {chips.map((c) => (
            <span key={c.id} className="lk-chip" style={{ "--ci": c.color } as CSSProperties} data-off={c.off || undefined}>
              <Sparkle size={11} weight="fill" aria-hidden />
              <span className="truncate">{c.name}</span>
              <button type="button" aria-label={`Unlink ${c.name}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => onUnlink(c.id)}>
                <X size={10} aria-hidden />
              </button>
            </span>
          ))}
        </div>
      </div>
    </>
  )
}

/* ---------------- a new video: blank, or a template ---------------- */

function Videos({ product, accent, onTemplate, onBlank }: { product: string; accent?: string; onTemplate: (t: Template) => void; onBlank: () => void }) {
  const [q, setQ] = useState("")
  const groups = useMemo(() => {
    const all = TEMPLATES.filter((t) => t.category)
    return [
      { id: "motion", name: "Motion styles", list: all.filter((t) => t.group === "motion") },
      { id: "engine", name: "Generative", list: all.filter((t) => t.group === "engine") },
      ...FILM_KINDS.film.map((c) => ({ id: c.id, name: c.name, list: all.filter((t) => !t.group && t.category === c.id) })),
    ].filter((g) => g.list.length)
  }, [])
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = groups.map((g) => ({ ...g, list: g.list.filter((t) => words.every((w) => `${t.name} ${t.hint} ${g.name}`.toLowerCase().includes(w))) })).filter((g) => g.list.length)
  const drag = (e: DragEvent, t: Template) => {
    e.dataTransfer.setData(DRAG_TEMPLATE, t.id)
    e.dataTransfer.effectAllowed = "copy"
  }
  return (
    <div className="ft-videos">
      <div className="ft-videos-top">
        <label className="fxm-search">
          <MagnifyingGlass size={14} aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search templates" />
        </label>
        <button type="button" className="fxm-pill" onClick={onBlank}>
          <Plus size={14} aria-hidden />
          Blank
        </button>
      </div>
      <div className="ft-videos-body bd-scroll scroll-thin">
        {!shown.length && <p className="fxm-none">No template called “{q.trim()}”</p>}
        {shown.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <h3 className="fxm-h fxm-h-plain">{g.name}</h3>
            <ul className="ft-tpl">
              {g.list.map((t, i) => (
                <li key={t.id} className="min-w-0">
                  <button type="button" draggable onDragStart={(e) => drag(e, t)} onClick={() => onTemplate(t)} title={t.name} aria-label={`${t.name}: put it on the canvas`} className="tcard !rounded-[10px]">
                    <Clip id={t.id} size={t.size ?? madeOf(t, product, accent).c?.size ?? "16x9"} offset={(i * 2.6) % 11} fallback={<FilmPoster bare t={t} product={product} accent={accent} />} />
                    <span aria-hidden className="tcard-name !px-2.5 !pb-2 !pt-5 !text-caption">
                      {t.name}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
