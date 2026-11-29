// The canvas's left panel: what's picked, and only what can be changed about it, in compact rows. At its top, where
// it is (the video, the scene, the part: each a step back up). A title: its words, its font (the font picker), weight,
// size, colour, alignment, where it sits, how it comes in, its switches and effects. A generated film's words: their
// words, font, way in, switches, effects. A scene: how long it plays and the cut into it. A part of a scene: the
// picture, the colour or the choice it is, where it sits. A video: its name and the effects over all of it. An effect:
// its picture, presets, settings and what it's on. Several videos: combine them. With nothing picked there's no panel.
// Its groups are sections: a rail of their marks down its left, one open at a time (the one you opened last, when the
// next thing picked has it too), the way a media tool's side panel shows one library at a time.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowLeft, BookmarkSimple, CaretDown, Check, Cube, CursorText, Eye, EyeSlash, Image as ImageIcon, Layout, Link as LinkMark, Lock, MagicWand, Mask, Palette, Plus, Scissors, SlidersHorizontal, Sparkle, SquaresFour, Stack, TextAlignCenter, TextAlignLeft, TextAlignRight, TextT, Timer, Trash, Unlock, X, type Icon } from "../icons"
import { Tip } from "../ui"
import { ColorField, SliderField, field } from "../controls"
import { TitleAnimFields } from "../studio/Motion"
import { FxFields, type Focus, type SceneFx } from "../studio/fx"
import { total, type Comp, type Enter, type TextEnter } from "../studio/comp"
import { fontOf, fontStack, roleFace } from "../studio/fonts"
import type { TextAnim } from "../studio/textanim"
import { editText, effectOf, fits, sectionOf, summary, EFFECTS, type AmountParams, type BCParams, type DriftParams, type EchoParams, type EntranceParams, type FillParams, type FocusParams, type FpsParams, type HSParams, type OutParams, type Params, type ScaleParams, type StrokeParams, type WordsParams } from "./effects"
import { EffectPreview } from "./previews"
import { assetOf, setAsset, type Asset } from "./assets"
import { keyOf, rowId, sockets, type Board, type BoardFrame, type FxNode, type Link, type Socket } from "./model"
import { deletePreset, editFrame, isLocked, linksInto, putComp, remove, setLocked, setOff, setParams, setRowLock, unlink } from "./ops"
import { cutOf, cutsFor, lengthOf, removeScene, setCut, setLength, setWordsWay, WORD_WAYS, wordsWayOf } from "./scenes"
import { familyOf, setSwitches, setType, setWords, titleOf } from "./titles"
import type { Crumb } from "./CanvasChat"
import type { BoardStore } from "./store"

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

export type Picked =
  | { kind: "fx"; node: FxNode }
  | { kind: "socket"; frame: BoardFrame; socket: Socket }
  | { kind: "scene"; frame: BoardFrame; index: number }
  | { kind: "asset"; frame: BoardFrame; scene: string; index: number; asset: Asset }
  | { kind: "video"; frame: BoardFrame }
  | { kind: "many"; frames: BoardFrame[] }
  | { kind: "none" }

type Props = {
  store: BoardStore
  picked: Picked
  crumbs: Crumb[]
  onCrumb: (c: Crumb) => void
  setSel: (s: Set<string>) => void
  accent?: string
  /** Effects, opened to add one to what's picked */
  onAddEffect: () => void
  /** a picture to replace: Media opens to pick one */
  onReplace: (frame: string, scene: string, a: Asset) => void
  onCombine: (ids: string[]) => void
  onFly: (ids: Set<string>) => void
  /** the font picker, for a title (its selection id), under what opened it */
  onFont: (id: string, anchor: DOMRect, value: string) => void
  /** a face being tried in the font picker */
  fontPreview: { id: string; family: string } | null
  onClose: () => void
  say: (s: string) => void
}

/** each section's mark on the rail */
const MARK: Record<string, Icon> = { Text: CursorText, Type: TextT, Layout, "Comes in": Sparkle, Effects: MagicWand, Colour: Palette, Length: Timer, "Cut in": Scissors, Presets: BookmarkSimple, Settings: SlidersHorizontal, On: LinkMark, Combine: Stack, Picture: ImageIcon }
/** the sections the panel's groups are, and the one that's open */
const Sections = createContext<{ open: string | null; see: (title: string) => void } | null>(null)
const OPEN_KEY = "anim-engine:props-open"

