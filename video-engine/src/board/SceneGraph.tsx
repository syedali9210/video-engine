// A picked scene's parts, laid out under it on the board as themselves: its titles set in their own face, colour and
// look on the scene's ground, its pictures, its shapes in their colour, its ground, its engine's picture, its lists,
// each joined to the scene by a curve. They come out of the scene one after another as their curves draw. Pick one
// and it's boxed with handles, its name over it and what you'd change under it (a title's font, a picture to replace,
// a colour, a choice); double-click a title or a list (or press Enter) to type into it. Every change goes into the
// video; the left panel shows all of it and Claude, on the right, works on it.
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react"
import { Blobby, CaretDown, Cube, Cursor as CursorIcon, DeviceMobile, FilmSlate, Image as ImageIcon, PaintBucket, Rows, Sparkle, Square, SquaresFour, TextT, X } from "../icons"
import type { Comp } from "../studio/comp"
import { ensureFont, fontOf, fontStack, roleFace, setOf } from "../studio/fonts"
import { textFxCss, type TextFx } from "../studio/textfx"
import { TextFxDefs } from "../studio/TextFxDefs"
import { assetsOf, assetSel, type Asset, type AssetChange } from "./assets"
import { effectOf, sectionOf, wordsFx } from "./effects"
import { rowId, type Board, type BoardFrame, type Link } from "./model"
import { familyOf } from "./titles"

const ICONS: Record<Asset["kind"], typeof TextT> = {
  title: TextT,
  words: Sparkle,
  text: TextT,
  picture: ImageIcon,
  screen: DeviceMobile,
  logo: ImageIcon,
  shape: Square,
  device: DeviceMobile,
  component: SquaresFour,
  label: Rows,
  cursor: CursorIcon,
  breakdown: SquaresFour,
  ground: PaintBucket,
  engine: Blobby,
  list: Rows,
  cards: Cube,
}
export const assetIcon = (k: Asset["kind"]) => ICONS[k] ?? FilmSlate

/** a part's id in a selection: a title is its layer row (the dock's), anything else its own */
export const idOf = (frame: string, scene: string, a: Asset) => (a.row ? rowId(frame, a.row) : assetSel(frame, scene, a.key))

const texty = (k: Asset["kind"]) => k === "title" || k === "words" || k === "text" || k === "label"
const listy = (a: Asset) => (a.kind === "list" || a.kind === "cards" || a.kind === "component") && !!a.items?.length && !a.src

/** each part's size on the board: what it is decides it (a picture in the scene's shape, a title wide, a dot small) */
function sizeOf(a: Asset, ar: number): { w: number; h: number } {
  const wide = (h: number) => ({ w: Math.round(Math.min(320, Math.max(96, h * ar))), h })
  switch (a.kind) {
    case "title":
    case "words":
      return { w: 340, h: 148 }
    case "text":
    case "label":
      return { w: 260, h: 92 }
    case "picture":
    case "screen":
      return a.src ? wide(168) : { w: 220, h: 120 }
    case "component":
      return a.src ? wide(168) : { w: 230, h: 20 + Math.min(4, a.items?.length || 1) * 34 }
    case "logo":
      return { w: 120, h: 120 }
    case "shape":
      return { w: 116, h: 116 }
    case "ground":
      return wide(112)
    case "engine":
      return wide(168)
    case "device":
      return { w: 108, h: 196 }
    case "list":
    case "cards":
      return { w: 230, h: 20 + Math.min(6, a.items?.length || 1) * 34 }
    case "cursor":
      return { w: 150, h: 64 }
    default:
      return { w: 220, h: 120 }
  }
}

const DROP = 76
const GAP_X = 30
const GAP_Y = 64

/** Where each part sits: rows under the scene's card, centred on it, wrapping when a row gets wider than the scene's
    neighbourhood. */
