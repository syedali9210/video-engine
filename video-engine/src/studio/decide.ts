// The generator's decision gates: where a choice is made by rule, not taste on the day. Each gate decides and says why;
// the generator (compose.ts) builds by its decisions, the renderer (animations/film-flow) holds to them (text it won't
// turn, square stretches it won't tilt), and the judge (guardrails.ts) checks every film kept them. What they encode
// was measured off the reference films (styles.ts MEASURED), not guessed:
//   text     words are never turned. Not by a variant, not by a tilt as a card settles, not by a chip spinning, not by
//            the camera: a line is always level and square to the frame
//   camera   the camera stays square on anything with words or a drawn picture on it (the reference never turns it:
//            text is always level). Only the product itself (its UI built, toured, opened) may be seen at an angle,
//            and that angle is decided once for a run of product scenes and kept: it changes only where the subject
//            changes to another kind of product, and only after the last angle has been held long enough to read;
//            a film takes at most a few angles. The opening and the end are always square
//   colour   every shape is filled with a gradient that moves, never a flat colour: two ramps at most, the brand's
//            (its deep to its light, turning a little round the wheel) and one accent for data (the brand's
//            complement, deep to bright), each one family; never many hues in one gradient
// Pure: no DOM.
import { hex, lch } from "../theme.ts"
import type { AngleName } from "./camera.ts"

/* ---------------- text ---------------- */

/** the element kinds that carry words: they're never turned (no rot, no tilt) */
export const TEXT_KINDS = new Set(["text", "chip", "card", "send", "mark"])
/** the properties that turn a thing */
export const TURNS = ["rot", "tx", "ty"] as const

/* ---------------- camera ---------------- */

/** what a scene is to the camera: words and drawn pictures stay square; the product may be seen at an angle */
export const PRODUCT_KINDS = new Set(["component", "panel", "tour", "app"])
export type CameraDecision = { square: boolean; angle: AngleName; why: string }
const ORDER: Record<string, AngleName[]> = {
  tour: ["high", "threeQuarterR", "threeQuarterL"],
  component: ["threeQuarterL", "threeQuarterR", "high"],
  panel: ["threeQuarterR", "threeQuarterL", "high"],
  app: ["threeQuarterL", "high", "threeQuarterR"],
}
const MIRROR: Partial<Record<AngleName, AngleName>> = { threeQuarterL: "threeQuarterR", threeQuarterR: "threeQuarterL", high: "low", low: "high" }

/** The camera's decision for every scene of a film: square, or at which angle, and why. Each kind of product is seen
    from one side all through the film (the same panel, the same angle, however many times it comes back); a new kind
    of product takes the mirror of the last angle, for contrast; once the film's few angles are spent, the last is
    kept. Everything else is square. */
export function cameraPlan(scenes: { kind: string }[], seed: number, budget = 2): CameraDecision[] {
  const byKind = new Map<string, AngleName>()
  let last: AngleName | null = null
  return scenes.map((s, i) => {
    if (i === 0) return { square: true, angle: "front", why: "the opening is square" }
    if (i === scenes.length - 1) return { square: true, angle: "front", why: "the end is square" }
    if (!PRODUCT_KINDS.has(s.kind)) return { square: true, angle: "front", why: `${s.kind}: words or a drawn picture stay square` }
    const had = byKind.get(s.kind)
    if (had) return { square: false, angle: (last = had), why: `the same product (${s.kind}) from the same side` }
    const prefs = ORDER[s.kind] ?? ["threeQuarterL"]
    const spent = new Set(byKind.values()).size >= budget
    const angle: AngleName = spent && last ? last : last ? MIRROR[last] ?? prefs[0] : prefs[Math.abs(seed) % Math.min(2, prefs.length)]
    byKind.set(s.kind, angle)
    last = angle
    return { square: false, angle, why: spent ? "the film's angles are spent: the last kept" : byKind.size > 1 ? `a new kind of product (${s.kind}): the mirror of the last angle` : `the product arrives (${s.kind}): its angle, kept all film` }
  })
}

/* ---------------- colour ---------------- */

/** a ramp: a gradient's stops, deep to bright, in one family */
export type Ramp = string[]
/** the brand's ramp and the data accent's: what every shape's moving gradient is drawn from */
export function ramps(accent: string): { hero: Ramp; data: Ramp; ink: string; paper: string } {
  const o = lch(accent)
  const h = o.c >= 0.03 ? o.h : 264
  // the brand: its deepest, its own, its light, a pale; turning ~30° round the wheel as it lightens (the reference's
  // deep blue to cyan)
  const hero = [hex({ l: 0.38, c: 0.21, h: h + 2 }), hex({ l: 0.56, c: 0.22, h }), hex({ l: 0.74, c: 0.17, h: h - 26 }), hex({ l: 0.86, c: 0.12, h: h - 38 })]
  // the accent for data: the brand's complement, deep and warm into bright (for a blue brand, orange into yellow)
  const a = (h + 160) % 360
  const data = [hex({ l: 0.71, c: 0.18, h: a - 12 }), hex({ l: 0.79, c: 0.18, h: a + 8 }), hex({ l: 0.86, c: 0.17, h: a + 26 })]
  return { hero, data, ink: hex({ l: 0.2, c: 0.015, h }), paper: hex({ l: 0.975, c: 0.004, h }) }
}
/** the brand's sweep: the one moving gradient a fill swells into and a `gradient` ground continues (the same numbers,
    so the cut from one to the other is seamless): pale at the top left, deep at the bottom right, drifting */
export const SWEEP = { angle: 0, span: 1, speed: 0.18 } as const

/** a colour along a ramp (0 → its first stop, 1 → its last), mixed in RGB */
export function along(ramp: Ramp, u: number): string {
  const x = Math.max(0, Math.min(1, u)) * (ramp.length - 1)
  const i = Math.min(ramp.length - 2, Math.floor(x))
  const f = x - i
  const a = parseInt(ramp[i].slice(1), 16)
  const b = parseInt(ramp[i + 1].slice(1), 16)
  const mix = (sh: number) => Math.round(((a >> sh) & 255) * (1 - f) + ((b >> sh) & 255) * f)
  return "#" + [16, 8, 0].map((sh) => mix(sh).toString(16).padStart(2, "0")).join("")
}

/** how far round the wheel a ramp turns (deg): one family is ≤ 40 */
export function spanOf(ramp: Ramp): number {
  const hs = ramp.map((c) => lch(c)).filter((x) => x.c >= 0.03).map((x) => x.h)
  if (hs.length < 2) return 0
  let best = 0
  for (const a of hs) for (const b of hs) best = Math.max(best, Math.abs(((a - b + 540) % 360) - 180))
  return best
}
