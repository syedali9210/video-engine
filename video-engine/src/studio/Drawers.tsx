// The film editor's left side: a rail of panels on the ground (each a glyph with its name under it), and the open one
// beside it as a panel, named for what it adds: Templates (a whole video to start from, playing), Text (title styles,
// and how a title comes in), Media (your pictures and videos: search them, upload more), Elements (shapes, a callout,
// a cursor) and Transitions (the cut into the picked scene). Pressing the open panel's glyph again closes it.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react"
import { ArrowsLeftRight, Circle, Cursor as CursorIcon, FilmSlate, Image as ImageIcon, Lightning, LineSegment, MagnifyingGlass, PaintBrush, Play, Scissors, Shapes, Square, TextT, UploadSimple, X } from "../icons"
import type { DeviceId } from "../devices"
import { WordTabs, type Icon } from "../ui"
import { FilmPoster, madeOf } from "../FilmPoster"
import { Clip } from "../Home"
import { CATEGORIES } from "../refs"
import { TEMPLATES, TRANSITIONS, type Comp, type ComponentLayer, type Template, type TextLayer, type Transition as SceneCut } from "./comp"
import { compose, fit, type Transition } from "./compose"
import { flowOf, recut } from "./FlowTools"
import { CATALOGUE } from "./transitions"
import { AnimSample } from "./Kit"
import { TEXT_ANIMS, type TextAnim } from "./textanim"
import type { AddKind } from "./Layers"
import type { Sel } from "./Stage"

export type DrawerId = "templates" | "text" | "media" | "elements" | "transitions"
const DRAWERS: { id: DrawerId; label: string; title: string; icon: Icon }[] = [
  { id: "templates", label: "Templates", title: "Templates", icon: FilmSlate },
  { id: "text", label: "Text", title: "Text", icon: TextT },
  { id: "media", label: "Media", title: "Media", icon: ImageIcon },
  { id: "elements", label: "Elements", title: "Elements", icon: Shapes },
  { id: "transitions", label: "Transitions", title: "Transitions", icon: ArrowsLeftRight },
]
export const DRAWER_IDS = DRAWERS.map((d) => d.id)
export const drawerTitle = (id: DrawerId) => DRAWERS.find((d) => d.id === id)?.title ?? ""

/** The rail down the editor's edge: one glyph per panel, its name under it, the open one on a soft fill. */
export function EditorRail({ open, onOpen }: { open: DrawerId | null; onOpen: (d: DrawerId | null) => void }) {
  return (
    <nav aria-label="Panels" className="rail">
      {DRAWERS.map((d) => (
        <button key={d.id} type="button" aria-pressed={open === d.id} onClick={() => onOpen(open === d.id ? null : d.id)} className="rail-item">
          <d.icon aria-hidden />
          {d.label}
        </button>
      ))}
    </nav>
  )
}

/** A panel: its name at its top, a way to close it, then what's in it. */
export function Drawer({ id, onClose, children, width = 296, over }: { id: DrawerId; onClose: () => void; children: ReactNode; width?: number; /** on a narrow window: over the stage, beside the rail, instead of pushing it aside */ over?: boolean }) {
  return (
    <aside aria-label={drawerTitle(id)} className={`ed-panel shrink-0 ${over ? "absolute bottom-2 top-0 z-[35] shadow-[var(--shadow-3)]" : ""}`} style={{ width, ...(over ? { left: "var(--rail-w)" } : {}) }}>
      <div className="flex h-12 shrink-0 items-center gap-2 pl-4 pr-2">
        <h2 className="panel-title mr-auto">{drawerTitle(id)}</h2>
        <button type="button" aria-label="Close the panel" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-md text-fg-3 transition-colors duration-100 hover:bg-hover hover:text-fg">
          <X size={14} aria-hidden />
        </button>
      </div>
      {/* another panel picked on the rail comes in the way a tab's content does */}
      <div key={id} className="tab-in flex min-h-0 flex-1 flex-col">
        {children}
      </div>
    </aside>
  )
}

/** One line that says what a panel does: the only guide a panel has. */
const Lead = ({ children }: { children: ReactNode }) => <p className="px-4 pb-3 text-caption leading-[1.45] text-fg-3">{children}</p>
/** A group's quiet name. */
const Group = ({ children }: { children: ReactNode }) => <h3 className="px-1 pb-2 pt-5 text-caption font-semibold text-fg-2 first:pt-1">{children}</h3>

