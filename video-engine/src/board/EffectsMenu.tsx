// The effects menu, over the dock: a search and "Save preset" at its top, then its sections, each folding (Basic,
// Motion, Color Correction, Stylize, a generated film's own), each a two-column grid of pills, and Generate effect at
// its foot. Click one to add it to the picked video (straight onto the picked title when it fits), or drag it onto a
// layer or a video. A few the engine doesn't draw yet are listed, and say so.
import { useMemo, useRef, useState, type CSSProperties, type DragEvent } from "react"
import { AiMagic, BookmarkSimple, CaretDown, MagnifyingGlass, X } from "../icons"
import { DRAG_EFFECT } from "./dnd"
import { EFFECTS, SECTIONS, effectOf, type Effect, type Section } from "./effects"
import type { Preset } from "./model"

const FOLDS = "anim-engine:fx-folds"
const readFolds = (): Section[] => {
  try {
    const v = JSON.parse(localStorage.getItem(FOLDS) || "[]")
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export function EffectsMenu(p: {
  /** laid out across the bottom panel (more columns), not over the dock */
  wide?: boolean
  presets: Preset[]
  /** the picked effect layer's name, if one is picked: its settings can be saved */
  saving: string | null
  onAdd: (e: Effect) => void
  onPreset: (x: Preset) => void
  onSave: (name: string) => void
  onDeletePreset: (id: string) => void
  onGenerate: () => void
  onDrag: (e: Effect | null) => void
}) {
  const [q, setQ] = useState("")
  const [folded, setFolded] = useState<Section[]>(readFolds)
  const [naming, setNaming] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const fold = (s: Section) =>
    setFolded((f) => {
      const next = f.includes(s) ? f.filter((x) => x !== s) : [...f, s]
      try {
        localStorage.setItem(FOLDS, JSON.stringify(next))
      } catch {
        // a private window: the menu opens unfolded next time
      }
      return next
    })
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const match = (e: Effect) => words.every((w) => `${e.name} ${e.hint} ${SECTIONS.find((s) => s.id === e.section)!.name}`.toLowerCase().includes(w))
  const groups = useMemo(() => SECTIONS.map((s) => ({ ...s, list: EFFECTS.filter((e) => e.section === s.id && match(e)) })).filter((g) => g.list.length), [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const presets = p.presets.filter((x) => {
    const e = effectOf(x.fx)
    return e && words.every((w) => `${x.name} ${e.name}`.toLowerCase().includes(w))
  })
  const drag = (ev: DragEvent, e: Effect) => {
    ev.dataTransfer.setData(DRAG_EFFECT, e.id)
    ev.dataTransfer.effectAllowed = "copy"
    p.onDrag(e)
  }
  const save = () => {
    if (naming !== null) p.onSave(naming)
    setNaming(null)
  }
  return (
    <div className={`fxm ${p.wide ? "fxm-wide" : ""}`} role={p.wide ? undefined : "dialog"} aria-label="Effects">
      <div className="fxm-top">
        <label className="fxm-search">
          <MagnifyingGlass size={14} aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search effects" aria-label="Search effects" autoFocus={!p.wide} />
          {q && (
            <button type="button" aria-label="Clear the search" onClick={() => setQ("")}>
              <X size={12} aria-hidden />
            </button>
          )}
        </label>
        {naming === null ? (
          <button
            type="button"
            className="fxm-pill fxm-save"
            disabled={!p.saving}
            title={p.saving ? `Save ${p.saving}'s settings as a preset` : "Pick an effect layer to save its settings"}
            onClick={() => {
              setNaming(`${p.saving} ${p.presets.filter((x) => x.name.startsWith(p.saving ?? "")).length + 1}`)
              requestAnimationFrame(() => nameRef.current?.select())
            }}
          >
            <BookmarkSimple size={15} aria-hidden />
            Save preset
          </button>
        ) : (
          <input
            ref={nameRef}
            className="fxm-name"
            value={naming}
            aria-label="The preset's name"
            onChange={(e) => setNaming(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") save()
              if (e.key === "Escape") setNaming(null)
            }}
          />
        )}
      </div>
      <div className="fxm-body bd-scroll scroll-thin">
        {presets.length > 0 && (
          <section aria-label="Your presets">
            <h3 className="fxm-h">Your presets</h3>
            <ul className="fxm-grid">
              {presets.map((x) => {
                const e = effectOf(x.fx)!
                return (
                  <li key={x.id} className="relative min-w-0">
                    <button type="button" className="fxm-pill" title={`${e.name}: ${x.name}`} onClick={() => p.onPreset(x)} draggable onDragStart={(ev) => drag(ev, e)} onDragEnd={() => p.onDrag(null)}>
                      <e.icon size={16} aria-hidden style={{ color: SECTIONS.find((s) => s.id === e.section)!.color }} />
                      <span className="truncate">{x.name}</span>
                    </button>
                    <button type="button" className="fxm-x" aria-label={`Delete the preset ${x.name}`} onClick={() => p.onDeletePreset(x.id)}>
                      <X size={11} aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {!groups.length && !presets.length && <p className="fxm-none">No effect called “{q.trim()}”.</p>}
        {groups.map((g) => {
          const open = words.length > 0 || !folded.includes(g.id)
          return (
            <section key={g.id} aria-label={g.name}>
              <h3>
                <button type="button" className="fxm-h" aria-expanded={open} onClick={() => fold(g.id)}>
                  <CaretDown size={12} aria-hidden className="fxm-caret" />
                  {g.name}
                </button>
              </h3>
              {open && (
                <ul className="fxm-grid">
                  {g.list.map((e) => (
                    <li key={e.id} className="min-w-0">
                      <button
                        type="button"
                        className="fxm-pill"
                        disabled={e.soon}
                        draggable={!e.soon}
                        onDragStart={(ev) => drag(ev, e)}
                        onDragEnd={() => p.onDrag(null)}
                        onClick={() => p.onAdd(e)}
                        title={e.soon ? `${e.name}: coming soon. ${e.hint}` : e.hint}
                        style={{ "--k": g.color } as CSSProperties}
                      >
                        <e.icon size={16} aria-hidden className="fxm-glyph" />
                        <span className="truncate">{e.name}</span>
                        {e.soon && <span className="fxm-soon">Soon</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
        <div className="fxm-grid fxm-foot">
          <button type="button" className="fxm-pill fxm-ai" onClick={p.onGenerate}>
            <AiMagic size={16} aria-hidden />
            Generate effect
          </button>
        </div>
      </div>
    </div>
  )
}