export function graphLayout(card: { x: number; y: number; w: number; h: number }, list: Asset[], ar = 16 / 9) {
  const max = Math.max(820, card.w * 2.6)
  const rows: { a: Asset; s: { w: number; h: number } }[][] = [[]]
  let used = 0
  for (const a of list) {
    const s = sizeOf(a, ar)
    const row = rows[rows.length - 1]
    if (row.length && used + GAP_X + s.w > max) {
      rows.push([])
      used = 0
    }
    rows[rows.length - 1].push({ a, s })
    used += (used ? GAP_X : 0) + s.w
  }
  const out = new Map<string, { x: number; y: number; w: number; h: number }>()
  let y = card.y + card.h + DROP
  for (const row of rows) {
    if (!row.length) continue
    const width = row.reduce((n, x) => n + x.s.w, 0) + (row.length - 1) * GAP_X
    let x = card.x + card.w / 2 - width / 2
    const h = Math.max(...row.map((x) => x.s.h))
    for (const { a, s } of row) {
      // each sits on its row's baseline, so the curves meet their tops at a glance
      out.set(a.key, { x: Math.round(x), y: Math.round(y + (h - s.h) / 2), w: s.w, h: s.h })
      x += s.w + GAP_X
    }
    y += h + GAP_Y
  }
  return out
}

/** how a title is set: its face, weight, colour and look, as the video draws it */
type Type = { face: string; weight: number; color: string; fx?: TextFx; italic?: boolean; caps?: boolean; tracking?: string; plate?: boolean }
function typeOf(c: Comp, f: BoardFrame, scene: string, a: Asset, dark: boolean): Type | null {
  const ink = dark ? "#fafafa" : "#0e0e10"
  if (a.kind === "title" && a.layer) {
    const l = c.scenes.find((s) => s.id === scene)?.layers.find((x) => x.id === a.layer)
    if (l?.kind !== "text") return null
    const face = l.family ?? roleFace(l.font, c.brand)
    return { face, weight: l.weight, color: l.color || (l.plate ? "#fafafa" : ink), fx: l.fx, italic: l.italic, caps: l.caps || l.font === "mono", tracking: l.family ? `${setOf(l.family).tracking}em` : l.font === "display" ? "-0.04em" : l.font === "mono" ? "0.12em" : "-0.025em", plate: l.plate }
  }
  if (a.kind === "words") {
    const face = familyOf(c, { kind: "words", frame: f.id, scene }) ?? "Geist"
    const fx = wordsFx(c, scene)
    return { face, weight: 560, color: fx?.plate ? "#fafafa" : ink, fx, tracking: `${setOf(face).tracking}em`, plate: fx?.plate }
  }
  if (a.kind === "text" || a.kind === "label") return { face: "Geist", weight: 540, color: ink, tracking: "-0.02em" }
  return null
}

type Props = {
  board: Board
  f: BoardFrame
  scene: string
  index: number
  card: { x: number; y: number; w: number; h: number }
  /** the scene's ground (css) and whether it's dark: a title is shown on it, as it is in the video */
  ground: string
  dark: boolean
  /** the scene's still (its engine's picture) */
  still?: string
  sel: Set<string>
  /** a face being tried in the font picker, on one title */
  preview: { id: string; family: string } | null
  onPick: (id: string) => void
  onChange: (key: string, ch: AssetChange) => void
  onReplace: (a: Asset) => void
  onUnlink: (l: Link) => void
  /** the font picker, opened for a title, under what opened it */
  onFont: (id: string, anchor: DOMRect, value: string) => void
}

