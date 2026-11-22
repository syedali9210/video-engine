// Engines: whole kinds of picture a film can show, each a generator (here: what to draw, from the brand, a subject and
// a seed) and a renderer (animations/_film/engines.tsx: drawn as a pure function of the clock).
//   dither    a subject (a butterfly flapping open, a flower unfolding, a lit orb turning, ripples) shaded and drawn in
//             ordered-dither pixels, two colours of the brand's
//   cartoon   flat colour with hand-drawn rings or wavy stripes on it (the lines boil, on eights), and a subject drawn
//             on: a flower in one white line, a blob icon popping with its arrow, doodled flowers and cards round
//             the middle; outlines thick, fills flat, pops squashing and stretching
//   mograph   motion graphics in panels: the frame split into upright panels (flat, a soft gradient, a picture) that
//             slide and resize from beat to beat, shapes in them (a flower, half moons, a square with a question, a
//             circle), a button pressed, a selection box drawn round one
//   embed     any of these (and the satin ground) in frames of a style (full, a card, side by side, a grid, a picture
//             in a picture), arriving one after another
//   geometry  the reference "deconstruct" film's moves, written from the content: a cluster of dots spreading into a
//             row; each dot stretching into a hanging bar (its height a number's); the numbers themselves rolling in an
//             odometer column with words swapping beside a star; dashes streaming past; scattered glyphs gathering
//             into a bracketed phrase; a dot between two words swelling until it fills the frame (the next scene's
//             ground). Which acts and how long each is come from what the scene has to say
// Nothing is placed by hand: layouts, scatters and sequences are worked out from the counts, the frame and a seed
// (`rng` below), so every scene is drawn fresh, and regenerating one gives another of its kind.
// The colours come from the brand: dither and mograph in its own family; a cartoon's flat triad turns round the wheel
// from it (the way a cartoon's flat palette does). Pure: no DOM.
import { hex, lch } from "../theme.ts"
import { ramps, type Ramp } from "./decide.ts"
import { MEASURED } from "./styles.ts"

export type DitherSubject = "butterfly" | "flower" | "orb" | "ripple"
export type CartoonSubject = "flower" | "blob" | "doodles"
export type Shape = "flower" | "moons" | "question" | "circle" | "none"
/** `petals`, `layers`, `wing` (how full the wings are), `spin`: the subject's own shape, drawn from the seed */
export type DitherSpec = { engine: "dither"; subject: DitherSubject; ink: string; paper: string; cell: number; t0: number; dur: number; seed: number; petals: number; layers: number; wing: number; spin: number }
/** a cartoon's pieces, placed by the generator (fractions of the frame): cards, flowers drawn in outline, blobs */
export type CartoonItem = { kind: "card" | "flower" | "blob"; x: number; y: number; w: number; h: number; fill: number; petals: number; at: number; turn: number }
export type CartoonSpec = { engine: "cartoon"; subject: CartoonSubject; ground: string; lines: string; pattern: "rings" | "stripes"; ink: string; fills: string[]; t0: number; dur: number; seed: number; items: CartoonItem[]; ring: [number, number]; slope: number; petals: number; wobble: number }
export type MographPanel = { fill: string; to?: string; src?: string; shape: Shape; label?: string }
/** `hero`: the ramp its shapes' moving gradients are drawn from (never a flat shape) */
export type MographSpec = { engine: "mograph"; beats: { at: number; widths: number[]; panels: MographPanel[]; press?: number; select?: number }[]; shapeInk: string; hero: Ramp; t0: number; dur: number; seed: number }
export type SatinSpec = { engine: "satin"; accent: string; dark?: boolean }
/** a geometry act: what, when, for how long, and what it carries */
export type GeoAct =
  | { kind: "dots"; at: number; dur: number; n: number; y: number }
  | { kind: "bars"; at: number; dur: number; n: number; heights: number[] }
  | { kind: "numbers"; at: number; dur: number; values: string[]; words: string[] }
  | { kind: "dashes"; at: number; dur: number; n: number }
  | { kind: "glyphs"; at: number; dur: number; phrase: string; n: number }
  | { kind: "fill"; at: number; dur: number; lead: string; tail: string }