export function Properties(p: Props) {
  const x = p.picked
  const key = x.kind === "fx" ? x.node.id : x.kind === "socket" ? x.socket.key : x.kind === "scene" ? `${x.frame.id}-${x.index}` : x.kind === "asset" ? `${x.scene}-${x.asset.key}` : x.kind === "video" ? x.frame.id : x.kind
  // the groups say who they are as they're drawn; the rail lists them, and only the open one is drawn in full
  const [titles, setTitles] = useState<string[]>([])
  const seen = useRef<{ key: string; list: string[] }>({ key: "", list: [] })
  const see = useCallback(
    (t: string) => {
      if (seen.current.key !== key) seen.current = { key, list: [] }
      if (seen.current.list.includes(t)) return
      seen.current.list = [...seen.current.list, t]
      setTitles(seen.current.list)
    },
    [key],
  )
  const [want, setWant] = useState<string | null>(() => {
    try {
      return localStorage.getItem(OPEN_KEY)
    } catch {
      return null
    }
  })
  const list = seen.current.key === key ? titles : []
  const open = want && list.includes(want) ? want : (list[0] ?? null)
  const pick = (t: string) => {
    setWant(t)
    try {
      localStorage.setItem(OPEN_KEY, t)
    } catch {
      // a private window: the panel opens on its first section next time
    }
  }
  const ctx = useMemo(() => ({ open, see }), [open, see])
  // its head: what it's in (each a step back up), then what it is; a video's name is typed into right there
  const last = p.crumbs[p.crumbs.length - 1]
  const trail = x.kind === "video" || x.kind === "many" ? [] : p.crumbs.slice(0, -1)
  const meta = x.kind === "video" ? `${clock(total(x.frame.comp))} · ${x.frame.comp.scenes.length} ${x.frame.comp.scenes.length === 1 ? "scene" : "scenes"}` : x.kind === "many" ? clock(x.frames.reduce((a, f) => a + total(f.comp), 0)) : null
  return (
    <section className="ins" aria-label="Properties">
      <header className="ins-top">
        <div className="ins-head">
          {(trail.length > 0 || meta) && (
            <nav className="ins-trail" aria-label="Where it is">
              {meta && <span className="ins-meta">{meta}</span>}
              {trail.map((c, i) => (
                <span key={c.id} className="ins-step">
                  {i > 0 && <span className="ins-sep">/</span>}
                  <button type="button" onClick={() => p.onCrumb(c)}>
                    <span className="truncate">{c.name}</span>
                  </button>
                </span>
              ))}
            </nav>
          )}
          <div className="ins-title" key={key}>
            {x.kind === "video" ? <VideoName f={x.frame} store={p.store} /> : x.kind === "many" ? <span className="truncate">{x.frames.length} videos</span> : last ? (
              <>
                {last.icon}
                <span className="truncate">{last.name}</span>
              </>
            ) : null}
          </div>
        </div>
        <button type="button" className="ins-icon" aria-label="Hide" title="Hide  [" onClick={p.onClose}>
          <ArrowLeft size={14} aria-hidden />
        </button>
      </header>
      <div className="ins-split">
        {list.length > 1 && (
          <nav className="ins-rail" aria-label="Sections">
            {list.map((t) => {
              const I = MARK[t] ?? SquaresFour
              return (
                <Tip key={t} label={t} side="right">
                  <button type="button" className="ins-rail-b" aria-label={t} aria-pressed={open === t} onClick={() => pick(t)}>
                    <I size={17} aria-hidden />
                  </button>
                </Tip>
              )
            })}
          </nav>
        )}
        <Sections.Provider value={ctx}>
          <div className="ins-body bd-scroll scroll-thin" key={key}>
            {x.kind === "fx" ? <FxProps n={x.node} {...p} /> : x.kind === "socket" ? <TitleProps f={x.frame} s={x.socket} {...p} /> : x.kind === "scene" ? <SceneProps f={x.frame} i={x.index} {...p} /> : x.kind === "asset" ? <AssetProps f={x.frame} scene={x.scene} a={x.asset} {...p} /> : x.kind === "video" ? <VideoProps f={x.frame} {...p} /> : x.kind === "many" ? <ManyProps frames={x.frames} {...p} /> : null}
          </div>
        </Sections.Provider>
      </div>
    </section>
  )
}

/* ---------------- the pieces ---------------- */