export const SceneGraph = memo(function SceneGraph(p: Props) {
  const { board, f, scene, card } = p
  const list = assetsOf(f.comp, scene)
  const ar = f.comp.scenes.length ? card.w / card.h : 16 / 9
  const at = graphLayout(card, list, ar)
  const from = { x: card.x + card.w / 2, y: card.y + card.h }
  const [editing, setEditing] = useState<string | null>(null)
  // a picked title or list: Enter types into it
  const picked = list.find((a) => p.sel.has(idOf(f.id, scene, a)))
  useEffect(() => {
    if (!picked || (!texty(picked.kind) && !listy(picked))) return
    const k = (e: globalThis.KeyboardEvent) => {
      const t = e.target as Element | null
      if (e.key !== "Enter" || e.metaKey || e.ctrlKey || t?.closest("input, textarea, [contenteditable], [role=dialog]")) return
      e.preventDefault()
      setEditing(picked.key)
    }
    addEventListener("keydown", k)
    return () => removeEventListener("keydown", k)
  }, [picked])
  useEffect(() => setEditing(null), [scene])
  return (
    <div className="sp-graph" aria-label={`Scene ${p.index + 1}, what it's made of`}>
      <TextFxDefs />
      <svg className="sp-edges" width="1" height="1" aria-hidden>
        {list.map((a, i) => {
          const r = at.get(a.key)!
          const to = { x: r.x + r.w / 2, y: r.y }
          const dy = Math.max(28, (to.y - from.y) * 0.5)
          return <path key={a.key} d={`M ${from.x} ${from.y} C ${from.x} ${from.y + dy}, ${to.x} ${to.y - dy}, ${to.x} ${to.y}`} pathLength={1} style={{ "--i": i } as CSSProperties} data-picked={p.sel.has(idOf(f.id, scene, a)) || undefined} />
        })}
        <circle cx={from.x} cy={from.y} className="sp-root" />
      </svg>
      {list.map((a, i) => {
        const r = at.get(a.key)!
        const id = idOf(f.id, scene, a)
        const target = a.row ? (a.row.startsWith("t:") ? ({ kind: "text", layer: a.layer! } as const) : ({ kind: "words" } as const)) : null
        const links = target ? board.links.filter((l) => l.to.frame === f.id && l.to.kind === target.kind && "scene" in l.to && l.to.scene === scene && (l.to.kind !== "text" || (target.kind === "text" && l.to.layer === target.layer))) : []
        const type = typeOf(f.comp, f, scene, a, p.dark)
        return (
          <Part
            key={a.key}
            a={a}
            r={r}
            i={i}
            id={id}
            out={{ x: card.x + card.w / 2 - (r.x + r.w / 2), y: card.y + card.h / 2 - (r.y + r.h / 2) }}
            picked={p.sel.has(id)}
            editing={editing === a.key}
            setEditing={(on) => setEditing(on ? a.key : null)}
            type={type && p.preview?.id === id ? { ...type, face: p.preview.family } : type}
            ground={p.ground}
            still={p.still}
            links={links}
            board={board}
            onPick={p.onPick}
            onChange={p.onChange}
            onReplace={p.onReplace}
            onUnlink={p.onUnlink}
            onFont={(anchor) => type && p.onFont(id, anchor, type.face)}
          />
        )
      })}
    </div>
  )
})

type PartProps = {
  a: Asset
  r: { x: number; y: number; w: number; h: number }
  i: number
  id: string
  /** where it comes out from: the scene's middle, from its own */
  out: { x: number; y: number }
  picked: boolean
  editing: boolean
  setEditing: (on: boolean) => void
  type: Type | null
  ground: string
  still?: string
  links: Link[]
  board: Board
  onPick: (id: string) => void
  onChange: (key: string, ch: AssetChange) => void
  onReplace: (a: Asset) => void
  onUnlink: (l: Link) => void
  onFont: (anchor: DOMRect) => void
}