/** `hero` and `data`: the two ramps every shape's moving gradient is drawn from (decide.ts ramps): the brand's, and the
    accent for data; never a flat fill */
export type GeometrySpec = { engine: "geometry"; acts: GeoAct[]; hero: Ramp; data: Ramp; ink: string; paper: string; t0: number; dur: number; seed: number }
export type EngineSpec = DitherSpec | CartoonSpec | MographSpec | SatinSpec | EmbedSpec | GeometrySpec
export type Slot = { spec: Exclude<EngineSpec, EmbedSpec>; x: number; y: number; w: number; h: number; at: number }
/** a seeded random sequence (mulberry32): the same seed, the same draw */
export function rng(seed: number) {
  let a = (Math.abs(Math.floor(seed)) * 2654435761 + 1) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export type EmbedSpec = { engine: "embed"; layout: "full" | "card" | "split" | "grid" | "pip"; style: "glass" | "flat" | "device" | "polaroid"; slots: Slot[]; t0: number; dur: number }

const hueOf = (accent: string) => {
  const o = lch(accent)
  return o.c >= 0.03 ? o.h : 264
}
const pickOf = <X>(xs: readonly X[], seed: number) => xs[Math.abs(Math.floor(seed)) % xs.length]

/** a dither: its subject drawn in two of the brand's colours, the pixels a size that reads as dither at 1080p */
export function ditherFor(o: { accent: string; subject?: DitherSubject; dark?: boolean; seed: number; t0: number; dur: number }): DitherSpec {
  const h = hueOf(o.accent)
  const dark = o.dark ?? true
  return {
    engine: "dither",
    subject: o.subject ?? pickOf(["butterfly", "flower", "orb", "ripple"] as const, o.seed),
    ink: dark ? hex({ l: 0.86, c: 0.09, h }) : hex({ l: 0.32, c: 0.12, h }),
    paper: dark ? hex({ l: 0.17, c: 0.05, h }) : hex({ l: 0.96, c: 0.02, h }),
    cell: 6,
    t0: o.t0,
    dur: o.dur,
    seed: o.seed,
    ...(() => {
      const r = rng(o.seed + 5)
      return { petals: 5 + Math.floor(r() * 5), layers: 1 + Math.floor(r() * 2), wing: 0.85 + r() * 0.35, spin: (r() - 0.5) * 0.4 }
    })(),
  }
}

/** a cartoon: a flat ground of a colour turned round from the brand's, tone-on-tone lines on it, the subject in
    white line, flat fills from the triad; its pieces scattered by the seed round a clear middle (where the subject
    is), none on another */
export function cartoonFor(o: { accent: string; subject?: CartoonSubject; seed: number; t0: number; dur: number }): CartoonSpec {
  const h = hueOf(o.accent)
  const r = rng(o.seed)
  const turn = pickOf([0, 120, 240] as const, o.seed)
  const gh = h + turn
  const subject = o.subject ?? pickOf(["flower", "blob", "doodles"] as const, o.seed)
  // the pieces: dart-thrown, kept clear of the middle and of each other (a few tries each)
  const items: CartoonItem[] = []
  const want = subject === "doodles" ? 7 + Math.floor(r() * 4) : 2 + Math.floor(r() * 3)
  for (let k = 0, tries = 0; items.length < want && tries < 400; tries++) {
    const kind: CartoonItem["kind"] = items.length % 3 === 1 ? "card" : r() < 0.25 ? "blob" : "flower"
    const w = kind === "card" ? 0.1 + r() * 0.08 : 0.04 + r() * 0.04
    const hh = kind === "card" ? w * (0.9 + r() * 0.8) * 1.6 : w * 1.78
    const x = 0.06 + r() * 0.88
    const y = 0.08 + r() * 0.84
    const clear = ((x - 0.5) / 0.26) ** 2 + ((y - 0.5) / 0.24) ** 2 > 1
    const apart = items.every((it) => Math.abs(it.x - x) > (it.w + w) * 0.62 || Math.abs(it.y - y) > (it.h + hh) * 0.62)
    if (!clear || !apart) continue
    items.push({ kind, x, y, w, h: hh, fill: Math.floor(r() * 3), petals: 4 + Math.floor(r() * 4), at: 0.1 + k * (0.12 + r() * 0.08), turn: (r() - 0.5) * 14 })
    k++
  }
  return {
    engine: "cartoon",
    subject,
    ground: hex({ l: 0.6, c: 0.16, h: gh }),
    lines: hex({ l: 0.68, c: 0.15, h: gh + 4 }),
    pattern: r() < 0.5 ? "stripes" : "rings",
    ink: "#ffffff",
    fills: [hex({ l: 0.62, c: 0.1, h: h + 160 }), hex({ l: 0.56, c: 0.19, h: h + 230 }), hex({ l: 0.85, c: 0.15, h: h + 210 }), hex({ l: 0.3, c: 0.08, h: h + 150 }), hex({ l: 0.88, c: 0.07, h: h + 140 })],
    t0: o.t0,
    dur: o.dur,
    seed: o.seed,
    items,
    ring: [0.42 + r() * 0.16, 0.44 + r() * 0.12],
    slope: 0.35 + r() * 0.4,
    petals: 4 + Math.floor(r() * 4),
    wobble: 4 + r() * 6,
  }
}

/** motion graphics in panels: beats of upright panels in the brand's family (its deep, a soft gradient, its palest,
    the product's pictures). The first beat splits the frame by how much there is to show; each next beat applies an
    operation from a small grammar (split a panel, merge two, give one the focus, even them out, slide them along),
    and what's in each panel is filled from the content (words on buttons, pictures) and a shape pool, never the same
    shape side by side. The focused panel is where the press or the selection happens. */
export function mographFor(o: { accent: string; seed: number; t0: number; dur: number; words?: string[]; images?: string[] }): MographSpec {
  const h = hueOf(o.accent)
  const r = rng(o.seed)
  const fills = [hex({ l: 0.3, c: 0.04, h: h + 10 }), hex({ l: 0.58, c: 0.17, h }), hex({ l: 0.84, c: 0.04, h: h - 12 })]
  const grads: [string, string][] = [[hex({ l: 0.78, c: 0.1, h }), hex({ l: 0.9, c: 0.05, h: h + 8 })], [hex({ l: 0.58, c: 0.17, h }), hex({ l: 0.78, c: 0.1, h })]]
  const words = [...(o.words ?? [])]
  const imgs = [...(o.images ?? [])]
  const shapes: Shape[] = ["flower", "moons", "question", "circle"]
  // as many beats as there's content for (a beat a word or picture, and a couple more for the shapes), each 1.15 s
  const n = Math.max(3, Math.min(6, (o.words?.length ?? 0) + (o.images?.length ?? 0) + 2))
  const step = 1.15
  const panel = (prev?: Shape): MographPanel => {
    if (imgs.length && r() < 0.45) return { fill: fills[0], src: imgs.shift(), shape: "none" }
    const g = r() < 0.4 ? grads[Math.floor(r() * grads.length)] : null
    const pool = shapes.filter((x) => x !== prev)
    return { fill: g ? g[0] : fills[Math.floor(r() * fills.length)], ...(g ? { to: g[1] } : {}), shape: pool[Math.floor(r() * pool.length)] }
  }
  const norm = (w: number[]) => {
    const t = w.reduce((a, b) => a + b, 0)
    return w.map((x) => x / t)
  }
  let widths = norm(Array.from({ length: 2 + Math.floor(r() * 2) }, () => 0.6 + r()))
  let panels: MographPanel[] = []
  for (let i = 0; i < widths.length; i++) panels.push(panel(panels[i - 1]?.shape))
  const beats: MographSpec["beats"] = []
  for (let b = 0; b < n; b++) {
    if (b) {
      const op = r()
      const i = Math.floor(r() * widths.length)
      if (op < 0.25 && widths.length < 4) {
        widths = norm([...widths.slice(0, i), widths[i] / 2, widths[i] / 2, ...widths.slice(i + 1)])
        panels = [...panels.slice(0, i + 1), panel(panels[i].shape), ...panels.slice(i + 1)]
      } else if (op < 0.45 && widths.length > 2) {
        const j = Math.min(i, widths.length - 2)
        widths = norm([...widths.slice(0, j), widths[j] + widths[j + 1], ...widths.slice(j + 2)])
        panels = [...panels.slice(0, j), panel(), ...panels.slice(j + 2)]
      } else if (op < 0.7) widths = norm(widths.map((w, k) => (k === i ? 1.6 : 0.5)))
      else if (op < 0.85) widths = norm(widths.map(() => 1))
      else {
        widths = [...widths.slice(1), widths[0]]
        panels = [...panels.slice(1), panels[0]]
      }
      // a fresh look in one panel each beat
      const k = Math.floor(r() * panels.length)
      panels = panels.map((p, x) => (x === k ? panel(panels[x - 1]?.shape) : p))
    }
    const focus = widths.indexOf(Math.max(...widths))
    // words go on the focused panel's button, in turn
    const label = words.length && (b === 0 || r() < 0.5) ? words.shift() : undefined
    const ps = panels.map((p, x) => ({ ...p, ...(x === focus && label ? { label, shape: "none" as Shape } : {}) }))
    beats.push({ at: o.t0 + b * step, widths, panels: ps, ...(label ? { press: focus } : b % 2 ? { select: focus } : {}) })
  }
  return { engine: "mograph", beats, shapeInk: hex({ l: 0.95, c: 0.03, h: h + 30 }), hero: ramps(o.accent).hero, t0: o.t0, dur: o.dur, seed: o.seed }
}

/** engines in frames of a style: laid out by how many there are, arriving one after another */
export function embedFor(o: { slots: Exclude<EngineSpec, EmbedSpec>[]; layout?: EmbedSpec["layout"]; style?: EmbedSpec["style"]; t0: number; dur: number }): EmbedSpec {
  const n = o.slots.length
  const layout = o.layout ?? (n === 1 ? "card" : n === 2 ? "split" : "grid")
  const gap = 0.025
  const boxes: [number, number, number, number][] =
    layout === "full" ? [[0, 0, 1, 1]]
    : layout === "card" ? [[0.17, 0.14, 0.66, 0.72]]
    : layout === "split" ? [[0.06, 0.16, 0.43, 0.68], [0.51, 0.16, 0.43, 0.68]]
    : layout === "pip" ? [[0.06, 0.08, 0.88, 0.84], [0.62, 0.52, 0.28, 0.3]]
    : Array.from({ length: n }, (_, i) => {
        const cols = n <= 4 ? 2 : 3
        const rows = Math.ceil(n / cols)
        const w = (0.88 - gap * (cols - 1)) / cols
        const hh = (0.84 - gap * (rows - 1)) / rows
        return [0.06 + (i % cols) * (w + gap), 0.08 + Math.floor(i / cols) * (hh + gap), w, hh] as [number, number, number, number]
      })
  const slots = o.slots.slice(0, boxes.length).map((spec, i) => ({ spec, x: boxes[i][0], y: boxes[i][1], w: boxes[i][2], h: boxes[i][3], at: o.t0 + i * 0.22 }))
  return { engine: "embed", layout, style: o.style ?? "glass", slots, t0: o.t0, dur: o.dur }
}

/** whether an engine's picture ends by emptying or filling the frame (its last act leaves, or covers it): nothing is
    left to read, so the cut follows at once (the reference cuts on the leaving move) */
export const endsOnExit = (s: EngineSpec) => s.engine === "geometry" && ["numbers", "fill", "bars", "dashes"].includes(s.acts[s.acts.length - 1]?.kind)

/** when an engine's picture is moving (s, absolute): what the judge counts as motion; a finished act holding is not */
export function busyOf(s: EngineSpec): [number, number][] {
  if (s.engine === "geometry") return s.acts.map((a) => [a.at, a.at + (a.kind === "glyphs" ? 0.6 + a.phrase.length / MEASURED.typeCps : a.dur)])
  if (s.engine === "embed") return s.slots.flatMap((x) => busyOf(x.spec))
  if (s.engine === "satin") return [[-1e9, 1e9]]
  return [[s.t0, s.t0 + lengthOf(s)]]
}

/** how long an engine takes to play its own animation (s) */
export const lengthOf = (s: EngineSpec): number => (s.engine === "satin" ? 0 : s.engine === "geometry" ? Math.max(...s.acts.map((a) => a.at + a.dur)) - s.t0 : s.engine === "mograph" ? s.beats.length * 1.1 + 0.6 : s.engine === "embed" ? 0.22 * s.slots.length + Math.max(0, ...s.slots.map((x) => lengthOf(x.spec))) : s.engine === "dither" ? 2.6 : 2.8)

/** The geometry acts a scene's content calls for, in the order the reference tells it: glyphs gathering round what it
    says first; numbers (costs, counts) as dots that spread, stretch into bars their size and roll as figures; dashes
    streaming as a beat between; the reveal, a dot between two words swelling to fill the frame. Each act takes its own
    time (the reference's), longer for more to say: the scene is fitted round them, never they round the scene. */
export function geometryFor(o: { accent: string; seed: number; t0: number; dur: number; words?: string[]; numbers?: string[]; reveal?: [string, string] }): GeometrySpec {
  const h = hueOf(o.accent)
  const r = rng(o.seed)
  const words = o.words?.filter(Boolean) ?? []
  const nums = o.numbers?.filter(Boolean) ?? []
  // (seconds each act takes in the reference)
  type Want = { kind: GeoAct["kind"]; weight: number }
  const want: Want[] = []
  // each act its measured time (styles.ts MEASURED): the move, a short hold where the reference holds, the way out
  const M = MEASURED
  if (words[0] && !nums.length && !o.reveal) want.push({ kind: "glyphs", weight: 0.6 + words[0].length / M.typeCps + 0.35 })
  if (nums.length) want.push({ kind: "dots", weight: M.dotsSpread + 0.25 }, { kind: "bars", weight: M.barsIn + M.barsHold + M.barsOut }, { kind: "numbers", weight: M.figuresIn + M.figuresHold + M.figuresOut })
  if (!o.reveal && !nums.length) want.push({ kind: "dashes", weight: M.dashes * 2.2 })
  if (o.reveal) want.push({ kind: "fill", weight: M.blobGrow + M.blobHold + M.fill })
  if (!want.length) want.push({ kind: "dashes", weight: M.dashes * 2.2 }, { kind: "glyphs", weight: 1.8 })
  let at = o.t0
  const n = Math.max(6, Math.min(14, nums.length ? nums.length * 3 + 3 : 9 + Math.floor(r() * 4)))
  // bar heights from the numbers (their size, scaled), else a profile that falls away
  const vals = nums.map((v) => Math.abs(parseFloat(v.replace(/[^\d.]/g, "")) || 0))
  const max = Math.max(1, ...vals)
  const heights = Array.from({ length: n }, (_, i) => (vals.length ? 0.25 + 0.65 * (vals[i % vals.length] / max) : 0.85 - 0.6 * (i / n)) * (0.9 + 0.2 * r()))
  const acts: GeoAct[] = want.map((w) => {
    const dur = w.weight
    const a = at
    at += dur
    switch (w.kind) {
      case "dots":
        return { kind: "dots", at: a, dur, n, y: 0.5 }
      case "bars":
        return { kind: "bars", at: a, dur, n, heights }
      case "numbers":
        return { kind: "numbers", at: a, dur, values: nums.slice(0, 4), words: words.length ? words : ["Huge bills", "Just manage", "your team"] }
      case "glyphs":
        return { kind: "glyphs", at: a, dur, phrase: words[0] ?? "You started", n: 12 + Math.floor(r() * 8) }
      case "fill":
        return { kind: "fill", at: a, dur, lead: o.reveal![0], tail: o.reveal![1] }
      default:
        return { kind: "dashes", at: a, dur, n: 14 + Math.floor(r() * 8) }
    }
  })
  return {
    engine: "geometry",
    acts,
    // the two ramps (the brand's for the hero: the dot, the fill, the dashes; the accent for data: dots, bars)
    ...(() => {
      const rp = ramps(o.accent)
      return { hero: rp.hero, data: rp.data, ink: rp.ink, paper: rp.paper }
    })(),
    t0: o.t0,
    dur: o.dur,
    seed: o.seed,
  }
}