/** a group of settings, under its name: a section of the panel, drawn while it's the open one */
function Group({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  const s = useContext(Sections)
  useLayoutEffect(() => {
    if (title) s?.see(title)
  }, [title, s?.see]) // eslint-disable-line react-hooks/exhaustive-deps
  if (s && title && s.open !== title) return null
  return (
    <section className="ins-g" key={title}>
      {(title || aside) && (
        <h3 className="ins-g-h">
          <span>{title}</span>
          {aside}
        </h3>
      )}
      {children}
    </section>
  )
}
/** a setting: its name on the left, the control on the right */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ins-row">
      <span className="ins-row-l">{label}</span>
      <div className="ins-row-c">{children}</div>
    </div>
  )
}
/** a few choices side by side, the picked one raised */
function Seg<T extends string>({ value, options, onPick, label }: { value: T; options: { id: T; name?: string; icon?: ReactNode }[]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="ins-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => onPick(o.id)} aria-label={o.name ?? o.id}>
          {o.icon ?? o.name}
        </button>
      ))}
    </div>
  )
}
/** more choices, wrapping */
function Chips<T extends string>({ value, options, onPick, label }: { value: T; options: { id: T; name: string; icon?: ReactNode }[]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="ins-chips" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => onPick(o.id)}>
          {o.icon}
          {o.name}
        </button>
      ))}
    </div>
  )
}
/** colours as swatches, the scene's own (A), and any other */
function Swatches({ value, colors, onPick, label, auto }: { value: string; colors: string[]; onPick: (c: string) => void; label: string; auto?: boolean }) {
  return (
    <div className="ins-sw" role="radiogroup" aria-label={label}>
      {auto && (
        <button type="button" role="radio" aria-checked={value === ""} className="ins-sw-auto" title="Fits the scene" onClick={() => onPick("")}>
          A
        </button>
      )}
      {colors.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value.toLowerCase() === c.toLowerCase()} title={c.toUpperCase()} style={{ "--c": c } as CSSProperties} onClick={() => onPick(c)} />
      ))}
      <label className="ins-sw-any" title="Any colour">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#888888"} onChange={(e) => onPick(e.target.value)} aria-label={`${label}: any colour`} />
      </label>
    </div>
  )
}
/** where it sits in the frame: nine places */
function Place({ x, y, onPick }: { x: number; y: number; onPick: (x: number, y: number) => void }) {
  const at = [0.18, 0.5, 0.82]
  const near = (v: number) => at.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), at[0])
  return (
    <div className="ins-place" role="radiogroup" aria-label="Where it sits">
      {at.flatMap((py) =>
        at.map((px) => (
          <button key={`${px}-${py}`} type="button" role="radio" aria-checked={near(x) === px && near(y) === py} aria-label={`${py < 0.4 ? "Top" : py > 0.6 ? "Bottom" : "Middle"} ${px < 0.4 ? "left" : px > 0.6 ? "right" : "centre"}`} onClick={() => onPick(px, py)}>
            <i />
          </button>
        )),
      )}
    </div>
  )
}
/** an on/off as an icon, its name in its tooltip */
function Flip({ label, on, set, icon, disabled }: { label: string; on: boolean; set: (v: boolean) => void; icon: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className="ins-flip" aria-label={label} title={label} aria-pressed={on} disabled={disabled} onClick={() => set(!on)}>
      {icon}
    </button>
  )
}
/** a plain on/off with its name */
function Switch({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="ins-switch">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} />
      <i aria-hidden />
    </label>
  )
}
function Words({ value, onCommit, label, disabled }: { value: string; onCommit: (v: string) => void; label: string; disabled?: boolean }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const commit = () => draft.trim() && draft !== value && onCommit(draft)
  return (
    <textarea
      value={draft}
      disabled={disabled}
      rows={Math.min(4, Math.max(1, Math.ceil(draft.length / 28)))}
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault()
          commit()
          ;(e.target as HTMLTextAreaElement).blur()
        }
        if (e.key === "Escape") {
          setDraft(value)
          ;(e.target as HTMLTextAreaElement).blur()
        }
      }}
      className={`${field} ins-words`}
    />
  )
}
/** the face a title is in, set in itself: opens the font picker */
function FontButton({ face, onOpen, disabled }: { face: string; onOpen: (r: DOMRect) => void; disabled?: boolean }) {
  return (
    <button type="button" className="ins-font" disabled={disabled} onClick={(e) => onOpen(e.currentTarget.getBoundingClientRect())} aria-label={`Font: ${face}`}>
      <span style={{ fontFamily: fontStack(face) }}>{face}</span>
      <CaretDown size={12} aria-hidden />
    </button>
  )
}
const WEIGHT_NAMES: Record<number, string> = { 100: "Thin", 200: "Extralight", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extrabold", 900: "Black" }
function Weight({ face, value, onPick, disabled }: { face: string; value: number; onPick: (w: number) => void; disabled?: boolean }) {
  const list = fontOf(face)?.weights ?? [300, 400, 500, 600, 700, 800, 900]
  const near = list.reduce((a, w) => (Math.abs(w - value) < Math.abs(a - value) ? w : a), list[0])
  return (
    <span className="ins-select">
      <select value={near} disabled={disabled || list.length < 2} onChange={(e) => onPick(Number(e.target.value))} aria-label="Weight" style={{ fontFamily: fontStack(face), fontWeight: near }}>
        {list.map((w) => (
          <option key={w} value={w}>
            {WEIGHT_NAMES[w]}
          </option>
        ))}
      </select>
      <CaretDown size={12} aria-hidden />
    </span>
  )
}
/** the effects on something, each its name and what it's at, on or off, and off it */
function EffectList({ board, list, onUnlink, onAdd, store, disabled }: { board: Board; list: Link[]; onUnlink: (l: Link) => void; onAdd: () => void; store: BoardStore; disabled?: boolean }) {
  return (
    <div className="ins-fxs">
      {list.map((l) => {
        const n = board.nodes.find((x) => x.id === l.node)
        const e = n && effectOf(n.fx)
        if (!n || !e) return null
        return (
          <div key={l.id} className="ins-fx" style={{ "--k": sectionOf(e.section).color } as CSSProperties} data-off={n.off || undefined}>
            <e.icon size={14} aria-hidden className="ins-fx-g" />
            <span className="ins-fx-n">{e.name}</span>
            <span className="ins-fx-s">{summary(e, n.params as Params)}</span>
            <button type="button" className="ins-icon" aria-label={n.off ? `Turn ${e.name} on` : `Turn ${e.name} off`} title={n.off ? "Turn on" : "Turn off"} onClick={() => store.set((x) => setOff(x, n.id, !n.off))}>
              {n.off ? <EyeSlash size={13} aria-hidden /> : <Eye size={13} aria-hidden />}
            </button>
            <button type="button" className="ins-icon" aria-label={`Take ${e.name} off`} title="Remove" onClick={() => onUnlink(l)}>
              <X size={12} aria-hidden />
            </button>
          </div>
        )
      })}
      <button type="button" className="ins-add" disabled={disabled} onClick={onAdd}>
        <Plus size={13} aria-hidden />
        Add effect
      </button>
    </div>
  )
}

/* ---------------- a title ---------------- */

const ENTERS: { id: TextEnter; name: string }[] = [
  { id: "rise", name: "Rise" },
  { id: "fade", name: "Fade" },
  { id: "scale", name: "Grow" },
  { id: "blur", name: "Focus" },
  { id: "words", name: "Word by word" },
  { id: "letters", name: "Letters" },
  { id: "type", name: "Typed" },
  { id: "mask", name: "Lines rise" },
  { id: "settle", name: "Settle" },
  { id: "none", name: "None" },
]
const palette = (accent?: string) => ["#fafafa", "#0e0e10", ...(accent ? [accent] : []), "#ff6fae", "#f5b334", "#2fb383"]

function TitleProps(props: { f: BoardFrame; s: Socket } & Props) {
  const { f, s, store, onAddEffect, accent, onFont, fontPreview } = props
  const b = store.board
  const t = s.target
  const state = titleOf(f.comp, t)
  const locked = isLocked(b, t)
  const links = linksInto(b, t)
  const edit = (fn: (c: Comp) => Comp) =>
    store.set((x) => {
      const g = x.frames.find((y) => y.id === f.id)
      return g ? putComp(x, f.id, fn(g.comp)) : x
    })
  if (t.kind === "video") return <VideoProps {...props} />
  if (!state) return null
  const l = state.layer
  const id = rowId(f.id, s.key)
  const own = familyOf(f.comp, t) ?? (l ? roleFace(l.font, f.comp.brand) : "Geist")
  const face = fontPreview?.id === id ? fontPreview.family : own
  const switches = (
    <span className="ins-flips">
      <Flip label="3D" icon={<Cube size={14} aria-hidden />} on={state.depth} disabled={locked} set={(depth) => edit((c) => setSwitches(c, t, { depth }))} />
      <Flip label="Plate" icon={<Mask size={14} aria-hidden />} on={state.plate} disabled={locked} set={(plate) => edit((c) => setSwitches(c, t, { plate }))} />
      <Flip label={state.hidden ? "Hidden" : "Shown"} icon={state.hidden ? <EyeSlash size={14} aria-hidden /> : <Eye size={14} aria-hidden />} on={state.hidden} disabled={locked} set={(hidden) => edit((c) => setSwitches(c, t, { hidden }))} />
      <Flip label={locked ? "Locked" : "Lock"} icon={locked ? <Lock size={14} aria-hidden /> : <Unlock size={14} aria-hidden />} on={locked} set={(v) => store.set((x) => setRowLock(x, t, v))} />
    </span>
  )
  return (
    <>
      <Group title="Text" aside={switches}>
        <Words value={state.words} label="Its words" disabled={locked} onCommit={(v) => edit((c) => setWords(c, t, v))} />
      </Group>
      <Group title="Type">
        <fieldset disabled={locked} className="ins-fields">
          <Row label="Font">
            <FontButton face={face} disabled={locked} onOpen={(r) => onFont(id, r, own)} />
          </Row>
          {l && (
            <>
              <Row label="Weight">
                <Weight face={face} value={l.weight} disabled={locked} onPick={(weight) => edit((c) => setType(c, t, { weight }))} />
              </Row>
              <SliderField id={`${s.key}-size`} label="Size" value={Math.round(l.size * 10) / 10} min={1} max={16} step={0.1} set={(size) => edit((c) => setType(c, t, { size }))} />
              <Row label="Colour">
                <Swatches label="Colour" value={l.color} auto colors={palette(accent)} onPick={(color) => edit((c) => setType(c, t, { color }))} />
              </Row>
              <Row label="Align">
                <Seg
                  label="Alignment"
                  value={l.align}
                  options={[
                    { id: "left", name: "Left", icon: <TextAlignLeft size={14} aria-hidden /> },
                    { id: "center", name: "Centre", icon: <TextAlignCenter size={14} aria-hidden /> },
                    { id: "right", name: "Right", icon: <TextAlignRight size={14} aria-hidden /> },
                  ]}
                  onPick={(align) => edit((c) => setType(c, t, { align }))}
                />
              </Row>
            </>
          )}
        </fieldset>
      </Group>
      {l && (
        <Group title="Layout">
          <fieldset disabled={locked} className="ins-fields ins-layout">
            <Place x={l.box.x} y={l.box.y} onPick={(x, y) => edit((c) => editText(c, t, (y2) => ({ ...y2, box: { ...y2.box, x, y } })))} />
            <div className="min-w-0 flex-1">
              <SliderField id={`${s.key}-w`} label="Width" value={Math.round(l.box.w * 100)} min={15} max={100} step={1} unit="%" set={(v) => edit((c) => editText(c, t, (y2) => ({ ...y2, box: { ...y2.box, w: v / 100 } })))} />
            </div>
          </fieldset>
        </Group>
      )}
      <Group title="Comes in">
        {l ? (
          <fieldset disabled={locked} className="ins-fields">
            <Chips label="How it comes in" value={l.enter} options={ENTERS} onPick={(enter) => edit((c) => editText(c, t, (y2) => ({ ...y2, enter })))} />
            <SliderField id={`${s.key}-at`} label="At" value={l.entry?.at ?? 0.25} min={0} max={4} step={0.05} unit="s" set={(at) => edit((c) => editText(c, t, (y2) => ({ ...y2, entry: { at, dur: y2.entry?.dur ?? 0.9 } })))} />
          </fieldset>
        ) : (
          <Chips label="How the words come in" value={wordsWayOf(f.comp, t.scene)} options={WORD_WAYS} onPick={(v) => edit((c) => setWordsWay(c, t.kind === "words" ? t.scene : "", v))} />
        )}
      </Group>
      <Group title="Effects">
        <EffectList board={b} list={links} store={store} disabled={locked} onUnlink={(lk) => store.set((x) => unlink(x, lk.id))} onAdd={onAddEffect} />
      </Group>
    </>
  )
}

/* ---------------- a part of a scene ---------------- */

const TONE_CSS: Record<string, string> = { field: "linear-gradient(135deg, #7c9cff, #3d6bff)", dark: "#0e0e10", light: "#ececee", white: "#ffffff" }

function AssetProps({ f, scene, a, store, onReplace, accent, setSel }: { f: BoardFrame; scene: string; a: Asset } & Props) {
  const change = (ch: Parameters<typeof setAsset>[3]) =>
    store.set((x) => {
      const g = x.frames.find((y) => y.id === f.id)
      return g ? putComp(x, f.id, setAsset(g.comp, scene, a.key, ch)) : x
    })
  const live = assetOf(f.comp, scene, a.key) ?? a
  const layer = live.layer ? f.comp.scenes.find((s) => s.id === scene)?.layers.find((l) => l.id === live.layer) : undefined
  const box = layer && "box" in layer ? layer.box : null
  const setLayer = (fn: (l: NonNullable<typeof layer>) => NonNullable<typeof layer>) =>
    store.set((x) => {
      const g = x.frames.find((y) => y.id === f.id)
      return g ? putComp(x, f.id, { ...g.comp, scenes: g.comp.scenes.map((s) => (s.id !== scene ? s : { ...s, layers: s.layers.map((l) => (l.id === live.layer ? fn(l) : l)) })) }) : x
    })
  const pic = live.kind === "picture" || live.kind === "screen" || live.kind === "logo" || (live.kind === "device" && !!live.src) || (live.kind === "component" && !!live.src) || (live.kind === "ground" && !!live.src)
  return (
    <>
      {pic && (
        <Group title={live.name}>
          <button type="button" className="ins-pic" onClick={() => onReplace(f.id, scene, live)} aria-label={`Replace ${live.name}`}>
            {live.src ? <img src={live.src} alt="" /> : <span>{live.value}</span>}
            <span className="ins-pic-do">
              <ImageIcon size={13} aria-hidden />
              Replace
            </span>
          </button>
        </Group>
      )}
      {(live.kind === "text" || live.kind === "label") && (
        <Group title="Text">
          <Words value={live.value} label={live.name} onCommit={(text) => change({ text })} />
        </Group>
      )}
      {(live.kind === "shape" || live.kind === "cursor" || (live.kind === "ground" && !live.options)) && (
        <Group title="Colour">
          <Swatches label="Colour" value={live.color ?? ""} colors={palette(accent)} onPick={(color) => color && change({ color })} />
        </Group>
      )}
      {live.options && live.options.length > 0 && (
        <Group title={live.kind === "ground" ? "Ground" : live.kind === "device" ? "Device" : live.name}>
          <Chips label={live.name} value={live.pick ?? ""} options={live.options.map((o) => ({ id: o.id, name: o.name, ...(live.kind === "ground" ? { icon: <i className="ins-tone" style={{ background: TONE_CSS[o.id] ?? "#888" }} /> } : {}) }))} onPick={(pick) => change({ pick })} />
        </Group>
      )}
      {live.items && live.items.length > 0 && !live.src && <Items a={live} onCommit={(items) => change({ items })} />}
      {box && layer && (
        <Group title="Layout">
          <div className="ins-fields ins-layout">
            <Place x={box.x} y={box.y} onPick={(x, y) => setLayer((l) => ("box" in l ? ({ ...l, box: { ...l.box, x, y } } as typeof l) : l))} />
            <div className="min-w-0 flex-1">
              <SliderField id={`${a.key}-w`} label="Size" value={Math.round(box.w * 100)} min={5} max={100} step={1} unit="%" set={(v) => setLayer((l) => ("box" in l ? ({ ...l, box: { ...l.box, w: v / 100 } } as typeof l) : l))} />
            </div>
          </div>
        </Group>
      )}
      {layer && (
        <Group>
          <button
            type="button"
            className="ins-quiet"
            onClick={() => {
              store.set((x) => {
                const g = x.frames.find((y) => y.id === f.id)
                return g ? putComp(x, f.id, { ...g.comp, scenes: g.comp.scenes.map((s) => (s.id !== scene ? s : { ...s, layers: s.layers.filter((l) => l.id !== layer.id) })) }) : x
              })
              setSel(new Set())
            }}
          >
            <Trash size={13} aria-hidden />
            Delete
          </button>
        </Group>
      )}
    </>
  )
}

function Items({ a, onCommit }: { a: Asset; onCommit: (items: string[]) => void }) {
  const [draft, setDraft] = useState(a.items ?? [])
  useEffect(() => setDraft(a.items ?? []), [(a.items ?? []).join("\u0000")]) // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => draft.join("\u0000") !== (a.items ?? []).join("\u0000") && onCommit(draft)
  return (
    <Group title={a.name}>
      <div className="ins-items">
        {draft.map((v, k) => {
          const kv = v.includes("=") && !v.startsWith("=")
          return (
            <label key={k} className="ins-item">
              <span>{kv ? v.slice(0, v.indexOf("=")) : k + 1}</span>
              <input
                value={kv ? v.slice(v.indexOf("=") + 1) : v}
                onChange={(e) => setDraft((d) => d.map((x, j) => (j !== k ? x : kv ? `${x.slice(0, x.indexOf("="))}=${e.target.value}` : e.target.value)))}
                onBlur={commit}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur()
                }}
                className={field}
              />
            </label>
          )
        })}
      </div>
    </Group>
  )
}

