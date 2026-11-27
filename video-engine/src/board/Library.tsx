// The canvas's left panel: what goes onto the board. Videos (a template, playing; a blank video; the Artist), effects
// by what they do (each playing as itself), and your media. Drag any of them onto the board, or click: a video lands
// where you're looking, an effect goes onto the video that's picked (every title it fits) or beside it.
import { useMemo, useState, type DragEvent } from "react"
import { Check, MagnifyingGlass, PaintBrush, Plus, X, CaretDown } from "../icons"
import { Popover, WordTabs, closePopover } from "../ui"
import { Clip } from "../Home"
import { FilmPoster, madeOf } from "../FilmPoster"
import { CATEGORIES as FILM_KINDS } from "../refs"
import { TEMPLATES, type Template } from "../studio/comp"
import { MediaDrawer, type MediaItem } from "../studio/Drawers"
import { CATEGORIES, EFFECTS, type Category, type Effect } from "./effects"
import { EffectPreview } from "./previews"
import { DRAG_EFFECT, DRAG_MEDIA, DRAG_TEMPLATE } from "./dnd"


type Tab = "videos" | "effects" | "media"

export function CanvasLibrary(p: {
  product: string
  accent?: string
  /** the video that's picked on the board, if one is: a clicked effect goes onto it */
  picked: string | null
  onTemplate: (t: Template) => void
  onBlank: () => void
  onArtist: () => void
  onEffect: (e: Effect) => void
  onMedia: (m: MediaItem) => void
  setDragFx: (c: Category | null) => void
}) {
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const t = localStorage.getItem("anim-engine:lib-tab")
      return t === "effects" || t === "media" ? t : "videos"
    } catch {
      return "videos"
    }
  })
  const pick = (t: Tab) => {
    setTab(t)
    try {
      localStorage.setItem("anim-engine:lib-tab", t)
    } catch {
      // a private window: the panel opens on Videos next time
    }
  }
  return (
    <aside aria-label="Add to the canvas" className="ed-panel cv-lib shrink-0">
      <WordTabs
        label="Add to the canvas"
        value={tab}
        onChange={pick}
        options={[
          { value: "videos", label: "Videos" },
          { value: "effects", label: "Effects" },
          { value: "media", label: "Media" },
        ]}
        className="mx-4 mb-1 mt-3 shrink-0"
      />
      <div key={tab} className="tab-in flex min-h-0 flex-1 flex-col">
        {tab === "videos" ? <Videos {...p} /> : tab === "effects" ? <Effects {...p} /> : <Media {...p} />}
      </div>
    </aside>
  )
}

const Search = ({ q, setQ, label }: { q: string; setQ: (s: string) => void; label: string }) => (
  <label className="search h-8 min-w-0 flex-1 !px-2.5">
    <MagnifyingGlass size={14} aria-hidden />
    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={label} aria-label={label} />
    {q && (
      <button type="button" aria-label="Clear the search" onClick={() => setQ("")} className="grid h-5 w-5 place-items-center rounded text-fg-3 hover:text-fg">
        <X size={12} aria-hidden />
      </button>
    )}
  </label>
)

/* ---------------- videos ---------------- */

