// The poster of a film the generator makes (flowTemplates.ts): drawn from the film's own plan, in the brand's own
// colours (its field, its two ramps: decide.ts), at the scene that says what the template is: the hook on its field
// (soft), the words big on black (kinetic), the product at its angle (tour), the mark in its ring (orbit), the call on
// its pill (cta), and each engine's own picture (dithered dots, a cartoon blob, upright panels, the deconstruct
// geometry, engines side by side). Words are always level: only the product is ever drawn turned. Still: a poster
// doesn't move.
import { useMemo, type CSSProperties, type ReactNode } from "react"
import { GROUND_FILL, GROUND_INK } from "./studio/compose"
import { along, ramps } from "./studio/decide"
import { composedField, type Composition } from "./studio/field"
import type { Flow, FlowScene } from "./studio/flow"

/** the brand's composed field as CSS: its shapes as soft ellipses over its ground */
export function fieldCss(accent: string, variant: Composition = "diagonal", dark?: boolean) {
  const f = composedField(accent, { variant, dark })
  const shapes = f.blobs.map((b) => `radial-gradient(${Math.round(b.rx * 100)}% ${Math.round(b.ry * 100)}% at ${Math.round(b.x * 100)}% ${Math.round(b.y * 100)}%, color-mix(in srgb, ${b.color} ${Math.round(b.a * 100)}%, transparent) 0%, transparent 72%)`)
  return [...shapes.reverse(), f.base].join(", ")
}

const said = (s: FlowScene | undefined) => (!s ? "" : s.kind === "words" ? s.text : s.kind === "brand" ? s.name : s.kind === "end" ? `${s.lead} ${s.tail}` : "")

/** the flow a film-flow composition plays (its scenes' one spec) */
export function flowIn(spec: unknown): Flow | null {
  try {
    const f = JSON.parse(String(spec ?? "")) as Flow
    return f && Array.isArray(f.scenes) ? f : null
  } catch {
    return null
  }
}

/** which poster a film takes that isn't a template's own (your film): by what it opens on, then by how it moves */
export function posterFor(flow: Flow): string {
  const engines: Record<string, string> = { geometry: "flow-geometry", dither: "flow-dither", cartoon: "flow-cartoon", mograph: "flow-panels", embed: "flow-embed" }
  const first = flow.scenes.find((s) => s.kind === "engine") as { engine?: string } | undefined
  if (flow.scenes[0]?.kind === "engine" && first?.engine && engines[first.engine]) return engines[first.engine]
  const m = flow.style?.motion ?? flow.motion
  if (m === "deconstruct" && first?.engine === "geometry") return "flow-geometry"
  if (m && ["kinetic", "tour", "orbit", "cta"].includes(m)) return `flow-${m}`
  return "flow-soft"
}

