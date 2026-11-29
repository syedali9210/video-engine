// The canvas, whole, and the only place a video is edited: the board full-bleed (every video on it playing, a picked
// video's scenes out of their stack, a picked scene's parts laid out under it as themselves), the properties of what's
// picked on the left (only while something is), Claude on the right (working on what's picked), and the dock and its
// timeline along the foot (Effects, Media and Videos growing up out of it). The font picker opens from a title on the
// board or in its properties. How close you are sits in the app's bar. The picked video is the one Export makes.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { AiChat, Check, CaretDown, FilmSlate, Minus, Plus, Rows, SlidersHorizontal, Sparkle, TextT } from "../icons"
import { Popover, Tip, closePopover } from "../ui"
import { uploadToLibrary, type MediaItem } from "../studio/Drawers"
import { TEMPLATES, total, type Comp, type Template } from "../studio/comp"
import type { Sel } from "../studio/Stage"
import { onCommand } from "../desktop"
import { BoardView, parseScene, sceneSel, type BoardHandle, type Stills, type Tool, type XY } from "./BoardView"
import { BottomPanel, type Drawer } from "./Dock"
import { FontPicker } from "./FontPicker"
import { CanvasChat, type Crumb } from "./CanvasChat"
import { promptWaiting } from "../studio/Chat"
import { DRAG_EFFECT, DRAG_MEDIA, DRAG_TEMPLATE } from "./dnd"
import { effectOf, fits, onWords, type Effect, type Params } from "./effects"
import { aspectOf, combine, frameOf, heightOf, mediaComp, parseRow, placeFor, rowId, sizeForAspect, sockets, widthFor, type Board, type BoardFrame, type Preset } from "./model"
import { addFrames, addNode, arrange, duplicate, isLocked, link, putComp, remove, savePreset, setParams, unlink } from "./ops"
import { Properties, type Picked } from "./Properties"
import { assetOf, assetSel, parseAsset, setAsset, type Asset, type AssetChange } from "./assets"
import { assetIcon } from "./SceneGraph"
import { addShape, addTitle, setFamily } from "./titles"
import { removeScene } from "./scenes"
import type { BoardStore } from "./store"

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "
const KEPT = "anim-engine:canvas-layout"
type Layout = { left: boolean; right: boolean; drawer: Drawer | null; playAll: boolean }
const readLayout = (): Layout => {
  const def: Layout = { left: true, right: innerWidth >= 1180, drawer: null, playAll: true }
  try {
    return { ...def, ...(JSON.parse(localStorage.getItem(KEPT) || "{}") as Partial<Layout>) }
  } catch {
    return def
  }
}
const SIDE_L = 336
const SIDE_R = 336
const EDGE = 10

export type CanvasProps = {
  store: BoardStore
  product: string
  accent?: string
  still: string
  linkFor: (c: Comp) => Promise<string>
  /** stills of a video at moments (each picked video's scenes) */
  stills?: Stills
  /** a template's video for this product, made the way the editor makes it */
  makeTemplate: (t: Template) => Promise<{ comp: Comp; name: string }>
  /** a blank video: one title to change */
  blank: () => Comp
  /** this video is the one that's picked (Export's) */
  onPick: (id: string) => void
  onArtist: () => void
  say: (s: string) => void
  /** where the canvas's zoom goes in the app's bar */
  bar: HTMLElement | null
  /** a frame to show and pick as the canvas opens (a video just made, or one opened from Home) */
  focus?: { id: string; n: number }
  /** the properties panel is out (the bar's sidebar toggle), and putting it away or back */
  left?: boolean
  onLeft?: (on: boolean) => void
}