/* ---------------- a scene ---------------- */

function SceneProps({ f, i, store, setSel }: { f: BoardFrame; i: number } & Props) {
  const sc = f.comp.scenes[i]
  if (!sc) return null
  const edit = (fn: (c: Comp) => Comp) =>
    store.set((x) => {
      const g = x.frames.find((y) => y.id === f.id)
      return g ? putComp(x, f.id, fn(g.comp)) : x
    })
  const cuts = cutsFor(f.comp, sc.id)
  return (
    <>
      <Group title="Length" aside={<span className="ins-meta">{clock(total(f.comp))} in all</span>}>
        <SliderField id={`${sc.id}-len`} label="Plays for" value={Math.round(lengthOf(f.comp, sc.id) * 10) / 10} min={1} max={12} step={0.1} unit="s" set={(v) => edit((c) => setLength(c, sc.id, v))} />
      </Group>
      {i > 0 && (
        <Group title="Cut in">
          <Chips label="The cut into it" value={cutOf(f.comp, sc.id)} options={cuts.map((c) => ({ id: c.id, name: c.name }))} onPick={(v) => edit((c) => setCut(c, sc.id, v))} />
        </Group>
      )}
      {f.comp.scenes.length > 1 && (
        <Group>
          <button
            type="button"
            className="ins-quiet"
            onClick={() => {
              edit((c) => removeScene(c, sc.id))
              setSel(new Set([f.id]))
            }}
          >
            <Trash size={13} aria-hidden />
            Delete scene
          </button>
        </Group>
      )}
    </>
  )
}

