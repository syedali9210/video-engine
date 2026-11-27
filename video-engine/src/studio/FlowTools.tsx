// The Studio's tools for a scene of a flow film (a film the generator made: src/studio/compose.ts).
//   A new take   the scene drawn again on its own (steer.ts retake): a new seed, its failing gates switched until they
//                pass, never the take it replaces (compared element by element; another seed when alike). The film
//                is re-fitted and re-cut, the scene is rendered on its own (small and quick) and played here, with
//                what changed in words and every switch the gates made. The last take is one click away.
//   The cut      the cut into the scene, the transition engine's pick or one set by hand: changed in the editor's
//                Transitions drawer.
import { useEffect, useRef, useState } from "react"
import { ArrowCounterClockwise, ArrowsClockwise, CheckCircle, WarningCircle } from "../icons"
import type { Comp, ComponentLayer } from "./comp"
import { compose } from "./compose"
import { starts, type Flow } from "./flow"
import { retake, type Retake } from "./steer"
import { runTool } from "./chatRun"
import { GROUND_TONES } from "./graph"
import { Segmented } from "../ui"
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

/** every Studio scene of the film re-cut to a new flow: each one's length, where it plays from, the flow itself. A
    video combined from several generated films (the canvas's Combine) marks each film's plan with its `part`: only the
    scenes of the film being changed are re-cut. */
export function recut(c: Comp, next: Flow): Comp {
  const at = starts(next)
  const part = (next as Flow & { part?: string }).part
  return {
    ...c,
    scenes: c.scenes.map((sc) => {
      const L = sc.layers.find((l): l is ComponentLayer => l.kind === "component" && l.anim === "film-flow" && l.from !== undefined)
      const o = L && flowOf(L)
      if (!L || !o || (o.f as Flow & { part?: string }).part !== part) return sc
      return { ...sc, duration: next.scenes[o.j].dur, layers: sc.layers.map((l) => (l === L ? { ...L, from: at[o.j], values: { ...(L.values as object), spec: JSON.stringify(next) } } : l)) }
    }),
  }
}

type Take = { r: Retake; before: Flow; n: number; video?: string; progress: number; error?: string }
// a scene's take outlives the inspector (drawn again for every pick), and so does its render: kept by the scene's layer,
// with a ticket per render so a later take's render wins over an earlier one still running
const TAKES = new Map<string, Take>()
const TICKETS = new Map<string, number>()

