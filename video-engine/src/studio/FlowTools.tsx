// The Studio's tools for a scene of a flow film (a film the generator made: src/studio/compose.ts): draw that scene
// again (a new seed of its own; the rest of the film stays), and the transition engine's catalogue for the cut into it,
// the engine's own pick marked, any other set by hand. Every change re-fits the film and re-cuts its Studio scenes.
import { ArrowsClockwise } from "@phosphor-icons/react"
import type { Comp, ComponentLayer } from "./comp"
import { compose, fit, regenerate, type Transition } from "./compose"
import { starts, type Flow } from "./flow"
import { CATALOGUE } from "./transitions"

/** the flow a film-flow layer plays, and which of its scenes this layer shows (where it plays from) */
export function flowOf(cut: ComponentLayer): { f: Flow; j: number } | null {
  try {
    const f = JSON.parse(String((cut.values as Record<string, unknown> | undefined)?.spec ?? "")) as Flow
    const j = starts(f).findIndex((a) => Math.abs(a - (cut.from ?? 0)) < 0.02)
    return j >= 0 ? { f, j } : null
  } catch {
    return null
  }
}

/** every Studio scene of the film re-cut to a new flow: each one's length, where it plays from, the flow itself */
export function recut(c: Comp, next: Flow): Comp {
  const at = starts(next)
  return {
    ...c,
    scenes: c.scenes.map((sc) => {
      const L = sc.layers.find((l): l is ComponentLayer => l.kind === "component" && l.anim === "film-flow" && l.from !== undefined)
      const o = L && flowOf(L)
      if (!L || !o) return sc
      return { ...sc, duration: next.scenes[o.j].dur, layers: sc.layers.map((l) => (l === L ? { ...L, from: at[o.j], values: { ...(L.values as object), spec: JSON.stringify(next) } } : l)) }
    }),
  }
}

export function FlowSceneTools({ cut, setComp }: { cut: ComponentLayer; setComp: (fn: (c: Comp) => Comp) => void }) {
  const o = flowOf(cut)
  if (!o) return null
  const { f, j } = o
  const g = compose(f)
  const now = g.choices.transitions[j]
  const byHand = f.style?.transitions?.[j] ?? null
  const setCut = (t: Transition | null) => {
    const ts = Array.from({ length: f.scenes.length }, (_, k) => (k === j ? t : f.style?.transitions?.[k] ?? null))
    setComp((c) => recut(c, fit({ ...f, style: { ...(f.style ?? {}), transitions: ts } })))
  }
  return (
    <div className="mt-3">
      <button type="button" onClick={() => setComp((c) => recut(c, regenerate(f, j)))} className="press flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-body font-medium hover:bg-surface-2">
        Regenerate this scene
        <ArrowsClockwise size={16} className="text-fg-3" />
      </button>
      <p className="px-2.5 text-caption text-fg-3">A new take of its {f.scenes[j].kind === "engine" ? `${(f.scenes[j] as { engine: string }).engine} picture` : f.scenes[j].kind}: its angle, its look and the cut into it. The rest of the film stays.</p>
      {j > 0 && (
        <>
          <p className="flex items-baseline justify-between px-0.5 pb-2 pt-4 text-caption text-fg-3">
            <span>Into this scene</span>
            {byHand && (
              <button type="button" onClick={() => setCut(null)} className="press text-caption text-fg-3 hover:text-fg">
                Let the engine choose
              </button>
            )}
          </p>
          <div className="grid grid-cols-2 gap-x-2 gap-y-3">
            {(Object.keys(CATALOGUE) as Transition[]).map((t) => {
              const e = CATALOGUE[t]
              const on = now === t
              return (
                <button key={t} type="button" onClick={() => setCut(t)} aria-pressed={on} className={`press group text-left ${on ? "" : "opacity-80 hover:opacity-100"}`}>
                  <span className={`block h-14 rounded-md ${on ? "ring-2 ring-fg" : ""}`} style={{ background: `linear-gradient(135deg, ${e.colors[0]}, ${e.colors[1]})` }} />
                  <span className="mt-1.5 block text-caption font-medium text-fg">{e.name}{on && !byHand ? " · the engine's pick" : ""}</span>
                  <span className="block text-micro leading-snug text-fg-3">{e.blurb}</span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