function Part({ a, r, i, id, out, picked, editing, setEditing, type, ground, still, links, board, onPick, onChange, onReplace, onUnlink, onFont }: PartProps) {
  const commit = (text: string) => {
    setEditing(false)
    if (text.trim() && text !== a.value) onChange(a.key, { text })
  }
  let body: ReactNode
  if (texty(a.kind) && type) body = <TitleShot a={a} type={type} ground={ground} still={a.kind === "title" || a.kind === "words" ? still : undefined} editing={editing} onDone={commit} onCancel={() => setEditing(false)} />
  else if (listy(a)) body = <ListShot a={a} editing={editing} onDone={(items) => (setEditing(false), items && onChange(a.key, { items }))} />
  else if (a.kind === "shape") body = <span className="sp-shape" data-round={a.name === "Circle" || undefined} style={{ background: a.color }} />
  else if (a.kind === "ground")
    body = (
      <span className="sp-tile" data-light={a.pick === "light" || a.pick === "white" || undefined} style={{ background: a.src ? `center / cover url("${a.src}")` : a.color && !a.options ? a.color : ground }}>
        {/* a generated scene's ground says which tone it is; a colour shows itself */}
        {!a.src && a.options && <b className="sp-tile-n">{a.value}</b>}
      </span>
    )
  else if (a.kind === "engine") body = <span className="sp-tile" style={{ background: still ? `center / cover url("${still}"), ${ground}` : ground }}>{!still && <b className="sp-tile-n">{a.value}</b>}</span>
  else if (a.kind === "device")
    body = (
      <span className="sp-device">
        <span style={a.src ? { background: `center / cover url("${a.src}")` } : undefined} />
      </span>
    )
  else if (a.kind === "cursor")
    body = (
      <span className="sp-cursor" style={{ "--c": a.color ?? "#3d7bff" } as CSSProperties}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M3 2.6 20.4 9.9 12.6 12.6 9.9 20.4Z" />
        </svg>
        <b>{a.value}</b>
      </span>
    )
  else if (a.src) body = <img className="sp-pic" data-logo={a.kind === "logo" || undefined} src={a.src} alt="" draggable={false} />
  else body = <span className="sp-tile sp-tile-plain"><b className="sp-tile-n">{a.value}</b></span>

  // what you'd change, under it when it's picked
  let ctl: ReactNode = null
  if ((a.kind === "title" || a.kind === "words") && type) {
    ctl = (
      <button type="button" className="sp-pill" onClick={(e) => onFont(e.currentTarget.getBoundingClientRect())}>
        <span className="sp-pill-aa" style={{ fontFamily: fontStack(type.face) }}>
          Aa
        </span>
        {type.face}
        <CaretDown size={11} aria-hidden />
      </button>
    )
  } else if (a.src || a.kind === "picture" || a.kind === "screen" || a.kind === "logo" || (a.kind === "component" && !listy(a))) {
    ctl = (
      <button type="button" className="sp-pill" onClick={() => onReplace(a)}>
        <ImageIcon size={13} aria-hidden />
        Replace
      </button>
    )
  } else if (a.kind === "shape" || a.kind === "cursor" || (a.kind === "ground" && !a.options)) {
    const c = /^#[0-9a-f]{6}$/i.test(a.color ?? "") ? a.color! : "#888888"
    ctl = (
      <label className="sp-pill">
        <i className="sp-pill-dot" style={{ background: c }} />
        {c.toUpperCase()}
        <input type="color" value={c} onChange={(e) => onChange(a.key, { color: e.target.value })} aria-label={`${a.name}'s colour`} />
      </label>
    )
  }
  if (a.options?.length)
    ctl = (
      <span className="sp-chips" role="radiogroup" aria-label={a.name}>
        {a.options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={o.id === a.pick} className="sp-chip" onClick={() => onChange(a.key, { pick: o.id })}>
            {o.name}
          </button>
        ))}
        {a.src && ctl}
      </span>
    )

  return (
    <div
      className="sp"
      data-asset={id}
      data-kind={a.kind}
      aria-selected={picked}
      aria-label={`${a.name}: ${a.value}`}
      data-editing={editing || undefined}
      style={{ left: r.x, top: r.y, width: r.w, height: r.h, "--i": i, "--ox": `${out.x.toFixed(1)}px`, "--oy": `${out.y.toFixed(1)}px` } as CSSProperties}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("input, textarea, button, label, [contenteditable=plaintext-only], [contenteditable=true]")) return
        onPick(id)
      }}
      onDoubleClick={() => (texty(a.kind) || listy(a)) && setEditing(true)}
    >
      <span className="sp-tag" aria-hidden>
        {a.name}
      </span>
      <div className="sp-body">{body}</div>
      {picked && !editing && (
        <span className="sp-box" aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      {picked && !editing && (ctl || links.length > 0) && (
        <div className="sp-ctl" data-noboard>
          {ctl}
          {links.map((l) => {
            const n = board.nodes.find((x) => x.id === l.node)
            const e = n && effectOf(n.fx)
            if (!e) return null
            return (
              <span key={l.id} className="lk-chip" style={{ "--ci": sectionOf(e.section).color } as CSSProperties}>
                <Sparkle size={11} weight="fill" aria-hidden />
                <span className="truncate">{e.name}</span>
                <button type="button" aria-label={`Take ${e.name} off`} onClick={() => onUnlink(l)}>
                  <X size={10} aria-hidden />
                </button>
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** a title as the video shows it: its words in its face, weight, colour and look, on the scene's ground; typed into in
    place */
function TitleShot({ a, type, ground, still, editing, onDone, onCancel }: { a: Asset; type: Type; ground: string; still?: string; editing: boolean; onDone: (text: string) => void; onCancel: () => void }) {
  useEffect(() => {
    if (fontOf(type.face)) void ensureFont(type.face)
  }, [type.face])
  const look = textFxCss(type.fx, type.color)
  const len = a.value.length
  const big = a.kind === "title" || a.kind === "words"
  const size = big ? Math.max(18, Math.min(46, 560 / Math.max(7, len))) : Math.max(13, Math.min(24, 300 / Math.max(8, len)))
  return (
    <span className="sp-title" style={{ background: ground }}>
      {/* the scene it's in, out of focus behind it: its colours, not its detail */}
      {still && <img className="sp-title-bg" src={still} alt="" draggable={false} />}
      <span
        className="sp-title-t"
        style={{ fontFamily: fontStack(type.face), fontWeight: type.weight, fontStyle: type.italic ? "italic" : undefined, textTransform: type.caps ? "uppercase" : undefined, letterSpacing: type.tracking, color: type.color, fontSize: size, opacity: type.fx?.hidden ? 0.35 : undefined }}
      >
        <span className="sp-plate" data-on={type.plate || undefined}>
          {editing ? (
            <Typing value={a.value} onDone={onDone} onCancel={onCancel} />
          ) : (
            <span className={look.className || undefined} style={{ display: "inline-block", ...look.style }}>
              {a.value}
            </span>
          )}
        </span>
      </span>
    </span>
  )
}

/** words typed in place: put in the video when you leave them (or press Enter); Escape leaves them as they were */
function Typing({ value, onDone, onCancel }: { value: string; onDone: (v: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  const done = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    const r = document.createRange()
    r.selectNodeContents(el)
    const s = getSelection()
    s?.removeAllRanges()
    s?.addRange(r)
  }, [])
  const key = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      ref.current?.blur()
    } else if (e.key === "Escape") {
      e.preventDefault()
      done.current = true
      onCancel()
    }
  }
  return (
    <span
      ref={ref}
      className="sp-typing"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      role="textbox"
      aria-label="Its words"
      onKeyDown={key}
      onBlur={(e) => {
        if (done.current) return
        done.current = true
        onDone(e.currentTarget.textContent ?? "")
      }}
    >
      {value}
    </span>
  )
}

/** a list as it reads: one row per item; double-click to type into them */
function ListShot({ a, editing, onDone }: { a: Asset; editing: boolean; onDone: (items: string[] | null) => void }) {
  const items = (a.items ?? []).slice(0, 6)
  const [draft, setDraft] = useState(items)
  useEffect(() => setDraft(items), [items.join("\u0000"), editing]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = (v: string) => (v.includes("=") && !v.startsWith("=") ? v.slice(v.indexOf("=") + 1) : v)
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (editing) host.current?.querySelector("input")?.focus()
  }, [editing])
  return (
    <div
      ref={host}
      className="sp-list"
      onBlur={(e) => {
        if (!editing || host.current?.contains(e.relatedTarget as Node)) return
        const full = (a.items ?? []).map((x, k) => (k < draft.length ? (x.includes("=") && !x.startsWith("=") ? `${x.slice(0, x.indexOf("="))}=${shown(draft[k])}` : draft[k]) : x))
        onDone(full.join("\u0000") !== (a.items ?? []).join("\u0000") ? full : null)
      }}
    >
      {draft.map((v, k) =>
        editing ? (
          <input
            key={k}
            className="sp-list-i"
            value={shown(v)}
            aria-label={`${a.name} ${k + 1}`}
            onChange={(e) => setDraft((d) => d.map((x, j) => (j === k ? e.target.value : x)))}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === "Enter") {
                const next = e.currentTarget.nextElementSibling as HTMLInputElement | null
                if (next) next.focus()
                else e.currentTarget.blur()
              }
              if (e.key === "Escape") onDone(null)
            }}
          />
        ) : (
          <span key={k} className="sp-list-i">
            {shown(v)}
          </span>
        ),
      )}
    </div>
  )
}
