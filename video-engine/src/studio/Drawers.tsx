// The film editor's left side: a rail of drawers on the ground (each a glyph with its name under it), and the open one
// beside it as a panel. Layers (the scenes and what's in them), Add (a title, a shape, a picture, a device…), Templates
// (a whole film to start from, as posters), Transitions (the cut into the picked scene, as cards) and the Kit (titles,
// grounds and shots studied from films). Pressing the open drawer's glyph again closes it.
import { useMemo, type ReactNode } from "react"
import { ArrowsLeftRight, Circle, CubeTransparent, Cursor as CursorIcon, DeviceMobile, Drop, FilmSlate, Image as ImageIcon, Lightning, LineSegment, PaintBrush, Plus, Scissors, Shapes, Square, SquaresFour, Stack, TextT, X } from "@phosphor-icons/react"
import { DEVICES, type DeviceId } from "../devices"
import { Tip, type Icon } from "../ui"
import { FilmPoster } from "../FilmPoster"
import { CATEGORIES } from "../refs"
import { TEMPLATES, TRANSITIONS, type Comp, type ComponentLayer, type Template, type Transition as SceneCut } from "./comp"
import { compose, fit, type Transition } from "./compose"
import { flowOf, recut } from "./FlowTools"
import { CATALOGUE } from "./transitions"
import type { AddKind } from "./Layers"
import type { Sel } from "./Stage"

export type DrawerId = "layers" | "add" | "templates" | "transitions" | "kit"
const DRAWERS: { id: DrawerId; label: string; title: string; icon: Icon }[] = [
  { id: "layers", label: "Layers", title: "Layers", icon: Stack },
  { id: "add", label: "Add", title: "Add to the scene", icon: Plus },
  { id: "templates", label: "Templates", title: "Templates", icon: FilmSlate },
  { id: "transitions", label: "Cuts", title: "Transitions", icon: ArrowsLeftRight },
  { id: "kit", label: "Kit", title: "Kit", icon: Shapes },
]
export const drawerTitle = (id: DrawerId) => DRAWERS.find((d) => d.id === id)?.title ?? ""

/** The rail down the editor's edge: one glyph per drawer, the open one on a soft fill, the Artist last. */
export function EditorRail({ open, onOpen, onArtist }: { open: DrawerId | null; onOpen: (d: DrawerId | null) => void; onArtist?: () => void }) {
  return (
    <nav aria-label="Drawers" className="rail">
      {DRAWERS.map((d) => (
        <button key={d.id} type="button" aria-pressed={open === d.id} onClick={() => onOpen(open === d.id ? null : d.id)} className="rail-item">
          <d.icon aria-hidden />
          {d.label}
        </button>
      ))}
      {onArtist && (
        <>
          <span aria-hidden className="my-1.5 h-px w-6 bg-line-strong" />
          <Tip label="The Artist directs a whole film from your product" side="right">
            <button type="button" onClick={onArtist} className="rail-item">
              <PaintBrush aria-hidden />
              Direct
            </button>
          </Tip>
        </>
      )}
    </nav>
  )
}

/** A drawer: its name big at its top, a way to close it, then what's in it. */
export function Drawer({ id, onClose, children, width = 296, over }: { id: DrawerId; onClose: () => void; children: ReactNode; width?: number; /** on a narrow window: over the stage, beside the rail, instead of pushing it aside */ over?: boolean }) {
  return (
    <aside aria-label={drawerTitle(id)} className={`ed-panel shrink-0 ${over ? "absolute bottom-2 top-0 z-[35] shadow-[var(--shadow-3)]" : ""}`} style={{ width, ...(over ? { left: "var(--rail-w)" } : {}) }}>
      <div className="flex h-12 shrink-0 items-center gap-2 pl-4 pr-2">
        <h2 className="panel-title mr-auto">{drawerTitle(id)}</h2>
        <button type="button" aria-label="Close the drawer" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-md text-fg-3 transition-colors duration-100 hover:bg-hover hover:text-fg">
          <X size={14} aria-hidden />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </aside>
  )
}

/* ---------------- add ---------------- */

const ADDS: [AddKind, string, string, Icon][] = [
  ["scene", "Scene", "A new shot after this one, with the same devices", FilmSlate],
  ["text", "Title", "Words on the frame, set in your type", TextT],
  ["image", "Picture", "A screenshot, a photo or a video", ImageIcon],
  ["component", "Component", "A live piece of your product", SquaresFour],
  ["breakdown", "Breakdown", "A screen taken apart into its components", CubeTransparent],
  ["callout", "Callout", "A label with a line to a point", LineSegment],
  ["rect", "Rectangle", "Filled with a colour or gradients", Square],
  ["ellipse", "Ellipse", "A dot, an orb, a glow", Circle],
  ["cursor", "Cursor", "A pointer that moves and clicks", CursorIcon],
]