export function CanvasWorkspace(p: CanvasProps) {
  const { store, say } = p
  const view = useRef<BoardHandle>(null)
  const board = store.board
  const [sel, setSelState] = useState<Set<string>>(() => new Set(store.active && store.board.frames.some((f) => f.id === store.active) ? [store.active] : []))
  const setSel = useCallback((s: Set<string>) => setSelState(s), [])
  const [tool, setTool] = useState<Tool>("select")
  const [zoom, setZoom] = useState(store.board.view.z)
  const [layout, setLayoutState] = useState(readLayout)
  const setLayout = (patch: Partial<Layout>) =>
    setLayoutState((l) => {
      const next = { ...l, ...patch }
      try {
        localStorage.setItem(KEPT, JSON.stringify(next))
      } catch {
        // a private window: the canvas opens as it started next time
      }
      return next
    })
  const [held, setHeld] = useState<Set<string>>(new Set())
  const [dragFx, setDragFx] = useState<Effect | null>(null)
  const [linking, setLinking] = useState(false)
  const [replace, setReplace] = useState<{ frame: string; scene: string; key: string; name: string } | null>(null)
  // the font picker (for a title, by its selection id) and the face being tried in it
  const [fontPick, setFontPick] = useState<{ id: string; anchor: DOMRect; value: string } | null>(null)
  const [fontPreview, setFontPreview] = useState<{ id: string; family: string } | null>(null)
  const players = useRef(new Map<string, HTMLIFrameElement>())

  /* ---------- what's picked ---------- */
  const ownerOf = useCallback(
    (id: string): string | null => {
      if (board.frames.some((f) => f.id === id)) return id
      const r = parseRow(id)
      if (r) return r.frame
      const s = parseScene(id)
      if (s) return s.frame
      const a = parseAsset(id)
      if (a) return a.frame
      const n = board.nodes.find((x) => x.id === id)
      if (n) return n.home ?? board.links.find((l) => l.node === id)?.to.frame ?? null
      return null
    },
    [board],
  )
  const owners = useMemo(() => new Set([...sel].map(ownerOf).filter((x): x is string => !!x)), [sel, ownerOf])
  const picked = owners.size === 1 && board.frames.some((f) => owners.has(f.id)) ? [...owners][0] : null
  // the video the panels show: the picked one, else the last one picked, else the one Export makes
  const [cur, setCur] = useState<string | null>(store.active ?? null)
  useEffect(() => {
    if (picked) setCur(picked)
  }, [picked])
  // (a project's canvas opened on nothing in particular: its newest video)
  const curFrame = board.frames.find((f) => f.id === (picked ?? cur)) ?? board.frames.find((f) => f.id === store.active) ?? [...board.frames].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))[0] ?? null
  // a picked video's scenes come out of their stack; clicking it again stacks them (until another one is picked)
  const [stacked, setStacked] = useState<string | null>(null)
  const fanned = picked && picked !== stacked ? picked : null
  // the scene that's picked (a scene, or one of its parts or titles): it stays until something outside it is picked
  const sceneOfSel = useMemo(() => {
    for (const id of sel) {
      const s = parseScene(id) ?? parseAsset(id)
      if (s) return s.scene
      const r = parseRow(id)
      if (r && r.key !== "video") return r.key.split(":")[1]
    }
    return null
  }, [sel])
  const [keepScene, setKeepScene] = useState<string | null>(null)
  useEffect(() => {
    if (sceneOfSel) setKeepScene(sceneOfSel)
    else if (![...sel].some((id) => parseRow(id) || board.nodes.some((n) => n.id === id))) setKeepScene(null)
  }, [sel, sceneOfSel]) // eslint-disable-line react-hooks/exhaustive-deps
  const scene = keepScene && curFrame?.comp.scenes.some((s) => s.id === keepScene) ? keepScene : null

  // one video picked: it's the one Export makes
  const onPick = useRef(p.onPick)
  onPick.current = p.onPick
  useEffect(() => {
    if (picked) onPick.current(picked)
  }, [picked])
  // what's picked and gone (undone, deleted) is unpicked
  useEffect(() => {
    const ok = (id: string) => {
      const r = parseRow(id)
      if (r) {
        const f = board.frames.find((x) => x.id === r.frame)
        return !!f && sockets(f).some((s) => s.key === r.key)
      }
      const s = parseScene(id)
      if (s) return board.frames.some((f) => f.id === s.frame && f.comp.scenes.some((x) => x.id === s.scene))
      const a = parseAsset(id)
      if (a) {
        const f = board.frames.find((x) => x.id === a.frame)
        return !!f && !!assetOf(f.comp, a.scene, a.key)
      }
      return board.frames.some((f) => f.id === id) || board.nodes.some((n) => n.id === id)
    }
    if ([...sel].some((id) => !ok(id))) setSelState(new Set([...sel].filter(ok)))
  }, [board, sel])
  // a video to show as the canvas opens
  useEffect(() => {
    if (!p.focus) return
    const id = p.focus.id
    if (!store.now().frames.some((f) => f.id === id)) return
    setSelState(new Set([id]))
    setStacked(null)
    requestAnimationFrame(() => view.current?.fit(new Set([id])))
  }, [p.focus]) // eslint-disable-line react-hooks/exhaustive-deps

  const pickedThing: Picked = useMemo(() => {
    const ids = [...sel]
    const nodes = board.nodes.filter((n) => sel.has(n.id))
    if (ids.length === 1 && nodes.length === 1) return { kind: "fx", node: nodes[0] }
    const one = ids.length === 1 ? ids[0] : null
    const r = one ? parseRow(one) : null
    if (r) {
      const f = board.frames.find((x) => x.id === r.frame)
      const s = f && sockets(f).find((x) => x.key === r.key)
      if (f && s) return s.target.kind === "video" ? { kind: "video", frame: f } : { kind: "socket", frame: f, socket: s }
    }
    const a = one ? parseAsset(one) : null
    if (a) {
      const f = board.frames.find((x) => x.id === a.frame)
      const i = f ? f.comp.scenes.findIndex((x) => x.id === a.scene) : -1
      const asset = f && assetOf(f.comp, a.scene, a.key)
      if (f && asset) return { kind: "asset", frame: f, scene: a.scene, index: i, asset }
    }
    const sc = one ? parseScene(one) : null
    if (sc) {
      const f = board.frames.find((x) => x.id === sc.frame)
      const i = f ? f.comp.scenes.findIndex((x) => x.id === sc.scene) : -1
      if (f && i >= 0) return { kind: "scene", frame: f, index: i }
    }
    const frames = board.frames.filter((f) => sel.has(f.id))
    if (frames.length === 1 && ids.length === 1) return { kind: "video", frame: frames[0] }
    if (frames.length > 1) return { kind: "many", frames }
    return { kind: "none" }
  }, [sel, board])

  /* ---------- where you are, for the properties' steps and Claude's context ---------- */
  const crumbs: Crumb[] = useMemo(() => {
    const f = curFrame
    if (!f) return []
    const out: Crumb[] = [{ id: f.id, kind: "video", name: f.name, icon: <FilmSlate size={12} aria-hidden /> }]
    const x = pickedThing
    const sid = x.kind === "scene" ? f.comp.scenes[x.index]?.id : x.kind === "asset" ? x.scene : x.kind === "socket" && "scene" in x.socket.target ? x.socket.target.scene : x.kind === "fx" ? (() => {
      const l = board.links.find((y) => y.node === x.node.id && y.to.frame === f.id)
      return l && "scene" in l.to ? l.to.scene : scene
    })() : (x.kind === "video" || x.kind === "none") ? null : scene
    const i = sid ? f.comp.scenes.findIndex((s) => s.id === sid) : -1
    if (sid && i >= 0) out.push({ id: sceneSel(f.id, sid), kind: "scene", name: `Scene ${i + 1}`, icon: <Rows size={12} aria-hidden /> })
    if (x.kind === "socket") out.push({ id: rowId(f.id, x.socket.key), kind: "title", name: x.socket.label, icon: x.socket.target.kind === "words" ? <Sparkle size={12} aria-hidden /> : <TextT size={12} aria-hidden /> })
    if (x.kind === "asset") {
      const I = assetIcon(x.asset.kind)
      out.push({ id: assetSel(f.id, x.scene, x.asset.key), kind: "part", name: x.asset.name, icon: <I size={12} aria-hidden /> })
    }
    if (x.kind === "fx") {
      const e = effectOf(x.node.fx)
      if (e) out.push({ id: x.node.id, kind: "effect", name: e.name, icon: <e.icon size={12} aria-hidden /> })
    }
    return out
  }, [curFrame, pickedThing, board.links, scene])
  const onCrumb = (c: Crumb) => setSelState(new Set([c.id]))

  /* ---------- Claude: the picked video, aimed at what's picked in it ---------- */
  const chatSel: Sel = useMemo(() => {
    const f = curFrame
    if (!f) return { scene: "" }
    const x = pickedThing
    const first = f.comp.scenes[0].id
    if (x.kind === "socket" && x.socket.target.kind === "text") return { scene: x.socket.target.scene, layer: x.socket.target.layer }
    if (x.kind === "socket" && "scene" in x.socket.target) return { scene: x.socket.target.scene }
    if (x.kind === "asset") return { scene: x.scene, ...(x.asset.layer ? { layer: x.asset.layer } : {}) }
    if (x.kind === "scene") return { scene: f.comp.scenes[x.index]?.id ?? first }
    const s = crumbs.find((c) => c.kind === "scene")
    return { scene: s ? (parseScene(s.id)?.scene ?? first) : first }
  }, [curFrame, pickedThing, crumbs])
  const chatSetComp = useCallback(
    (fn: (c: Comp) => Comp) => {
      const id = curFrame?.id
      if (!id) return
      store.set((b) => {
        const g = b.frames.find((x) => x.id === id)
        return g ? putComp(b, id, fn(g.comp)) : b
      })
    },
    [curFrame?.id, store],
  )
  // what Claude picked (its tools can move the selection) becomes the canvas's pick
  const chatSetSel = useCallback(
    (s: Sel) => {
      const f = curFrame
      if (!f || !s.scene) return
      if (s.layer) {
        const l = f.comp.scenes.find((x) => x.id === s.scene)?.layers.find((y) => y.id === s.layer)
        if (l?.kind === "text") return setSelState(new Set([rowId(f.id, `t:${s.scene}:${s.layer}`)]))
        if (l) return setSelState(new Set([assetSel(f.id, s.scene, `L:${s.layer}`)]))
      }
      if (s.scene !== chatSel.scene) setSelState(new Set([sceneSel(f.id, s.scene)]))
    },
    [curFrame, chatSel.scene],
  )

  /* ---------- the panels' room, kept out of what the camera fits ---------- */
  const dockBox = useRef<HTMLDivElement>(null)
  const [bottom, setBottom] = useState(280)
  useLayoutEffect(() => {
    const el = dockBox.current
    if (!el) return
    const ro = new ResizeObserver(() => setBottom(Math.round(el.getBoundingClientRect().height) + EDGE * 2))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // the properties show only while something's picked (and haven't been put away)
  const leftOn = p.left ?? layout.left
  const setLeft = (on: boolean) => (p.onLeft ? p.onLeft(on) : setLayout({ left: on }))
  const showLeft = leftOn && pickedThing.kind !== "none"
  const insets = useMemo(() => ({ l: showLeft ? SIDE_L + EDGE * 2 : EDGE, r: layout.right ? SIDE_R + EDGE * 2 : EDGE, b: bottom }), [showLeft, layout.right, bottom])

  /* ---------- putting things on the board ---------- */
  const where = (): XY => view.current?.center() ?? { x: 0, y: 0 }
  void where
  /** a video on the board: centred where it's dropped, or (clicked) after the others, in view */
  const putVideo = (comp: Comp, name: string, from: string, at?: XY) => {
    const w = widthFor(comp)
    const spot = at ? { x: Math.round(at.x - w / 2), y: Math.round(at.y - w / aspectOf(comp) / 2) } : placeFor(store.now(), w)
    const f = { ...frameOf(comp, name, spot, from), w }
    store.set((b) => addFrames(b, f))
    setSelState(new Set([f.id]))
    setStacked(null)
    if (!at) requestAnimationFrame(() => view.current?.fit(new Set([f.id])))
    return f.id
  }
  const addTemplate = async (t: Template, at?: XY) => {
    say(`Making “${t.name}” for ${p.product}…`)
    try {
      const { comp, name } = await p.makeTemplate(t)
      putVideo(comp, name, t.id, at)
    } catch (e) {
      say(`“${t.name}” couldn't be made: ${(e as Error).message}`)
    }
  }
  const addMedia = (m: MediaItem, at?: XY) => putVideo(mediaComp(m.url, m.name, m.aspect, sizeForAspect(m.aspect)), m.name, "media", at)

  /** a scene's part changed (on its node, or in its properties): the video changes with it */
  const changeAsset = (frame: string, sceneId: string, key: string, ch: AssetChange) =>
    store.set((b) => {
      const g = b.frames.find((x) => x.id === frame)
      return g ? putComp(b, frame, setAsset(g.comp, sceneId, key, ch)) : b
    })
  const startReplace = (frame: string, sceneId: string, a: Asset) => {
    setReplace({ frame, scene: sceneId, key: a.key, name: a.name })
    setLayout({ drawer: "media" })
  }
  /** media picked: the part waiting for a picture gets it, else it's a new video */
  const useMedia = (m: MediaItem) => {
    if (!replace) return addMedia(m)
    changeAsset(replace.frame, replace.scene, replace.key, { src: m.url, file: m.name, aspect: m.aspect })
    setReplace(null)
    setLayout({ drawer: null })
  }

  /** An effect added to the panel's video: straight onto the picked title when it fits (or onto the whole video, for
      one that goes over all of it), else a layer of its own, ready to link. */
  const addEffect = (fx: Effect, params?: Params) => {
    const f = curFrame
    if (!f) return say("Pick a video first")
    const r = [...sel].map(parseRow).find((x) => x && x.frame === f.id)
    const s = r ? sockets(f).find((x) => x.key === r.key) : undefined
    const b0 = store.now()
    const onto = s && fits(fx, s.target.kind) && !isLocked(b0, s.target) ? s : fx.on === "video" ? sockets(f)[0] : undefined
    let id = ""
    store.set((b) => {
      const made = addNode(b, fx.id, { x: 0, y: 0 }, f.id)
      id = made.id
      let next = made.board
      if (params) next = setParams(next, id, params)
      return onto ? link(next, id, onto.target) : next
    })
    setSelState(new Set([id]))
    if (!onto && s) say(`${fx.name} goes on ${onWords(fx)}`)
  }
  const addPreset = (x: Preset) => {
    const fx = effectOf(x.fx)
    if (fx) addEffect(fx, x.params as Params)
  }
  const saveThePreset = (name: string) => {
    const n = board.nodes.find((x) => sel.has(x.id))
    if (!n) return
    const r = savePreset(store.now(), n.id, name)
    store.set(() => r.board)
    if (r.preset) say(`Saved “${r.preset.name}”`)
  }
  const newTitle = () => {
    const f = curFrame
    if (!f) return say("Pick a video first")
    const sid = scene ?? f.comp.scenes[0].id
    const r = addTitle(f.comp, sid)
    store.set((b) => putComp(b, f.id, r.comp))
    setSelState(new Set([rowId(f.id, `t:${sid}:${r.layer}`)]))
    setLeft(true)
  }
  const newShape = (kind: "rect" | "ellipse") => {
    const f = curFrame
    if (!f) return
    const sid = scene ?? f.comp.scenes[0].id
    const before = new Set(f.comp.scenes.find((s) => s.id === sid)?.layers.map((l) => l.id))
    let made = ""
    store.set((b) => {
      const g = b.frames.find((x) => x.id === f.id)
      if (!g) return b
      const c = addShape(g.comp, sid, kind, p.accent ?? g.comp.brand?.accent ?? "#3d6bff")
      made = c.scenes.find((s) => s.id === sid)?.layers.find((l) => !before.has(l.id))?.id ?? ""
      return putComp(b, f.id, c)
    })
    if (made) setSelState(new Set([assetSel(f.id, sid, `L:${made}`)]))
  }

  const onDrop = (e: DragEvent, at: XY, over: { frame?: string; scene?: string }) => {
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
      const f = over.frame ? store.now().frames.find((x) => x.id === over.frame) : undefined
      if (!fx) return
      if (!f) return say(`Drop ${fx.name} on a video, a scene or a layer`)
      const list = sockets(f).filter((s) => fits(fx, s.target.kind) && (fx.on === "video" ? s.target.kind === "video" : s.target.kind !== "video") && (!over.scene || s.target.kind === "video" || ("scene" in s.target && s.target.scene === over.scene)) && !isLocked(store.now(), s.target))
      if (!list.length) return say(`No ${onWords(fx)} ${over.scene ? "in that scene" : `in ${f.name}`}`)
      let id = ""
      store.set((b) => {
        const made = addNode(b, fx.id, { x: 0, y: 0 }, f.id)
        id = made.id
        return list.reduce((acc, s) => link(acc, id, s.target), made.board)
      })
      setSelState(new Set([id]))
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
    if (!list.length) return say("Only pictures and videos")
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

  /* ---------- a title's face: the font picker ---------- */
  const openFont = (id: string, anchor: DOMRect, value: string) => setFontPick((f) => (f?.id === id ? null : { id, anchor, value }))
  const setFace = (id: string, family: string) => {
    const r = parseRow(id)
    if (!r) return
    store.set((b) => {
      const g = b.frames.find((x) => x.id === r.frame)
      const s = g && sockets(g).find((x) => x.key === r.key)
      return g && s ? putComp(b, g.id, setFamily(g.comp, s.target, family)) : b
    })
  }

  /* ---------- what you do to what's picked ---------- */
  const dup = () => {
    const ids = new Set([...sel].filter((id) => board.frames.some((f) => f.id === id)))
    if (!ids.size) return
    const list = board.frames.filter((f) => ids.has(f.id))
    const right = Math.max(...list.map((f) => f.x + f.w)) - Math.min(...list.map((f) => f.x)) + 120
    const r = duplicate(store.now(), ids, right, 0)
    store.set(() => r.board)
    setSelState(new Set(r.ids))
  }
  const del = () => {
    const ids = new Set([...sel].filter((id) => board.frames.some((f) => f.id === id) || board.nodes.some((n) => n.id === id)))
    if (ids.size) {
      store.set((b) => remove(b, ids))
      return setSelState(new Set())
    }
    // one scene, or one of a scene's own layers (a title, a picture, a shape): out of its video
    const one = sel.size === 1 ? [...sel][0] : null
    const sc = one ? parseScene(one) : null
    if (sc) {
      const f = board.frames.find((x) => x.id === sc.frame)
      if (!f || f.comp.scenes.length < 2) return
      store.set((b) => {
        const g = b.frames.find((x) => x.id === sc.frame)
        return g ? putComp(b, g.id, removeScene(g.comp, sc.scene)) : b
      })
      return setSelState(new Set([sc.frame]))
    }
    const r = one ? parseRow(one) : null
    const a = one ? parseAsset(one) : null
    const at = r && r.key.startsWith("t:") ? { frame: r.frame, scene: r.key.split(":")[1], layer: r.key.split(":")[2] } : a && a.key.startsWith("L:") ? { frame: a.frame, scene: a.scene, layer: a.key.slice(2) } : null
    if (!at) return
    store.set((b) => {
      const g = b.frames.find((x) => x.id === at.frame)
      return g ? putComp(b, g.id, { ...g.comp, scenes: g.comp.scenes.map((s) => (s.id !== at.scene ? s : { ...s, layers: s.layers.filter((l) => l.id !== at.layer) })) }) : b
    })
    setSelState(new Set([sceneSel(at.frame, at.scene)]))
  }
  const combineThese = (ids: string[]) => {
    const b = store.now()
    const list = ids.map((id) => b.frames.find((f) => f.id === id)).filter((f): f is Board["frames"][number] => !!f)
    if (list.length < 2) return say("Pick two videos or more (Shift-click)")
    const comp = combine(list)
    const name = list.length === 2 ? `${list[0].name} + ${list[1].name}` : `${list[0].name} + ${list.length - 1} more`
    const w = widthFor(comp)
    const below = Math.max(...list.map((f) => f.y + heightOf(f))) + 420
    const f = { ...frameOf(comp, name, { x: Math.min(...list.map((x) => x.x)), y: Math.round(below) }, "combined"), w }
    store.set((x) => addFrames(x, f))
    setSelState(new Set([f.id]))
    requestAnimationFrame(() => view.current?.fit(new Set([f.id, ...ids])))
  }
  const selectAll = () => setSelState(new Set(board.frames.map((f) => f.id)))
  const play = () => {
    const f = curFrame
    if (!f) return
    if (!picked) setSelState(new Set([f.id]))
    setHeld((h) => {
      const next = new Set(h)
      if (next.has(f.id)) next.delete(f.id)
      else next.add(f.id)
      return next
    })
  }
  const fitPicked = () => (picked ? view.current?.fit(new Set([picked])) : view.current?.fit())

  /* ---------- keys (and the desktop app's menu) ---------- */
  const ops = useRef({ dup, del, combineThese, selectAll, newTitle, fitPicked })
  ops.current = { dup, del, combineThese, selectAll, newTitle, fitPicked }
  const selRef = useRef(sel)
  selRef.current = sel
  const replaceRef = useRef(replace)
  replaceRef.current = replace
  const drawerRef = useRef(layout.drawer)
  drawerRef.current = layout.drawer
  const leftRef = useRef({ on: leftOn, set: setLeft })
  leftRef.current = { on: leftOn, set: setLeft }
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
      if (mod && key === "e") return run(() => document.getElementById("export-pop")?.showPopover())
      if (mod || e.altKey) return
      if (e.shiftKey && (e.code === "Digit1" || key === "!")) return run(() => view.current?.fit())
      if (e.shiftKey && (e.code === "Digit2" || key === "@")) return run(() => ops.current.fitPicked())
      if (key === "delete" || key === "backspace") return run(() => ops.current.del())
      if (key === "escape") return run(() => (replaceRef.current ? setReplace(null) : drawerRef.current ? setLayout({ drawer: null }) : setSelState(new Set())))
      if (key === "v") return run(() => setTool("select"))
      if (key === "h") return run(() => setTool("hand"))
      if (key === "e") return run(() => setLayout({ drawer: drawerRef.current === "effects" ? null : "effects" }))
      if (key === "t") return run(() => ops.current.newTitle())
      if (key === "[") return run(() => leftRef.current.set(!leftRef.current.on))
      if (key === "]") return run(() => setLayoutState((l) => (setLayout({ right: !l.right }), l)))
      if (key.startsWith("arrow")) {
        const ids = new Set([...selRef.current].filter((id) => store.now().frames.some((f) => f.id === id)))
        if (!ids.size) return
        const step = e.shiftKey ? 10 : 1
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0
        run(() => store.set((b) => ({ ...b, frames: b.frames.map((f) => (ids.has(f.id) ? { ...f, x: f.x + dx, y: f.y + dy } : f)) })))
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
              ["Fit what's picked", "⇧2", () => fitPicked()],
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
              store.set((b) => arrange(b, b.frames.slice().sort((x, y) => x.y - y.y || x.x - y.x).map((f) => f.id), 160))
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

  // a prompt from Home waiting for this canvas's video: the chat comes out to take it
  useEffect(() => {
    if (promptWaiting()) setLayout({ right: true })
  }, [curFrame?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Claude's chat open, ready to type into */
  const editWithAI = () => {
    setLayout({ right: true })
    setTimeout(() => document.querySelector<HTMLTextAreaElement>(".cc-form textarea")?.focus(), layout.right ? 0 : 320)
  }

  const reopen = (side: "left" | "right", label: string, icon: ReactNode) => (
    <button type="button" className={`cv-reopen cv-reopen-${side}`} onClick={() => (side === "left" ? setLeft(true) : setLayout({ right: true }))} aria-label={`Show ${label}`} title={`Show ${label} (${side === "left" ? "[" : "]"})`}>
      {icon}
      <span>{label}</span>
    </button>
  )

  return (
    <div className="cv-body" style={{ "--cv-l": `${insets.l}px`, "--cv-r": `${insets.r}px` } as CSSProperties} data-left={leftOn || undefined} data-right={layout.right || undefined}>
      <main aria-label="Canvas" className="cv-stage">
        <BoardView
          ref={view}
          store={store}
          sel={sel}
          setSel={setSel}
          tool={tool}
          active={store.active}
          unfold={picked}
          fanned={fanned}
          scene={fanned ? scene : null}
          playAll={layout.playAll}
          held={held}
          insets={insets}
          product={p.product}
          accent={p.accent}
          still={p.still}
          linkFor={p.linkFor}
          stills={p.stills}
          players={players}
          linking={linking || !!dragFx}
          onToggleFan={(id) => setStacked((s) => (s === id ? null : id))}
          onAsset={changeAsset}
          onReplace={startReplace}
          onUnlink={(l) => store.set((b) => unlink(b, l.id))}
          fontPreview={fontPreview}
          onFont={openFont}
          onDrop={onDrop}
          onZoom={setZoom}
          say={say}
        />
      </main>
      <aside className="cv-side cv-left" data-open={showLeft || undefined} aria-hidden={!showLeft}>
        {pickedThing.kind !== "none" && <Properties store={store} picked={pickedThing} crumbs={crumbs} onCrumb={onCrumb} setSel={setSel} accent={p.accent} onAddEffect={() => setLayout({ drawer: "effects" })} onReplace={startReplace} onCombine={combineThese} onFly={(ids) => (setSelState(ids), view.current?.fit(ids))} onFont={openFont} fontPreview={fontPreview} onClose={() => setLeft(false)} say={say} />}
      </aside>
      {!leftOn && pickedThing.kind !== "none" && reopen("left", "Properties", <SlidersHorizontal size={14} aria-hidden />)}
      <aside className="cv-side cv-right" data-open={layout.right || undefined} aria-hidden={!layout.right}>
        <CanvasChat comp={curFrame?.comp ?? null} frame={curFrame?.id} setComp={chatSetComp} sel={chatSel} setSel={chatSetSel} crumbs={crumbs} onCrumb={onCrumb} onClose={() => setLayout({ right: false })} />
      </aside>
      {!layout.right && reopen("right", "Claude", <AiChat size={14} aria-hidden />)}
      <div ref={dockBox} className="cv-bottom">
        <BottomPanel
          store={store}
          frame={curFrame}
          sel={sel}
          setSel={setSel}
          scene={scene}
          tool={tool}
          setTool={setTool}
          drawer={layout.drawer}
          setDrawer={(drawer) => setLayout({ drawer })}
          held={!!curFrame && held.has(curFrame.id)}
          onPlay={play}
          playAll={layout.playAll}
          setPlayAll={(playAll) => setLayout({ playAll })}
          players={players}
          product={p.product}
          accent={p.accent}
          replacing={replace?.name ?? null}
          onCancelReplace={() => setReplace(null)}
          onTemplate={(t) => void addTemplate(t)}
          onBlank={() => putVideo(p.blank(), "Blank video", "blank")}
          onArtist={p.onArtist}
          onEditWithAI={editWithAI}
          onMedia={useMedia}
          onFit={fitPicked}
          onAddTitle={newTitle}
          onAddShape={newShape}
          onAddEffect={(fx) => addEffect(fx)}
          onPreset={addPreset}
          onSavePreset={saveThePreset}
          onDragFx={setDragFx}
          dragFx={dragFx}
          onLinking={setLinking}
          say={say}
        />
      </div>
      {fontPick && (
        <FontPicker
          key={fontPick.id}
          anchor={fontPick.anchor}
          value={fontPick.value}
          onPreview={(family) => setFontPreview(family ? { id: fontPick.id, family } : null)}
          onPick={(family) => setFace(fontPick.id, family)}
          onClose={() => setFontPick(null)}
        />
      )}
      {p.bar && createPortal(tools, p.bar)}
    </div>
  )
}