export function FlowSceneTools({ cut, comp, setComp, previewScene, openCuts }: { cut: ComponentLayer; comp: Comp; setComp: (fn: (c: Comp) => Comp) => void; previewScene?: (c: Comp, i: number, progress?: (f: number) => void) => Promise<string>; openCuts?: () => void }) {
  const o = flowOf(cut)
  const key = `${cut.id}`
  const [take, setTakeState] = useState<Take | null>(() => TAKES.get(key) ?? null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    // a render that finished while the inspector showed something else
    setTakeState(TAKES.get(key) ?? null)
    return () => {
      alive.current = false
    }
  }, [key])
  const setTake = (t: Take | null) => {
    if (t) TAKES.set(key, t)
    else TAKES.delete(key)
    if (alive.current) setTakeState(t)
  }
  const nextTicket = () => {
    const n = (TICKETS.get(key) ?? 0) + 1
    TICKETS.set(key, n)
    return n
  }
  if (!o) return null
  const { f, j } = o
  const g = compose(f)
  const cutIn = g.choices.transitions[j]
  const byHand = f.style?.transitions?.[j] ?? null
  const kind = f.scenes[j].kind === "engine" ? `${(f.scenes[j] as { engine: string }).engine} picture` : f.scenes[j].kind
  const sceneIndex = (c: Comp) => c.scenes.findIndex((s) => s.layers.some((l) => l.id === cut.id))

  // the scene rendered on its own, small and quick; a later take's render wins over an earlier one still running
  const render = (next: Comp, t: Take) => {
    if (!previewScene) return
    const mine = nextTicket()
    const current = () => TICKETS.get(key) === mine
    const i = sceneIndex(next)
    let last: Take = { ...t, video: undefined, error: undefined, progress: 0 }
    setTake(last)
    previewScene(next, i, (p) => {
      if (!current()) return
      last = { ...last, progress: p }
      setTake(last)
    }).then(
      (url) => current() && setTake({ ...last, video: url, progress: 1 }),
      (e: Error) => current() && setTake({ ...last, error: e.message }),
    )
  }
  const newTake = () => {
    const r = retake(f, j)
    const next = recut(comp, r.flow)
    setComp(() => next)
    const t: Take = { r, before: f, n: (take?.n ?? 1) + 1, progress: 0 }
    setTake(t)
    render(next, t)
  }
  const back = () => {
    if (!take) return
    nextTicket()
    setComp((c) => recut(c, take.before))
    setTake(null)
  }
  const gateLines = take ? take.r.log.filter((l) => !/^kept take/.test(l)) : []
  const here = f.scenes[j]
  const said = here.kind === "words" ? here.text : here.kind === "brand" ? here.name : here.kind === "end" ? `${here.lead} ${here.tail}` : here.kind === "engine" && here.words?.length ? here.words[0] : null
  const apply = (name: string, input: Record<string, unknown>) => {
    const i = sceneIndex(comp)
    if (i < 0) return
    const done = runTool(name, { scene: i + 1, ...input }, { comp, sel: { scene: comp.scenes[i].id } })
    if (!done.error) setComp(() => done.comp)
  }
  return (
    <div className="mt-3">
      {said !== null && <WordsField key={`${cut.id}:${said}`} value={said} onCommit={(text) => text !== said && apply("set_words", { text })} />}
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-body text-fg-2">Ground</span>
        <Segmented<string> size="sm" label="Ground" value={here.ground.tone} onChange={(tone) => apply("set_ground", { tone })} options={GROUND_TONES.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} />
      </div>
      <div className="mt-4">
      <button type="button" onClick={newTake} className="btn btn-2 flex h-9 w-full items-center justify-center gap-2 rounded-lg text-body font-medium">
        <ArrowsClockwise size={15} aria-hidden />
        {take ? "Another take" : "Regenerate this scene"}
      </button>

      {take && (
        <div className="mt-3">
          <div className="take">
            {take.video ? (
              <video key={take.video} src={take.video} autoPlay loop muted playsInline aria-label={`Take ${take.n} of this scene`} />
            ) : take.error ? (
              <div className="take-wait px-4">{take.error}</div>
            ) : previewScene ? (
              <>
                <div className="take-wait">Rendering take {take.n}{take.progress > 0 ? ` · ${Math.round(take.progress * 100)}%` : "…"}</div>
                <div className="take-bar">
                  <span style={{ width: `${Math.round(take.progress * 100)}%` }} />
                </div>
              </>
            ) : (
              <div className="take-wait px-4">Play the film to see the new take: renders need the engine's server.</div>
            )}
          </div>
          <p className="mt-2.5 flex items-center gap-1.5 text-body font-medium">
            {take.r.passes ? <CheckCircle size={15} weight="fill" aria-hidden className="text-good" /> : <WarningCircle size={15} weight="fill" aria-hidden className="text-warn" />}
            Take {take.n}
            <span className="font-normal text-fg-3">· {take.r.passes ? "passes every gate" : `${take.r.here.length} ${take.r.here.length === 1 ? "finding" : "findings"} left`}</span>
          </p>
          <ul className="mt-1.5 space-y-1 text-caption text-fg-2">
            {take.r.changed.map((c) => (
              <li key={c} className="flex gap-1.5">
                <span aria-hidden className="text-fg-3">–</span>
                <span>{c[0].toUpperCase() + c.slice(1)}</span>
              </li>
            ))}
            {take.r.here.map((x) => (
              <li key={x.text} className="flex gap-1.5 text-warn-ink">
                <span aria-hidden>–</span>
                <span>{x.text}</span>
              </li>
            ))}
          </ul>
          {gateLines.length > 0 && (
            <details className="mt-2 text-caption">
              <summary className="cursor-pointer text-fg-3 hover:text-fg">What the gates did · {gateLines.length}</summary>
              <ol className="mt-1.5 space-y-1 text-fg-3">
                {gateLines.map((l, k) => (
                  <li key={k}>{l}</li>
                ))}
              </ol>
            </details>
          )}
          {take.r.elsewhere.length > 0 && <p className="mt-2 text-caption text-fg-3">{take.r.elsewhere.length} {take.r.elsewhere.length === 1 ? "finding" : "findings"} elsewhere in the film, left as they were.</p>}
          <div className="mt-2.5 flex items-center gap-4">
            <button type="button" onClick={back} className="flex items-center gap-1.5 text-caption font-medium text-fg-2 hover:text-fg">
              <ArrowCounterClockwise size={13} aria-hidden />
              Back to the last take
            </button>
            {take.error && previewScene && (
              <button type="button" onClick={() => render(comp, take)} className="text-caption font-medium text-fg-2 hover:text-fg">
                Render again
              </button>
            )}
          </div>
        </div>
      )}

      {j > 0 && (
        <div className="mt-4 flex items-baseline justify-between gap-3">
          <span className="text-body text-fg-2">Into this scene</span>
          <span className="min-w-0 truncate text-right text-body">
            {cutIn ? CATALOGUE[cutIn]?.name ?? cutIn : "None"}
            <span className="text-fg-3">{byHand ? " · by hand" : " · the engine's pick"}</span>
          </span>
        </div>
      )}
      {j > 0 && openCuts && (
        <button type="button" onClick={openCuts} className="mt-1 text-caption font-medium text-sel-ink hover:underline">
          Change the cut
        </button>
      )}
      </div>
    </div>
  )
}

/** A scene's words, typed over: taken when Enter is pressed or the field is left. */
function WordsField({ value, onCommit }: { value: string; onCommit: (text: string) => void }) {
  const [text, setText] = useState(value)
  const take = () => text.trim() && onCommit(text.trim())
  return (
    <label className="block">
      <span className="sr-only">What the scene says</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={take}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        className="h-8 w-full rounded-md bg-subtle px-2.5 text-body outline-none focus:shadow-[0_0_0_2px_var(--focus)]"
      />
    </label>
  )
}