export function AddDrawer({ onAdd }: { onAdd: (kind: AddKind, d?: DeviceId) => void }) {
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4">
      <ul className="flex flex-col gap-0.5">
        {ADDS.map(([kind, name, line, I]) => (
          <li key={kind}>
            <button type="button" onClick={() => onAdd(kind)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-100 hover:bg-hover">
              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-subtle text-fg-2">
                <I size={16} />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-medium">{name}</span>
                <span className="block truncate text-caption text-fg-3">{line}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="px-2 pb-1.5 pt-5 text-caption font-medium text-fg-3">A device</p>
      <ul className="flex flex-col gap-0.5">
        {DEVICES.map((d) => (
          <li key={d.id}>
            <button type="button" onClick={() => onAdd("device", d.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-body transition-colors duration-100 hover:bg-hover">
              <DeviceMobile size={16} aria-hidden className="shrink-0 text-fg-3" />
              {d.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------------- templates ---------------- */

export function TemplatesDrawer({ product, accent, onPick }: { product: string; accent?: string; onPick: (t: Template) => void }) {
  const groups = useMemo(() => {
    const all = TEMPLATES.filter((t) => t.category)
    return [
      { id: "motion", name: "Motion styles", list: all.filter((t) => t.group === "motion") },
      { id: "engine", name: "Engines", list: all.filter((t) => t.group === "engine") },
      ...CATEGORIES.film.map((c) => ({ id: c.id, name: c.name, list: all.filter((t) => !t.group && t.category === c.id) })),
    ].filter((g) => g.list.length)
  }, [])
  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5">
      <p className="pb-4 text-caption text-fg-3">A whole film made from your product. It replaces this one; Undo brings it back.</p>
      {groups.map((g) => (
        <section key={g.id} aria-label={g.name} className="pb-6">
          <h3 className="pb-2.5 text-caption font-semibold text-fg-2">{g.name}</h3>
          <ul className="fx-grid">
            {g.list.map((t) => (
              <li key={t.id} className="min-w-0">
                <button type="button" onClick={() => onPick(t)} className="poster" title={t.hint}>
                  <span className="poster-shot !rounded-lg">
                    <FilmPoster bare t={t} product={product} accent={accent} />
                  </span>
                  <span className="poster-name !mt-1.5 !text-caption">{t.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/* ---------------- transitions ---------------- */

const FAMILY_ICON: Record<string, Icon> = { continuity: Shapes, cut: Scissors, crossing: ArrowsLeftRight, cover: Circle, effect: Lightning }
// the classic cuts: a swatch each, in the colours of what they do
const SCENE_CUT_LOOK: Record<SceneCut, { colors: [string, string]; icon: Icon }> = {
  cut: { colors: ["#1b1b1f", "#e9e9ec"], icon: Scissors },
  whip: { colors: ["#c8d7ff", "#3554d1"], icon: ArrowsLeftRight },
  through: { colors: ["#bfe3ff", "#2a7de1"], icon: ArrowsLeftRight },
  iris: { colors: ["#ffe1c2", "#e0782c"], icon: Circle },
  wipe: { colors: ["#fff6cf", "#d6a316"], icon: Drop },
  dissolve: { colors: ["#9fb3bd", "#4c5a63"], icon: Shapes },
  fade: { colors: ["#2a2a30", "#08080a"], icon: Drop },
  push: { colors: ["#d7f5e9", "#2fa37a"], icon: ArrowsLeftRight },
  zoom: { colors: ["#e6d9ff", "#7a4fe0"], icon: Circle },
  blur: { colors: ["#c9d3e6", "#7f93b8"], icon: Drop },
  flash: { colors: ["#ffd1e6", "#e0367f"], icon: Lightning },
}

function CutCard({ name, blurb, colors, icon: I, on, note, onPick }: { name: string; blurb: string; colors: [string, string]; icon: Icon; on: boolean; note?: string; onPick: () => void }) {
  return (
    <li className="min-w-0">
      <button type="button" aria-pressed={on} onClick={onPick} className="fx-card">
        <span className="fx-swatch" style={{ background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]})` }}>
          <I aria-hidden />
        </span>
        <span className="fx-name">
          {name}
          {note && <span className="font-normal text-fg-3"> · {note}</span>}
        </span>
        <span className="fx-blurb">{blurb}</span>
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
        <p className="rounded-lg bg-subtle px-3 py-3 text-caption text-fg-2">The first scene opens the film: pick a later scene to set the cut into it.</p>
      </div>
    )
  const head = (
    <p className="pb-4 text-caption text-fg-3">
      Into scene {i + 1}, <span className="text-fg-2">{scene.name}</span>
    </p>
  )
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
          const look = SCENE_CUT_LOOK[t.id]
          return <CutCard key={t.id} name={t.name} blurb={t.hint} colors={look.colors} icon={look.icon} on={scene.transition === t.id} onPick={() => set(t.id)} />
        })}
      </ul>
    </div>
  )
}