/** A thing to add: its glyph on a quiet tile, its name, and (on a wide row) one line. */
function AddTile({ icon: I, name, line, onClick }: { icon: Icon; name: string; line?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="add-row">
      <span aria-hidden className="add-glyph">
        <I size={17} />
      </span>
      <span className="min-w-0">
        <span className="block text-body font-medium">{name}</span>
        {line && <span className="block truncate text-caption text-fg-3">{line}</span>}
      </span>
    </button>
  )
}

/* ---------------- templates ---------------- */

export function TemplatesDrawer({ product, accent, onPick, onArtist }: { product: string; accent?: string; onPick: (t: Template) => void; onArtist?: () => void }) {
  const groups = useMemo(() => {
    const all = TEMPLATES.filter((t) => t.category)
    return [
      { id: "motion", name: "Motion styles", list: all.filter((t) => t.group === "motion") },
      { id: "engine", name: "Generative", list: all.filter((t) => t.group === "engine") },
      ...CATEGORIES.film.map((c) => ({ id: c.id, name: c.name, list: all.filter((t) => !t.group && t.category === c.id) })),
    ].filter((g) => g.list.length)
  }, [])
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pb-5">
      <Lead>Replaces this video. Undo brings it back.</Lead>
      {onArtist && (
        <div className="px-3 pb-1">
          <AddTile icon={PaintBrush} name="Let the Artist direct" onClick={onArtist} />
        </div>
      )}
      <div className="px-4">
        {groups.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <Group>{g.name}</Group>
            <ul className="grid grid-cols-2 gap-2">
              {g.list.map((t, i) => (
                <li key={t.id} className="aspect-[16/10] min-w-0">
                  <button type="button" onClick={() => onPick(t)} title={t.name} aria-label={`${t.name}: use this template`} className="tcard !rounded-lg">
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

/* ---------------- text: styles to add, and how a title comes in ---------------- */

/** A title style: what it sets on a new title (its size is a share of the frame's width). */
export type TextStyle = { id: string; name: string; sample: string; layer: Partial<TextLayer> & { size: number; weight: number } }
export const TEXT_STYLES: TextStyle[] = [
  { id: "hero", name: "Hero title", sample: "Big idea", layer: { font: "display", size: 9, weight: 700, align: "center" } },
  { id: "headline", name: "Headline", sample: "Meet the new way", layer: { font: "text", size: 5.6, weight: 650, align: "center" } },
  { id: "cinematic", name: "Cinematic", sample: "A year in motion", layer: { font: "serif", size: 7, weight: 400, align: "center" } },
  { id: "outline", name: "Outline", sample: "Launch", layer: { font: "display", size: 10, weight: 800, align: "center", caps: true, outline: true, tracking: 0.01 } },
  { id: "framed", name: "Framed", sample: "Off the grid", layer: { font: "serif", size: 5, weight: 400, align: "center", italic: true, boxed: true } },
  { id: "elegant", name: "Elegant subtitle", sample: "moments worth keeping", layer: { font: "serif", size: 3.8, weight: 400, align: "center", italic: true } },
  { id: "label", name: "Label", sample: "Introducing", layer: { font: "mono", size: 1.7, weight: 500, align: "center" } },
  { id: "lower-third", name: "Lower third", sample: "Alex Rivera\nFounder", layer: { font: "text", size: 2.2, weight: 600, align: "left", plate: true, box: { x: 0.25, y: 0.82, w: 0.42 } } },
]

/** How a style looks on its card: the same faces the stage draws, at the card's size. */
const styleCss = (st: TextStyle): CSSProperties => {
  const l = st.layer
  return {
    fontFamily: l.font === "serif" ? '"Instrument Serif", Georgia, serif' : l.font === "mono" ? '"Geist Mono", ui-monospace, monospace' : undefined,
    fontWeight: l.weight,
    fontStyle: l.italic ? "italic" : undefined,
    fontSize: l.font === "mono" ? 10.5 : Math.round(Math.min(26, Math.max(12, l.size * 2.6))),
    letterSpacing: l.tracking != null ? `${l.tracking}em` : l.font === "mono" ? "0.16em" : l.font === "serif" ? "-0.01em" : "-0.035em",
    textTransform: l.caps || l.font === "mono" ? "uppercase" : undefined,
    lineHeight: 1.05,
    color: l.outline ? "transparent" : undefined,
    WebkitTextStroke: l.outline ? "1px var(--text-1)" : undefined,
    textAlign: l.align,
  }
}

export function TextDrawer({ picked, onStyle, onAnimate }: { /** the title that's picked, if one is */ picked: TextLayer | null; onStyle: (st: TextStyle) => void; onAnimate: (a: TextAnim, name: string) => void }) {
  const [tab, setTab] = useState<"styles" | "animation">("styles")
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WordTabs
        label="Text"
        value={tab}
        onChange={setTab}
        options={[
          { value: "styles", label: "Styles" },
          { value: "animation", label: "Animation" },
        ]}
        className="mx-4 mb-2 shrink-0"
      />
      <div key={tab} className="tab-in scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {tab === "styles" ? (
          <>
            <ul className="grid grid-cols-2 gap-2">
              {TEXT_STYLES.map((st) => (
                <li key={st.id} className="min-w-0">
                  <button type="button" onClick={() => onStyle(st)} className="text-card">
                    <span className="text-card-shot">
                      <span style={styleCss(st)} className={st.layer.boxed ? "border border-current px-2 py-1" : st.layer.plate ? "rounded-md bg-black/55 px-2 py-1.5 text-white" : ""}>
                        {st.sample.split("\n").map((line, i) => (
                          <span key={i} className={`block ${i ? "mt-0.5 text-[0.75em] font-normal opacity-75" : ""}`}>
                            {line}
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className="text-card-name">{st.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            {!picked && <p className="pb-3 text-caption text-fg-3">Pick a title first to change how it comes in.</p>}
            <ul className="grid grid-cols-2 gap-2">
              {TEXT_ANIMS.map((a) => (
                <li key={a.id} className="min-w-0">
                  <button type="button" onClick={() => onAnimate(a.anim, a.name)} title={a.hint} aria-pressed={!!picked && picked.enter === "custom" && JSON.stringify(picked.animation) === JSON.stringify(a.anim)} className="text-card">
                    <span className="text-card-shot">
                      <AnimSample anim={a.anim} text="Launch day" className="leading-none" style={{ fontSize: 15, fontWeight: 650, letterSpacing: "-0.03em" }} />
                    </span>
                    <span className="text-card-name">{a.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------------- media: your pictures and videos ---------------- */

/** One of your media files, as the engine's server keeps it (server/studio.ts: /__studio/library). */
export type MediaItem = { id: string; url: string; name: string; type: string; aspect: number; at: string }

/** A picture's or a video's shape (width over height), read before it goes up. */
function shapeOf(f: File): Promise<number> {
  const url = URL.createObjectURL(f)
  return new Promise<number>((done) => {
    const end = (a: number) => (URL.revokeObjectURL(url), done(a > 0 && Number.isFinite(a) ? a : 1))
    if (f.type.startsWith("video/")) {
      const v = document.createElement("video")
      v.preload = "metadata"
      v.onloadedmetadata = () => end(v.videoWidth / v.videoHeight)
      v.onerror = () => end(16 / 9)
      v.src = url
    } else {
      const img = new Image()
      img.onload = () => end(img.naturalWidth / img.naturalHeight)
      img.onerror = () => end(1)
      img.src = url
    }
  })
}

/** Puts a file in your media (kept by the engine's server, so it lasts and the export finds it): its row back. */
export async function uploadToLibrary(f: File): Promise<MediaItem> {
  const aspect = await shapeOf(f)
  const r = await fetch(`/__studio/library?name=${encodeURIComponent(f.name.replace(/\.[^.]+$/, ""))}&aspect=${aspect.toFixed(4)}`, { method: "POST", headers: { "content-type": f.type || "application/octet-stream" }, body: f }).catch(() => null)
  const j = r ? await r.json().catch(() => null) : null
  if (!r?.ok || !j) throw new Error((j as { error?: string } | null)?.error ?? "Your media lives on the engine's server: run it with npm run dev.")
  return j as MediaItem
}

const isMedia = (f: File) => /^(image|video)\//.test(f.type)

/** Media: a search and the upload beside it, then your pictures and videos. A click puts one in the scene; on the
    canvas, one can also be dragged out onto the board (`onDrag`). */
export function MediaDrawer({ onUse, onDrag }: { onUse: (m: MediaItem) => void; onDrag?: (e: DragEvent, m: MediaItem) => void }) {
  const [items, setItems] = useState<MediaItem[] | null>(null)
  const [error, setError] = useState("")
  const [q, setQ] = useState("")
  const [busy, setBusy] = useState(0)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    fetch("/__studio/library")
      .then(async (r) => {
        const j = await r.json().catch(() => null)
        if (!r.ok || !Array.isArray(j)) throw new Error("Your media lives on the engine's server: run it with npm run dev.")
        return j as MediaItem[]
      })
      .then(setItems, (e: Error) => setError(e.message))
  }, [])
  const upload = async (files: File[]) => {
    const list = files.filter(isMedia)
    if (!list.length) return setError("Only pictures and videos go in your media.")
    setError("")
    setBusy((n) => n + list.length)
    for (const f of list) {
      try {
        const m = await uploadToLibrary(f)
        setItems((l) => [m, ...(l ?? [])])
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setBusy((n) => n - 1)
      }
    }
  }
  const words = q.trim().toLowerCase()
  const shown = (items ?? []).filter((m) => !words || m.name.toLowerCase().includes(words))
  const drop = {
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false),
    onDrop: (e: DragEvent) => {
      if (!e.dataTransfer.files.length) return
      e.preventDefault()
      e.stopPropagation()
      setOver(false)
      void upload([...e.dataTransfer.files])
    },
  }
  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${over ? "media-over" : ""}`} {...drop}>
      <div className="flex shrink-0 items-center gap-1.5 px-3 pb-3">
        <label className="search h-8 min-w-0 flex-1 !px-2.5">
          <MagnifyingGlass size={14} aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search media" aria-label="Search your media" />
        </label>
        <button type="button" onClick={() => input.current?.click()} className="media-upload">
          <UploadSimple size={14} weight="bold" aria-hidden />
          Upload
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ""
            void upload(files)
          }}
        />
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {error && <p className="px-1 pb-3 text-caption text-warn-ink">{error}</p>}
        {busy > 0 && <p className="shimmer px-1 pb-3 text-caption">Uploading {busy === 1 ? "one file" : `${busy} files`}…</p>}
        {items && !items.length && !busy ? (
          <button type="button" onClick={() => input.current?.click()} className="drop-tile">
            <UploadSimple size={18} aria-hidden />
            <span className="text-body font-medium text-fg">Upload pictures or videos</span>
            <span className="text-caption text-fg-3">Or drop them here</span>
          </button>
        ) : items && words && !shown.length ? (
          <p className="px-1 text-caption text-fg-3">Nothing called “{q.trim()}”.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {!items && !error && [0, 1, 2, 3].map((k) => <li key={k} className="skeleton aspect-video rounded-lg" />)}
            {shown.map((m) => (
              <li key={m.id} className="min-w-0">
                <button type="button" onClick={() => onUse(m)} draggable={!!onDrag} onDragStart={onDrag && ((e) => onDrag(e, m))} aria-label={onDrag ? `${m.name}: put it on the canvas` : `${m.name}: put it in this scene`} title={m.name} className="media-item">
                  {m.type.startsWith("video/") ? (
                    <>
                      <video src={m.url} muted loop playsInline preload="metadata" onPointerEnter={(e) => void e.currentTarget.play().catch(() => {})} onPointerLeave={(e) => e.currentTarget.pause()} />
                      <span aria-hidden className="media-kind">
                        <Play size={9} weight="fill" />
                      </span>
                    </>
                  ) : (
                    <img src={m.url} alt="" loading="lazy" decoding="async" />
                  )}
                  <span aria-hidden className="media-name">
                    {m.name}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/* ---------------- elements: shapes, a callout, a cursor ---------------- */

export function ElementsDrawer({ onAdd }: { onAdd: (kind: AddKind) => void }) {
  const items: [AddKind, string, Icon][] = [
    ["rect", "Rectangle", Square],
    ["ellipse", "Glow", Circle],
    ["callout", "Callout", LineSegment],
    ["cursor", "Cursor", CursorIcon],
  ]
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-5">
      <ul className="grid grid-cols-2 gap-1.5">
        {items.map(([kind, name, I]) => (
          <li key={kind}>
            <button type="button" onClick={() => onAdd(kind)} className="device-tile">
              <I size={20} aria-hidden />
              <span className="truncate">{name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------------- add, on a phone: everything that goes into a scene, in one sheet ---------------- */

export function AddDrawer({ onAdd }: { onAdd: (kind: AddKind, d?: DeviceId) => void }) {
  return (
    <div className="pb-4">
      <div className="flex flex-col gap-0.5 px-3 pb-3 pt-1">
        <AddTile icon={TextT} name="Title" onClick={() => onAdd("text")} />
        <AddTile icon={ImageIcon} name="Picture or video" onClick={() => onAdd("image")} />
      </div>
      <ElementsDrawer onAdd={onAdd} />
    </div>
  )
}

/* ---------------- transitions ---------------- */

const FAMILY_ICON: Record<string, Icon> = { continuity: Shapes, cut: Scissors, crossing: ArrowsLeftRight, cover: Circle, effect: Lightning }
// a Studio cut shown in the colours of the transition engine's cut it's nearest to (the catalogue holds the colours)
const NEAREST: Record<SceneCut, Transition> = { cut: "snap", whip: "push", through: "push", iris: "iris", wipe: "wipe", dissolve: "dissolve", fade: "dissolve", push: "slide", zoom: "push", blur: "blur", flash: "flash" }
const lookOf = (t: SceneCut) => {
  const e = CATALOGUE[NEAREST[t]]
  return { colors: e.colors as [string, string], icon: FAMILY_ICON[e.family] ?? ArrowsLeftRight }
}

function CutCard({ name, blurb, colors, icon: I, on, note, onPick }: { name: string; blurb: string; colors: [string, string]; icon: Icon; on: boolean; note?: string; onPick: () => void }) {
  return (
    <li className="min-w-0">
      <button type="button" aria-pressed={on} onClick={onPick} title={note ? `${blurb} (${note})` : blurb} className="fx-card">
        <span className="fx-swatch" style={{ background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]})` }}>
          <I aria-hidden />
        </span>
        <span className="fx-name">{name}</span>
      </button>
    </li>
  )
}

/** The cut into the picked scene: a generated film's from the transition engine's catalogue (its own pick marked, any
    other set by hand, the film re-fitted), a Studio film's from the Studio's cuts. */
export function TransitionsDrawer({ comp, sel, setComp }: { comp: Comp; sel: Sel; setComp: (fn: (c: Comp) => Comp) => void }) {
  const i = Math.max(0, comp.scenes.findIndex((s) => s.id === sel.scene))
  const scene = comp.scenes[i]
  const cut = scene?.layers.find((l): l is ComponentLayer => l.kind === "component" && l.anim === "film-flow" && l.from !== undefined && !l.hidden)
  const o = cut ? flowOf(cut) : null
  if (!scene) return null
  if (i === 0 || (o && o.j === 0))
    return (
      <div className="px-4 pb-5">
        <p className="text-caption text-fg-3">The first scene has no cut into it. Pick a later scene.</p>
      </div>
    )
  const head = <p className="pb-4 text-caption text-fg-3">Into scene {i + 1}</p>
  if (o) {
    const { f, j } = o
    const now = compose(f).choices.transitions[j]
    const byHand = f.style?.transitions?.[j] ?? null
    const setCut = (t: Transition | null) => {
      const ts = Array.from({ length: f.scenes.length }, (_, k) => (k === j ? t : (f.style?.transitions?.[k] ?? null)))
      setComp((c) => recut(c, fit({ ...f, style: { ...(f.style ?? {}), transitions: ts } })))
    }
    return (
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {head}
        {byHand && (
          <button type="button" onClick={() => setCut(null)} className="mb-4 text-caption font-medium text-sel-ink hover:underline">
            Let the engine choose again
          </button>
        )}
        <ul className="fx-grid">
          {(Object.keys(CATALOGUE) as Transition[]).map((t) => {
            const e = CATALOGUE[t]
            return <CutCard key={t} name={e.name} blurb={e.blurb} colors={e.colors as [string, string]} icon={FAMILY_ICON[e.family] ?? ArrowsLeftRight} on={now === t} note={now === t && !byHand ? "the engine's pick" : undefined} onPick={() => setCut(t)} />
          })}
        </ul>
      </div>
    )
  }
  const set = (t: SceneCut) => setComp((c) => ({ ...c, scenes: c.scenes.map((s) => (s.id === scene.id ? { ...s, transition: t } : s)) }))
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
      {head}
      <ul className="fx-grid">
        {TRANSITIONS.map((t) => {
          const look = lookOf(t.id)
          return <CutCard key={t.id} name={t.name} blurb={t.hint} colors={look.colors} icon={look.icon} on={scene.transition === t.id} onPick={() => set(t.id)} />
        })}
      </ul>
    </div>
  )
}