/* ---------------- a video ---------------- */

/** a video's name, typed into where it's shown */
function VideoName({ f, store }: { f: BoardFrame; store: BoardStore }) {
  const [name, setName] = useState(f.name)
  useEffect(() => setName(f.name), [f.name])
  const commit = () => {
    const n = name.trim()
    if (n && n !== f.name) store.set((x) => editFrame(x, f.id, (y) => ({ ...y, name: n })))
    else setName(f.name)
  }
  return <input value={name} aria-label="Name" onChange={(e) => setName(e.target.value)} onBlur={commit} onKeyDown={(e) => (e.stopPropagation(), e.key === "Enter" && (e.target as HTMLInputElement).blur())} className="ins-name" spellCheck={false} />
}

function VideoProps({ f, store, onAddEffect }: { f: BoardFrame } & Props) {
  const b = store.board
  const video = sockets(f)[0]
  return (
    <Group title="Effects">
      <EffectList board={b} list={linksInto(b, video.target)} store={store} onUnlink={(l) => store.set((x) => unlink(x, l.id))} onAdd={onAddEffect} />
    </Group>
  )
}

function ManyProps({ frames, onCombine }: { frames: BoardFrame[] } & Props) {
  const order = useMemo(() => [...frames].sort((a, b) => a.x - b.x || a.y - b.y), [frames])
  return (
    <Group title="Combine">
      <ol className="ins-order">
        {order.map((f, i) => (
          <li key={f.id}>
            <span className="ins-order-i">{i + 1}</span>
            <span className="truncate">{f.name}</span>
            <span className="ins-meta ml-auto">{clock(total(f.comp))}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => onCombine(order.map((f) => f.id))} className="ins-main">
        Combine into one
        <kbd>⌘J</kbd>
      </button>
    </Group>
  )
}

/* ---------------- an effect ---------------- */

function FxProps({ n, store, setSel, onFly }: { n: FxNode } & Props) {
  const b = store.board
  const e = effectOf(n.fx)!
  const sec = sectionOf(e.section)
  const params = n.params as Params
  const put = (next: Params) => store.set((x) => setParams(x, n.id, next))
  const links = b.links.filter((l) => l.node === n.id)
  const saved = (b.presets ?? []).filter((x) => x.fx === n.fx)
  const named = [...(e.presets ?? []).map((x) => ({ ...x, id: "" })), ...saved.map((x) => ({ name: x.name, params: x.params as Params, id: x.id }))]
  const same = (a: unknown, c: unknown) => JSON.stringify(a) === JSON.stringify(c)
  return (
    <>
      <Group>
        <div className="ins-fxhero" style={{ "--k": sec.color } as CSSProperties}>
          <div className="ins-fxhero-shot">
            <EffectPreview e={e} params={params} big />
          </div>
          <div className="ins-fxhero-t">
            <p>{e.name}</p>
            <span style={{ color: sec.color }}>{sec.name}</span>
            <span className="ins-flips">
              <Flip label={n.off ? "Off" : "On"} icon={n.off ? <EyeSlash size={14} aria-hidden /> : <Eye size={14} aria-hidden />} on={!!n.off} disabled={n.locked} set={(off) => store.set((x) => setOff(x, n.id, off))} />
              <Flip label={n.locked ? "Locked" : "Lock"} icon={n.locked ? <Lock size={14} aria-hidden /> : <Unlock size={14} aria-hidden />} on={!!n.locked} set={(v) => store.set((x) => setLocked(x, n.id, v))} />
              <Flip
                label="Delete"
                icon={<Trash size={14} aria-hidden />}
                on={false}
                disabled={n.locked}
                set={() => {
                  store.set((x) => remove(x, new Set([n.id])))
                  setSel(new Set())
                }}
              />
            </span>
          </div>
        </div>
      </Group>
      <fieldset disabled={n.locked} className="contents">
        {named.length > 0 && (
          <Group title="Presets">
            <div className="ins-tiles">
              {named.map((x) => (
                <span key={(x.id || "") + x.name} className="relative">
                  <button type="button" className="ins-tile" aria-pressed={same(x.params, params)} onClick={() => put(structuredClone(x.params))}>
                    <span className="ins-tile-shot">
                      <EffectPreview e={e} params={x.params} text="Aa" still />
                    </span>
                    <span className="ins-tile-n">
                      {same(x.params, params) && <Check size={11} aria-hidden />}
                      {x.name}
                    </span>
                  </button>
                  {x.id && (
                    <button type="button" className="ins-tile-x" aria-label={`Delete the preset ${x.name}`} onClick={() => store.set((y) => deletePreset(y, x.id))}>
                      <X size={10} aria-hidden />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </Group>
        )}
        {!e.soon && <Group title="Settings">{fieldsFor(e.id, n.id, params, put)}</Group>}
      </fieldset>
      {links.length > 0 && (
        <Group title="On">
          <ul className="ins-on">
            {links.map((l) => {
              const f = b.frames.find((x) => x.id === l.to.frame)
              const s = f && sockets(f).find((x) => x.key === keyOf(l.to))
              return (
                <li key={l.id}>
                  <button type="button" className="min-w-0 flex-1" onClick={() => f && onFly(new Set([f.id]))}>
                    <span className="truncate">{s?.label ?? "A title"}</span>
                    <span className="ins-meta truncate">{f?.name}</span>
                  </button>
                  <button type="button" aria-label="Remove" title="Remove" disabled={n.locked} onClick={() => store.set((x) => unlink(x, l.id))} className="ins-icon">
                    <X size={12} aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        </Group>
      )}
    </>
  )
}

const DIRS = [
  { id: "up" as const, name: "Up" },
  { id: "down" as const, name: "Down" },
  { id: "left" as const, name: "Left" },
  { id: "right" as const, name: "Right" },
]
const OUTS: { id: Enter; name: string }[] = [
  { id: "fade", name: "Fade" },
  { id: "rise", name: "Rise" },
  { id: "scale", name: "Shrink" },
  { id: "blur", name: "Blur" },
]
const FILLS = [
  { id: "linear" as const, name: "Linear" },
  { id: "radial" as const, name: "Radial" },
  { id: "angular" as const, name: "Angular" },
]

/** an effect's own settings */
function fieldsFor(id: string, key: string, p: Params, put: (x: Params) => void): ReactNode {
  const amt = (label: string) => {
    const x = p as AmountParams
    return <SliderField id={`${key}-amt`} label={label} value={Math.round(x.amount * 100)} min={0} max={100} step={1} unit="%" set={(v) => put({ ...x, amount: v / 100 })} />
  }
  const timing = (x: EntranceParams) => (
    <div className="ins-fields">
      <SliderField id={`${key}-at`} label="Starts at" value={x.at} min={0} max={4} step={0.05} unit="s" set={(at) => put({ ...x, at })} />
      <SliderField id={`${key}-dur`} label="Takes" value={x.dur} min={0.2} max={4} step={0.05} unit="s" set={(dur) => put({ ...x, dur })} />
    </div>
  )
  switch (id) {
    case "shadow":
      return amt("Strength")
    case "halftone":
      return amt("Dot size")
    case "dither":
      return amt("Pixel size")
    case "glass":
      return amt("Clarity")
    case "extrude":
      return amt("Depth")
    case "rough":
      return amt("Roughness")
    case "blob":
      return amt("Melt")
    case "blur":
      return amt("Blur")
    case "vignette":
      return amt("Edges")
    case "glow":
      return amt("Glow")
    case "noise":
      return amt("Grain")
    case "chroma":
      return amt("Split")
    case "echo": {
      const x = p as EchoParams
      return (
        <Row label="Copies">
          <Seg label="Copies" value={String(x.copies)} options={["1", "2", "3", "4"].map((v) => ({ id: v, name: v }))} onPick={(v) => put({ copies: Number(v) })} />
        </Row>
      )
    }
    case "framerate": {
      const x = p as FpsParams
      return <SliderField id={`${key}-fps`} label="Frames a second" value={x.fps} min={4} max={24} step={1} set={(fps) => put({ fps })} />
    }
    case "fill": {
      const x = p as FillParams
      return (
        <div className="ins-fields">
          <Seg label="Gradient" value={x.kind} options={FILLS} onPick={(kind) => put({ ...x, kind })} />
          <div className="ins-pair">
            <ColorField id={`${key}-a`} label="From" value={x.a} def="#7c9cff" set={(a) => put({ ...x, a })} />
            <ColorField id={`${key}-b`} label="To" value={x.b} def="#ff6fae" set={(b) => put({ ...x, b })} />
          </div>
          <SliderField id={`${key}-ang`} label="Angle" value={x.angle} min={-180} max={180} step={1} unit="°" set={(angle) => put({ ...x, angle })} />
          <Switch label="Drifting" on={x.drift} set={(drift) => put({ ...x, drift })} />
        </div>
      )
    }
    case "stroke": {
      const x = p as StrokeParams
      return <ColorField id={`${key}-c`} label="Colour" value={x.color} def="" set={(color) => put({ color })} />
    }
    case "animator":
      return <TitleAnimFields id={key} a={p as TextAnim} put={(x) => put({ ...(p as TextAnim), ...x })} />
    case "typeon":
    case "stagger":
    case "sweep":
      return timing(p as EntranceParams)
    case "drift": {
      const x = p as DriftParams
      return (
        <div className="ins-fields">
          <Seg label="Which way" value={x.dir} options={DIRS} onPick={(dir) => put({ ...x, dir })} />
          <SliderField id={`${key}-dist`} label="Distance" value={Math.round(x.dist * 1000)} min={2} max={80} step={1} set={(v) => put({ ...x, dist: v / 1000 })} />
          <Switch label="Whole scene" on={x.dur === 0} set={(all) => put({ ...x, dur: all ? 0 : 1.6 })} />
          {x.dur > 0 && <SliderField id={`${key}-dd`} label="Takes" value={x.dur} min={0.3} max={6} step={0.1} unit="s" set={(dur) => put({ ...x, dur })} />}
        </div>
      )
    }
    case "scale": {
      const x = p as ScaleParams
      return (
        <div className="ins-fields">
          <SliderField id={`${key}-from`} label="From" value={x.from} min={0.5} max={1.6} step={0.01} unit="×" set={(from) => put({ ...x, from })} />
          <SliderField id={`${key}-to`} label="To" value={x.to} min={0.5} max={1.6} step={0.01} unit="×" set={(to) => put({ ...x, to })} />
          <Switch label="Whole scene" on={x.dur === 0} set={(all) => put({ ...x, dur: all ? 0 : 1.4 })} />
          {x.dur > 0 && <SliderField id={`${key}-sd`} label="Takes" value={x.dur} min={0.3} max={6} step={0.1} unit="s" set={(dur) => put({ ...x, dur })} />}
        </div>
      )
    }
    case "focus": {
      const x = p as FocusParams
      return (
        <div className="ins-fields">
          <SliderField id={`${key}-fb`} label="Blur" value={x.from} min={0.2} max={3} step={0.05} set={(from) => put({ ...x, from })} />
          <SliderField id={`${key}-fd`} label="Takes" value={x.dur} min={0.2} max={4} step={0.05} unit="s" set={(dur) => put({ ...x, dur })} />
          <SliderField id={`${key}-fa`} label="Starts at" value={x.at} min={0} max={4} step={0.05} unit="s" set={(at) => put({ ...x, at })} />
        </div>
      )
    }
    case "exit": {
      const x = p as OutParams
      return (
        <div className="ins-fields">
          <Seg label="How it leaves" value={x.kind} options={OUTS} onPick={(kind) => put({ ...x, kind })} />
          <SliderField id={`${key}-od`} label="Takes" value={x.dur} min={0.2} max={1.6} step={0.05} unit="s" set={(dur) => put({ ...x, dur })} />
        </div>
      )
    }
    case "bc": {
      const x = p as BCParams
      return (
        <div className="ins-fields">
          <SliderField id={`${key}-ex`} label="Brightness" value={Math.round(x.exposure * 100)} min={-100} max={100} step={1} unit="%" def={0} set={(v) => put({ ...x, exposure: v / 100 })} />
          <SliderField id={`${key}-ct`} label="Contrast" value={Math.round(x.contrast * 100)} min={-100} max={100} step={1} unit="%" def={0} set={(v) => put({ ...x, contrast: v / 100 })} />
        </div>
      )
    }
    case "hs": {
      const x = p as HSParams
      return (
        <div className="ins-fields">
          <SliderField id={`${key}-sat`} label="Saturation" value={Math.round(x.saturation * 100)} min={-100} max={100} step={1} unit="%" def={0} set={(v) => put({ ...x, saturation: v / 100 })} />
          <SliderField id={`${key}-warm`} label="Warmth" value={Math.round(x.warmth * 100)} min={-100} max={100} step={1} unit="%" def={0} set={(v) => put({ ...x, warmth: v / 100 })} />
        </div>
      )
    }
    case "look":
      return <FxFields fx={p as SceneFx} set={(fx) => put(fx)} idp={key} />
    case "dof": {
      const x = p as Focus
      return (
        <div className="ins-fields">
          <SliderField id={`${key}-at`} label="In focus at" value={Math.round(x.at * 100)} min={0} max={100} step={1} unit="%" set={(v) => put({ ...x, at: v / 100 })} />
          <SliderField id={`${key}-to`} label="Racks to" value={Math.round((x.to ?? x.at) * 100)} min={0} max={100} step={1} unit="%" set={(v) => put({ ...x, to: v / 100 })} />
          <SliderField id={`${key}-sz`} label="Sharp area" value={Math.round(x.size * 100)} min={5} max={80} step={1} unit="%" set={(v) => put({ ...x, size: v / 100 })} />
          <SliderField id={`${key}-bl`} label="Blur" value={Math.round(x.blur * 100)} min={0} max={100} step={1} unit="%" set={(v) => put({ ...x, blur: v / 100 })} />
        </div>
      )
    }
    case "words": {
      const x = p as WordsParams
      const e = EFFECTS.find((y) => y.id === "words")!
      return <Chips label="How the words come in" value={x.variant} options={e.presets!.map((o) => ({ id: (o.params as WordsParams).variant, name: o.name }))} onPick={(variant) => put({ variant })} />
    }
    default:
      return null
  }
}

/** whether an effect can go on a socket (the menu's click: straight onto the picked title) */
export const goesOn = (fx: ReturnType<typeof effectOf>, s: Socket | null) => !!fx && !!s && fits(fx, s.target.kind)
