// Studio — the timeline's tracks for the scene that's picked, under the scenes in the one timeline: one track per layer,
// its life as a bar under its scene's clip (the same ruler, the same playhead as every track), its In and Out as
// blocks on it, and the picked layer opened into a track per animated property with its animation blocks. Drag a
// block to move it, drag its edges to stretch it; it snaps to other blocks' edges and to twentieths of a second.
import { useRef, useState, type CSSProperties, type PointerEvent as RPE } from "react"
import { Eye, EyeSlash, PaintBucket } from "../icons"
import { PROPS, moving, type Layer, type MovingLayer, type Prop, type Scene, type Tween } from "./comp"
import { kStyle, kindOf, layerIcon, layerName } from "./Layers"

type Target = { layer: string; what: "in" | "out" | string }
type Draft = Target & { at: number; dur: number }
type Grab = Target & { mode: "move" | "start" | "end"; x: number; at: number; dur: number; moved: boolean }

/** the tracks' label column (px): the scenes track's too, so every lane starts at the same x */
export const LABEL = 128
const r2 = (x: number) => Math.round(x * 100) / 100

export function Lanes({
  scene,
  start,
  len,
  pps: perSecond,
  sel,
  setSel,
  update,
  toggle,
  bg,
  onBackground,
}: {
  scene: Scene
  /** when the scene starts in the composition, seconds */
  start: number
  /** the whole film's length, seconds: the scene's tracks sit where its clip does */
  len: number
  /** pixels per second along the timeline as it's zoomed */
  pps: number
  sel?: string
  setSel: (layer: string) => void
  update: (layer: string, patch: Partial<MovingLayer>) => void
  /** hide a layer from the film, or show it again */
  toggle: (layer: string) => void
  /** the background is what's picked */
  bg: boolean
  onBackground: () => void
}) {
  const D = Math.max(0.1, scene.duration)
  const [draft, setDraft] = useState<Draft | null>(null)
  const grab = useRef<Grab | null>(null)
  // every moving layer, front first; a hidden one stays, dimmed, so it can be shown again
  const layers = [...scene.layers].reverse().filter((l): l is MovingLayer => moving(l))
  const order = scene.layers.filter((l) => l.kind !== "device" && !l.hidden)
  const auto = (l: MovingLayer) => 0.25 + 0.12 * order.indexOf(l)
  const pps = () => Math.max(1, perSecond)
  const pct = (t: number) => `${(t / D) * 100}%`
  // the scene's window along the whole film: every track of it sits under its clip
  const win: CSSProperties = { left: `${(start / Math.max(0.1, len)) * 100}%`, width: `calc(${(D / Math.max(0.1, len)) * 100}% - 2px)` }

  /** every block's time span now (with the one being dragged at its draft place) */
  const spans = (l: MovingLayer) => {
    const inT = { at: l.entry?.at ?? auto(l), dur: l.entry?.dur ?? 0.9 }
    const out = l.exit ? { at: l.exit.at, dur: l.exit.dur } : null
    const d = (what: string, x: { at: number; dur: number }) => (draft && draft.layer === l.id && draft.what === what ? { at: draft.at, dur: draft.dur } : x)
    return { in: l.enter !== "none" ? d("in", inT) : null, out: out && d("out", out), tweens: (l.tweens ?? []).map((t) => ({ t, ...d(t.id, t) })) }
  }
  /** edges to snap to: the playhead's place isn't known here, so 0, the end, and every other block's edges */
  const edges = (skip: Target) => {
    const out = [0, D]
    for (const l of layers) {
      const s = spans(l)
      for (const [what, x] of [["in", s.in], ["out", s.out], ...s.tweens.map((y) => [y.t.id, y] as const)] as const) {
        if (!x || (l.id === skip.layer && what === skip.what)) continue
        out.push(x.at, x.at + x.dur)
      }
    }
    return out
  }
  const snap = (t: number, skip: Target) => {
    const px = pps()
    for (const e of edges(skip)) if (Math.abs(e - t) * px < 6) return e
    return Math.round(t * 20) / 20
  }

  const down = (e: RPE, l: MovingLayer, what: string, mode: Grab["mode"], at: number, dur: number) => {
    e.stopPropagation()
    if (e.button !== 0) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    grab.current = { layer: l.id, what, mode, x: e.clientX, at, dur, moved: false }
    setSel(l.id)
  }
  const move = (e: RPE) => {
    const g = grab.current
    if (!g) return
    const dt = (e.clientX - g.x) / pps()
    if (!g.moved && Math.abs(e.clientX - g.x) < 3) return
    g.moved = true
    let at = g.at
    let dur = g.dur
    if (g.mode === "move") at = Math.min(D - 0.05, Math.max(0, snap(g.at + dt, g)))
    else if (g.mode === "start") {
      const end = g.at + g.dur
      at = Math.min(end - 0.05, Math.max(0, snap(g.at + dt, g)))
      dur = end - at
    } else dur = Math.max(0.05, snap(g.at + g.dur + dt, g) - g.at)
    setDraft({ layer: g.layer, what: g.what, at: r2(at), dur: r2(dur) })
  }
  const up = () => {
    const g = grab.current
    grab.current = null
    const d = draft
    setDraft(null)
    if (!g || !g.moved || !d) return
    const l = layers.find((x) => x.id === g.layer)
    if (!l) return
    if (g.what === "in") update(l.id, { entry: { at: d.at, dur: d.dur, ease: l.entry?.ease } })
    else if (g.what === "out" && l.exit) update(l.id, { exit: { ...l.exit, at: d.at, dur: d.dur } })
    else update(l.id, { tweens: (l.tweens ?? []).map((t) => (t.id === g.what ? { ...t, at: d.at, dur: d.dur } : t)) })
  }

  // every animation block is violet, the colour of motion, firmer on the picked layer
  const block = (l: MovingLayer, what: string, x: { at: number; dur: number }, label: string, h: string) => (
    <div
      key={what}
      role="slider"
      tabIndex={0}
      aria-label={`${layerName(l)}: ${label}, from ${x.at.toFixed(2)} s for ${x.dur.toFixed(2)} s. Arrow keys move it, Shift with arrows stretches it`}
      aria-valuemin={0}
      aria-valuemax={D}
      aria-valuenow={x.at}
      onPointerDown={(e) => down(e, l, what, "move", x.at, x.dur)}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
        e.preventDefault()
        const by = e.key === "ArrowLeft" ? -0.05 : 0.05
        const at = e.shiftKey ? x.at : Math.max(0, x.at + by)
        const dur = e.shiftKey ? Math.max(0.05, x.dur + by) : x.dur
        if (what === "in") update(l.id, { entry: { at, dur, ease: l.entry?.ease } })
        else if (what === "out" && l.exit) update(l.id, { exit: { ...l.exit, at, dur } })
        else update(l.id, { tweens: (l.tweens ?? []).map((t) => (t.id === what ? { ...t, at, dur } : t)) })
      }}
      className={`group/b absolute top-1/2 flex -translate-y-1/2 cursor-grab touch-none items-center overflow-hidden rounded-[5px] px-1.5 text-micro font-medium outline-none focus-visible:ring-2 focus-visible:ring-sel active:cursor-grabbing ${sel === l.id ? "k-block-on" : "k-block"} ${h}`}
      style={{ ...kStyle("motion"), left: pct(x.at), width: `max(10px, ${(x.dur / D) * 100}%)` }}
    >
      <span className="pointer-events-none truncate">{label}</span>
      {(["start", "end"] as const).map((m) => (
        <span
          key={m}
          aria-hidden
          onPointerDown={(e) => down(e, l, what, m, x.at, x.dur)}
          onPointerMove={move}
          onPointerUp={up}
          className={`absolute inset-y-0 w-2 cursor-ew-resize opacity-0 group-hover/b:opacity-100 ${m === "start" ? "left-0" : "right-0"}`}
          style={{ background: "linear-gradient(90deg, color-mix(in oklab, var(--k) 70%, transparent), transparent)", transform: m === "end" ? "scaleX(-1)" : undefined }}
        />
      ))}
    </div>
  )

  const name = (p: Prop) => PROPS.find((x) => x.id === p)!.name
  // a track's label: its kind, its name, and an eye that hides it from the film (and shows it again)
  const label = (l: Layer, on: boolean) => {
    const I = layerIcon(l)
    return (
      <div className="tl2-label group/l">
        <button type="button" onClick={() => setSel(l.id)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          <I size={13} aria-hidden className={`shrink-0 ${l.hidden ? "text-fg-3" : "k-ink"}`} style={kStyle(kindOf(l))} />
          <span className={`truncate ${l.hidden ? "text-fg-3 line-through" : on ? "text-fg" : ""}`}>{layerName(l)}</span>
        </button>
        <button type="button" aria-label={l.hidden ? `Show ${layerName(l)}` : `Hide ${layerName(l)}`} aria-pressed={!!l.hidden} onClick={() => toggle(l.id)} className="grid h-5 w-5 shrink-0 place-items-center rounded text-fg-3 transition-colors duration-100 hover:text-fg">
          {l.hidden ? <EyeSlash size={12} aria-hidden /> : <Eye size={12} aria-hidden />}
        </button>
      </div>
    )
  }
  const devices = scene.layers.filter((l) => l.kind === "device")
  return (
    <div className="select-none" onPointerMove={move} onPointerUp={up}>
      {layers.map((l) => {
        const s = spans(l)
        const on = sel === l.id
        const props = [...new Set((l.tweens ?? []).map((t) => t.prop))]
        return (
          <div key={l.id} className={l.hidden ? "opacity-50" : ""}>
            <div className={`tl2-row ${on ? "on" : ""}`}>
              {label(l, on)}
              <div className="tl2-lane" onPointerDown={() => setSel(l.id)}>
                <div className="tl2-win" style={win}>
                  {/* the layer is on screen the whole scene: its life as a bar in its kind's colour */}
                  <span aria-hidden className={`absolute inset-x-0 top-1/2 h-[20px] -translate-y-1/2 rounded-[5px] ${on ? "k-track-on" : "k-track"}`} style={kStyle(kindOf(l))} />
                  {s.in && block(l, "in", s.in, `In · ${l.enter}`, "h-[20px]")}
                  {s.out && block(l, "out", s.out, `Out · ${l.exit!.kind}`, "h-[20px]")}
                  {!on && s.tweens.map(({ t, at, dur }) => <span key={t.id} aria-hidden className="absolute bottom-0.5 h-[3px] rounded-full bg-k-motion" style={{ left: pct(at), width: pct(dur) }} />)}
                </div>
              </div>
            </div>
            {on &&
              props.map((p) => (
                <div key={p} className="tl2-row sub">
                  <div className="tl2-label pl-6">
                    <span aria-hidden className="h-1.5 w-1.5 shrink-0 rotate-45 rounded-[1px] bg-k-motion" />
                    <span className="truncate">{name(p)}</span>
                  </div>
                  <div className="tl2-lane">
                    <div className="tl2-win" style={win}>
                      {s.tweens
                        .filter(({ t }) => t.prop === p)
                        .map(({ t, at, dur }: { t: Tween; at: number; dur: number }) => block(l, t.id, { at, dur }, name(p), "h-4"))}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )
      })}
      {/* the devices stand the whole scene */}
      {devices.map((l) => (
        <div key={l.id} className={`tl2-row ${sel === l.id ? "on" : ""} ${l.hidden ? "opacity-50" : ""}`}>
          {label(l, sel === l.id)}
          <div className="tl2-lane" onPointerDown={() => setSel(l.id)}>
            <div className="tl2-win" style={win}>
              <span aria-hidden className={`absolute inset-x-0 top-1/2 h-[20px] -translate-y-1/2 rounded-[5px] ${sel === l.id ? "k-track-on" : "k-track"}`} style={kStyle("device")} />
            </div>
          </div>
        </div>
      ))}
      {/* what everything stands on: the scene's background */}
      <div className={`tl2-row ${bg ? "on" : ""}`}>
        <div className="tl2-label">
          <button type="button" onClick={onBackground} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
            <PaintBucket size={13} aria-hidden className="shrink-0 text-fg-3" />
            <span className={`truncate ${bg ? "text-fg" : ""}`}>Background</span>
          </button>
        </div>
        <div className="tl2-lane cursor-pointer" onPointerDown={onBackground}>
          <div className="tl2-win" style={win}>
            <span aria-hidden className="absolute inset-x-0 top-1/2 h-[20px] -translate-y-1/2 rounded-[5px] bg-subtle" />
          </div>
        </div>
      </div>
    </div>
  )
}