export function FlowPoster({ id, flow, className = "" }: { id: string; flow: Flow; className?: string }) {
  const accent = flow.accent
  const r = useMemo(() => ramps(accent), [accent])
  const hero = (u: number) => along(r.hero, u)
  const data = (u: number) => along(r.data, u)
  const words = flow.scenes.filter((s) => s.kind === "words").map(said)
  const hook = words[0] || flow.name
  const tagline = words[1] || hook
  const name = (flow.scenes.find((s) => s.kind === "brand") as { name?: string } | undefined)?.name ?? flow.name
  const end = flow.scenes.find((s) => s.kind === "end")
  const call = end ? said(end) : "Try it now"
  const feats = ((flow.scenes.find((s) => s.kind === "cards") as { cards?: { lines: string[] }[] } | undefined)?.cards ?? []).map((c) => c.lines[0]).filter(Boolean)
  const engineWords = (flow.scenes.find((s) => s.kind === "engine" && "words" in s && (s as { words?: string[] }).words?.length) as { words?: string[] } | undefined)?.words ?? []
  const grad = (a: string, b: string, angle = 160) => `linear-gradient(${angle}deg, ${a}, ${b})`
  const base: CSSProperties = { containerType: "inline-size" }
  const frame = (bg: string, children: ReactNode, style: CSSProperties = {}) => (
    <span className={`relative block aspect-video overflow-hidden ${className}`} style={{ ...base, background: bg, ...style }}>
      {children}
    </span>
  )
  const line = (text: string, o: { color?: string; size?: number; weight?: number; style?: CSSProperties } = {}) => (
    <span className="line-clamp-2 block text-balance text-center leading-[1.04] tracking-[-0.035em]" style={{ color: o.color ?? GROUND_FILL.white, fontSize: `${o.size ?? 7.4}cqw`, fontWeight: o.weight ?? 600, ...o.style }}>
      {text}
    </span>
  )
  switch (id.startsWith("flow-") ? id : posterFor(flow)) {
    // soft: the hook wiped on over the satin field
    case "flow-soft":
      return frame(fieldCss(accent, "diagonal"), <span className="absolute inset-x-[10%] top-1/2 -translate-y-1/2">{line(hook)}</span>)
    // kinetic: the words big on black, the last one in the brand's ramp
    case "flow-kinetic": {
      const w = tagline.split(/\s+/).slice(0, 4)
      return frame(
        GROUND_FILL.dark,
        <span className="absolute inset-x-[9%] top-1/2 flex -translate-y-1/2 flex-col items-start gap-[0.6cqw] text-left font-bold uppercase leading-[0.92] tracking-[-0.04em]" style={{ fontSize: "9.6cqw" }}>
          {w.map((x, i) => (
            <span key={i} style={i === w.length - 1 ? { backgroundImage: grad(hero(0.95), hero(0.35), 100), WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } : { color: r.paper }}>
              {x}
            </span>
          ))}
        </span>,
      )
    }
    // tour: the product at its angle (the only thing ever turned), its features as the rows on it
    case "flow-tour":
      return frame(
        `radial-gradient(70% 90% at 70% 40%, color-mix(in srgb, ${hero(0.3)} 45%, transparent), transparent 70%), ${GROUND_FILL.dark}`,
        <span className="absolute left-[20%] top-[22%] h-[64%] w-[58%] rounded-[2.4cqw] bg-white p-[3cqw] shadow-[0_2cqw_6cqw_-2cqw_rgb(0_0_0/0.7)]" style={{ transform: "perspective(80cqw) rotateY(-14deg) rotateX(5deg)", transformOrigin: "center" }}>
          <span className="mb-[2.4cqw] flex gap-[1cqw]">
            {[0, 1, 2].map((k) => (
              <span key={k} className="h-[1.6cqw] w-[1.6cqw] rounded-full bg-black/15" />
            ))}
          </span>
          {[0, 1, 2].map((k) => (
            <span key={k} className="mb-[1.8cqw] flex items-center gap-[1.6cqw]">
              <span className="h-[4cqw] w-[4cqw] shrink-0 rounded-[1cqw]" style={{ background: grad(hero(0.1 + k * 0.25), hero(0.55 + k * 0.15)) }} />
              <span className="h-[1.5cqw] rounded-full bg-black/12" style={{ width: `${[62, 48, 55][k]}%` }} />
            </span>
          ))}
        </span>,
      )
    // orbit: the mark landing in its ring, the name beside it
    case "flow-orbit":
      return frame(
        GROUND_FILL.dark,
        <span className="absolute inset-0 flex items-center justify-center gap-[3.4cqw]">
          <span className="relative h-[22cqw] w-[22cqw] shrink-0">
            <span className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(from 200deg, ${hero(0)}, ${hero(0.5)}, ${hero(1)}, ${hero(0)})`, WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 1.1cqw), #000 calc(100% - 1cqw))", mask: "radial-gradient(farthest-side, transparent calc(100% - 1.1cqw), #000 calc(100% - 1cqw))" }} />
            <span className="absolute left-1/2 top-1/2 h-[8cqw] w-[8cqw] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: grad(hero(0.85), hero(0.25)) }} />
          </span>
          <span className="font-semibold tracking-[-0.035em] text-white" style={{ fontSize: "7cqw" }}>
            {name}
          </span>
        </span>,
      )
    // cta: the call on its white pill over the field, the dot it grows from
    case "flow-cta":
      return frame(
        fieldCss(accent, "spot"),
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex items-center gap-[1.8cqw] rounded-full bg-white px-[4.2cqw] py-[2.4cqw] shadow-[0_1.6cqw_4cqw_-1.6cqw_rgb(0_0_0/0.45)]">
            <span className="h-[2.2cqw] w-[2.2cqw] rounded-full" style={{ background: grad(hero(0.2), hero(0.7)) }} />
            <span className="font-semibold tracking-[-0.03em] " style={{ fontSize: "5.4cqw" }}>
              {call}
            </span>
          </span>
        </span>,
      )
    // dither: a flower of the brand's ramp, in dots
    case "flow-dither":
      return frame(
        GROUND_FILL.dark,
        <span
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 54%, ${hero(1)} 0 9%, ${hero(0.66)} 16%, ${hero(0.33)} 27%, ${hero(0)} 37%, transparent 46%), radial-gradient(40% 30% at 50% 26%, ${hero(0.5)}, transparent 70%)`,
            WebkitMask: "radial-gradient(circle, #000 42%, transparent 48%) 0 0 / 1.6cqw 1.6cqw",
            mask: "radial-gradient(circle, #000 42%, transparent 48%) 0 0 / 1.6cqw 1.6cqw",
          }}
        />,
      )
    // cartoon: a flat blob with a hand-drawn line round it, doodles about it
    case "flow-cartoon":
      return frame(
        GROUND_FILL.light,
        <>
          <span className="absolute left-1/2 top-1/2 h-[30cqw] w-[34cqw] -translate-x-1/2 -translate-y-1/2 border-[0.7cqw] border-current" style={{ color: r.ink, borderRadius: "42% 58% 63% 37% / 41% 44% 56% 59%", background: grad(hero(0.75), hero(0.3), 140) }}>
            <span className="absolute left-[30%] top-[38%] h-[3cqw] w-[2cqw] rounded-full bg-current" />
            <span className="absolute left-[58%] top-[38%] h-[3cqw] w-[2cqw] rounded-full bg-current" />
          </span>
          <svg viewBox="0 0 100 56" className="absolute inset-0 h-full w-full" fill="none" stroke={r.ink} strokeWidth="0.7" strokeLinecap="round" aria-hidden>
            <path d="M16 14 l3 0 M17.5 12.5 l0 3" />
            <path d="M82 40 q3 -3 6 0" />
            <path d="M78 12 l1.6 1.6 M81 11 l-1 2.4" />
            <path d="M14 42 q2 2 4 0 q2 -2 4 0" />
          </svg>
        </>,
      )
    // panels: upright panels in the brand's ramps, a feature on the middle one's button
    case "flow-panels": {
      const label = engineWords[0] || feats[0] || "Try it"
      return frame(
        GROUND_FILL.image,
        <span className="absolute inset-[9%] flex gap-[2cqw]">
          <span className="flex-1 rounded-[2.4cqw]" style={{ background: grad(hero(0.9), hero(0.35)) }} />
          <span className="relative flex flex-[1.25] items-end justify-center rounded-[2.4cqw] pb-[3cqw]" style={{ background: r.paper }}>
            <span className="rounded-full px-[2.6cqw] py-[1.3cqw] font-semibold text-white" style={{ fontSize: "3.2cqw", background: grad(hero(0.15), hero(0.55), 90) }}>
              {label}
            </span>
          </span>
          <span className="flex-1 rounded-[2.4cqw]" style={{ background: grad(data(0.95), data(0.1)) }} />
        </span>,
      )
    }
    // deconstruct: the hook over dots stretched into bars, the data's ramp in them
    case "flow-geometry":
      return frame(
        GROUND_FILL.white,
        <span className="absolute inset-x-[10%] inset-y-[14%] flex flex-col items-center justify-between">
          {line(engineWords[0] || hook, { color: GROUND_INK, size: 5.6 })}
          <span className="flex h-[42%] items-end gap-[2.2cqw]">
            {[0.45, 0.8, 0.6, 1, 0.7].map((h, k) => (
              <span key={k} className="w-[5.2cqw] rounded-full" style={{ height: `${h * 100}%`, background: grad(data(1 - k * 0.15), data(0.1), 180) }} />
            ))}
          </span>
        </span>,
      )
    // embeds: engines side by side in glass
    case "flow-embed":
      return frame(
        GROUND_FILL.dark,
        <span className="absolute inset-[8%] grid grid-cols-2 grid-rows-2 gap-[1.8cqw]">
          <span className="rounded-[1.8cqw]" style={{ background: `radial-gradient(circle at 50% 55%, ${hero(1)} 0 12%, ${hero(0.5)} 30%, transparent 52%), ${GROUND_INK}`, WebkitMask: "radial-gradient(circle, #000 42%, transparent 48%) 0 0 / 1.2cqw 1.2cqw", mask: "radial-gradient(circle, #000 42%, transparent 48%) 0 0 / 1.2cqw 1.2cqw" }} />
          <span className="grid place-items-center rounded-[1.8cqw]" style={{ background: GROUND_FILL.light }}>
            <span className="h-[9cqw] w-[11cqw] border-[0.5cqw] border-current" style={{ color: r.ink, borderRadius: "42% 58% 63% 37% / 41% 44% 56% 59%", background: grad(hero(0.75), hero(0.3), 140) }} />
          </span>
          <span className="rounded-[1.8cqw]" style={{ background: fieldCss(accent, "mirror") }} />
          <span className="flex items-end gap-[1cqw] rounded-[1.8cqw] bg-white p-[2cqw]">
            {[0.5, 0.9, 0.7].map((h, k) => (
              <span key={k} className="flex-1 rounded-[0.8cqw]" style={{ height: `${h * 100}%`, background: grad(data(1 - k * 0.2), data(0.1), 180) }} />
            ))}
          </span>
        </span>,
      )
    default:
      return frame(fieldCss(accent, "diagonal"), <span className="absolute inset-x-[10%] top-1/2 -translate-y-1/2">{line(hook)}</span>)
  }
}