function Videos({ product, accent, onTemplate, onBlank, onArtist }: Parameters<typeof CanvasLibrary>[0]) {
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
    <>
      <div className="flex shrink-0 flex-col gap-0.5 px-3 pb-2">
        <button type="button" onClick={onBlank} className="add-row">
          <span aria-hidden className="add-glyph">
            <Plus size={17} />
          </span>
          <span className="block text-body font-medium">Blank video</span>
        </button>
        <button type="button" onClick={onArtist} className="add-row">
          <span aria-hidden className="add-glyph">
            <PaintBrush size={17} />
          </span>
          <span className="block text-body font-medium">Let the Artist direct</span>
        </button>
      </div>
      <div className="flex shrink-0 px-3 pb-2">
        <Search q={q} setQ={setQ} label="Search templates" />
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {!shown.length && <p className="px-1 pt-2 text-caption text-fg-3">No template called “{q.trim()}”.</p>}
        {shown.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <h3 className="cv-group">{g.name}</h3>
            <ul className="grid grid-cols-2 gap-2">
              {g.list.map((t, i) => (
                <li key={t.id} className="aspect-[16/10] min-w-0">
                  <button type="button" draggable onDragStart={(e) => drag(e, t)} onClick={() => onTemplate(t)} title={`${t.name}: drag it onto the canvas`} aria-label={`${t.name}: put it on the canvas`} className="tcard !rounded-lg">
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
    </>
  )
}

/* ---------------- effects ---------------- */

function Effects({ picked, onEffect, setDragFx }: Parameters<typeof CanvasLibrary>[0]) {
  const [q, setQ] = useState("")
  const [cat, setCat] = useState<Category | "all">("all")
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (e: Effect) => words.every((w) => `${e.name} ${e.hint} ${CATEGORIES.find((c) => c.id === e.cat)!.name}`.toLowerCase().includes(w))
  const groups = CATEGORIES.filter((c) => cat === "all" || c.id === cat)
    .map((c) => ({ ...c, list: EFFECTS.filter((e) => e.cat === c.id && matches(e)) }))
    .filter((g) => g.list.length)
  const on = cat === "all" ? null : CATEGORIES.find((c) => c.id === cat)!
  const drag = (e: DragEvent, fx: Effect) => {
    e.dataTransfer.setData(DRAG_EFFECT, fx.id)
    e.dataTransfer.effectAllowed = "copy"
    setDragFx(fx.cat)
  }
  return (
    <>
      <div className="flex shrink-0 items-center gap-1.5 px-3 pb-2">
        <Search q={q} setQ={setQ} label="Search effects" />
        <button type="button" popoverTarget="cv-fx-kind" aria-label={`Kind of effect: ${on?.name ?? "All"}`} className={`pick h-8 !px-2.5 ${on ? "on" : ""}`}>
          {on ? <i className="cv-dot" style={{ background: on.color }} aria-hidden /> : null}
          <span className="truncate">{on?.name ?? "All"}</span>
          <CaretDown size={13} aria-hidden />
        </button>
        <Popover id="cv-fx-kind" align="end" label="Kind of effect">
          <div role="menu" aria-label="Kind of effect" className="w-[240px] p-1.5">
            {[{ id: "all" as const, name: "All effects", color: "", line: "" }, ...CATEGORIES].map((c) => (
              <button
                key={c.id}
                type="button"
                role="menuitemradio"
                aria-checked={c.id === cat}
                onClick={(e) => {
                  setCat(c.id)
                  closePopover(e.currentTarget)
                }}
                className="pick-opt"
              >
                {c.color ? <i className="cv-dot" style={{ background: c.color }} aria-hidden /> : <span className="w-2" />}
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <span className="pick-n">{c.id === "all" ? EFFECTS.length : EFFECTS.filter((e) => e.cat === c.id).length}</span>
                <span className="grid w-4 place-items-center">{c.id === cat && <Check size={15} aria-hidden />}</span>
              </button>
            ))}
          </div>
        </Popover>
      </div>
      <p className="px-4 pb-1 text-caption leading-[1.45] text-fg-3">{picked ? "Click one to put it on the picked video, or drag it onto a title." : "Drag one onto a title, a video, or the canvas."}</p>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        {!groups.length && <p className="px-1 pt-2 text-caption text-fg-3">No effect called “{q.trim()}”.</p>}
        {groups.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <h3 className="cv-group">
              <i className="cv-dot" style={{ background: g.color }} aria-hidden />
              {g.name}
              <span className="cv-group-n">{g.list.length}</span>
            </h3>
            <ul className="grid grid-cols-2 gap-2">
              {g.list.map((fx) => (
                <li key={fx.id} className="min-w-0">
                  <button type="button" draggable onDragStart={(e) => drag(e, fx)} onDragEnd={() => setDragFx(null)} onClick={() => onEffect(fx)} title={fx.hint} className="cv-fx" style={{ "--k": g.color } as React.CSSProperties}>
                    <span className="cv-fx-shot">
                      <EffectPreview e={fx} text={fx.cat === "look" ? undefined : "Launch"} />
                    </span>
                    <span className="cv-fx-name">{fx.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}

/* ---------------- media ---------------- */

function Media({ onMedia }: Parameters<typeof CanvasLibrary>[0]) {
  return (
    <div className="flex min-h-0 flex-1 flex-col pt-1">
      <MediaDrawer
        onUse={onMedia}
        onDrag={(e, m) => {
          e.dataTransfer.setData(DRAG_MEDIA, JSON.stringify(m))
          e.dataTransfer.effectAllowed = "copy"
        }}
      />
    </div>
  )
}
