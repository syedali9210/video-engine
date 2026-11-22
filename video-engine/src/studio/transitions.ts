// The transition engine: every way one scene becomes the next, what each is for, and the rules that pick one. Nothing
// is picked at random: each cut is scored on what the two scenes are and hand each other, the film's tone and motion
// style, and what came just before, and the best one is taken (a seed only breaks ties).
//   continuity   a shape one scene ends on that the next begins from is handed on (morph), always first
//   grounds      where the ground changes, a transition that covers the frame says it best (iris, radial, ink, wipe,
//                dot, fill, bars, burn, flash); a cover with no change of ground is pointless
//   meaning      words becoming words blur or dissolve; a reveal (into the mark, into the end) swells a dot out of the
//                line (fill, dot) or opens radially; into the product, a flash of it (flash) or a push; out of pixels
//                (dither) a glitch or a chromatic split; out of a cartoon ink or bars; panels slide or bar-wipe;
//                geometry fills or bars
//   tone         bold: glitch, chroma, snap, bars; calm: dissolve, ink, blur; bright: radial, sweep, fill; a warm
//                brand's reveal can burn
//   the style    its signature cuts weigh in (its first most); a style of cuts cuts on motion wherever the ground
//                stays; a soft style (one that leads with a morph) never
//                cuts hard (snap, dot, wipe, glitch, chroma, bars, flash)
//   variety      never the same cut as the one before; never three alike running (guardrails.ts); morph excepted
// Each is drawn by the generator's joins (compose.ts): covers (a disc, soft or inky, bars), crossings (blur, dissolve,
// push, slide), and effects over the frame (burn, glitch, chroma, flash: film-flow's fx layer).
import type { Cut } from "./styles.ts"

export type Family = "continuity" | "crossing" | "cover" | "effect" | "cut"
export type Entry = { name: string; blurb: string; family: Family; energy: number; covers: boolean; colors: [string, string] }
/** the catalogue: what each is called, what it does, its family, how much energy it carries (0 calm, 1 bold), whether
    it covers the frame (so it can carry a change of ground), and its swatch (for the Studio's list) */
export const CATALOGUE: Record<Cut, Entry> = {
  morph: { name: "Morph", blurb: "The shape one scene ends on becomes the next", family: "continuity", energy: 0.4, covers: false, colors: ["#d9d4ff", "#6e5cf6"] },
  snap: { name: "Snap", blurb: "A hard cut, the next framing at once", family: "cut", energy: 0.8, covers: false, colors: ["#111111", "#f4f4f4"] },
  blur: { name: "Blur", blurb: "One thing becomes another in place, through a blur", family: "crossing", energy: 0.3, covers: false, colors: ["#c9d3e6", "#7f93b8"] },
  dissolve: { name: "Dissolve", blurb: "Clean cross-blend from one scene into the next", family: "crossing", energy: 0.15, covers: false, colors: ["#9fb3bd", "#4c5a63"] },
  push: { name: "Push", blurb: "The camera goes through the cut", family: "crossing", energy: 0.6, covers: false, colors: ["#bfe3ff", "#2a7de1"] },
  slide: { name: "Slide", blurb: "The camera moves on to the next", family: "crossing", energy: 0.5, covers: false, colors: ["#d7f5e9", "#2fa37a"] },
  sweep: { name: "Sweep", blurb: "A glow crosses; one view becomes the next under it", family: "crossing", energy: 0.55, covers: false, colors: ["#fff1c9", "#f2a93b"] },
  iris: { name: "Iris", blurb: "A disc of the next ground opens", family: "cover", energy: 0.5, covers: true, colors: ["#0d0d12", "#5b6cff"] },
  radial: { name: "Radial wipe", blurb: "Circular centre-out reveal with a soft edge", family: "cover", energy: 0.45, covers: true, colors: ["#1a8fd8", "#0b2b4a"] },
  ink: { name: "Ink bleed", blurb: "The next scene bleeds in with a soft organic edge", family: "cover", energy: 0.3, covers: true, colors: ["#19b39b", "#0a3d3a"] },
  wipe: { name: "Wipe", blurb: "A disc of the next ground from the corner", family: "cover", energy: 0.55, covers: true, colors: ["#e8e3ff", "#7a6af0"] },
  dot: { name: "Dot", blurb: "The line's full stop swells to fill the frame", family: "cover", energy: 0.5, covers: true, colors: ["#ffffff", "#3d5afe"] },
  fill: { name: "Fill", blurb: "A dot between the words swells until it is the frame", family: "cover", energy: 0.55, covers: true, colors: ["#8be3ff", "#1d63ff"] },
  bars: { name: "Bars", blurb: "Upright bars drop in turn and become the next ground", family: "cover", energy: 0.75, covers: true, colors: ["#ffd25e", "#f07a2a"] },
  burn: { name: "Film burn", blurb: "Organic burn-through with warm exposure", family: "effect", energy: 0.6, covers: true, colors: ["#ffcf7a", "#c2451e"] },
  glitch: { name: "Glitch", blurb: "Pulsed digital tear with chroma flicker", family: "effect", energy: 0.95, covers: false, colors: ["#b8c4c2", "#2f5b55"] },
  chroma: { name: "Chromatic aberration", blurb: "Prismatic channel split around the cut", family: "effect", energy: 0.8, covers: false, colors: ["#d98aa5", "#7fb3d5"] },
  flash: { name: "Mask flash", blurb: "Flash the incoming subject in white before it lands", family: "effect", energy: 0.85, covers: true, colors: ["#ffffff", "#9aa3ad"] },
}

export type Pair = {
  /** `fills`: it ends by covering the frame itself (a geometry reveal's dot swelling): the cut after it is a plain one */
  from: { kind: string; engine?: string; endsOnWords: boolean; fills?: boolean }
  to: { kind: string; engine?: string }
  /** the ground changes across the cut; a shape is handed on; the next scene opens itself (no cover into it) */
  differ: boolean
  handsOn: boolean
  opens?: boolean
}
export type Ctx = { tone: "calm" | "bright" | "bold"; cuts: Cut[]; warm: boolean; before: (Cut | null)[]; seed: number }

const REVEAL = ["brand", "end"]
/** the cuts a soft film (one whose style leads with a morph) never makes: anything hard or broken */
const HARD: Cut[] = ["snap", "dot", "wipe", "glitch", "chroma", "bars", "flash"]
const PRODUCT = ["panel", "component", "tour", "app"]

/** every cut's score for a pair, highest best (−∞: it can't carry this pair) */
export function scores(p: Pair, c: Ctx): Record<Cut, number> {
  const out = {} as Record<Cut, number>
  const last = c.before[c.before.length - 1] ?? null
  const last2 = c.before[c.before.length - 2] ?? null
  for (const name of Object.keys(CATALOGUE) as Cut[]) {
    const e = CATALOGUE[name]
    let s = 0
    // what can carry it at all
    if (name === "morph" && !p.handsOn) s = -Infinity
    // (a crossing blends one ground into the next and a cut swaps it, so any can carry a change; a cover says it best)
    if (p.differ && e.covers) s += 1.5
    if (!p.differ && e.covers && e.family === "cover") s -= 4
    if ((name === "dot" || name === "fill") && !p.from.endsOnWords) s = -Infinity
    if (p.opens && e.covers) s = -Infinity
    if (c.cuts[0] === "morph" && HARD.includes(name)) s = -Infinity
    if (s === -Infinity) {
      out[name] = s
      continue
    }
    // continuity first
    if (name === "morph") s += 9
    // a scene that ends by filling the frame has already made its transition: cut on it
    if (p.from.fills) s += name === "snap" ? 8 : e.covers ? -3 : 0
    // meaning
    const fe = p.from.engine
    const te = p.to.engine
    if (p.from.kind === "words" && p.to.kind === "words") s += name === "blur" || name === "dissolve" ? 3 : name === "snap" ? 1 : 0
    if (REVEAL.includes(p.to.kind)) s += name === "fill" || name === "dot" ? 3 : name === "radial" ? 2 : name === "burn" && c.warm ? 2.5 : 0
    if (PRODUCT.includes(p.to.kind)) s += name === "flash" ? 2 : name === "push" || name === "radial" ? 1.2 : 0
    if (fe === "dither" || te === "dither") s += name === "glitch" || name === "chroma" ? 2.5 : 0
    if (fe === "cartoon" || te === "cartoon") s += name === "ink" || name === "bars" ? 2.5 : 0
    if (fe === "mograph" || te === "mograph") s += name === "slide" || name === "bars" ? 2.2 : 0
    if (fe === "geometry" || te === "geometry") s += name === "fill" || name === "bars" || name === "dissolve" ? 2.2 : 0
    // tone: how much energy the cut carries against how much the film has
    const want = c.tone === "bold" ? 0.85 : c.tone === "calm" ? 0.2 : 0.5
    s += 2 - 3 * Math.abs(e.energy - want)
    // the style's signature cuts; a style that cuts on motion (its first cut a snap: the deconstruct reference's)
    // cuts wherever the ground stays: the scenes' own moves are the transition
    const k = c.cuts.indexOf(name)
    if (k >= 0) s += Math.max(0, 2 - k * 0.6)
    const own = ["dither", "cartoon", "mograph"].some((x) => x === fe || x === te)
    if (c.cuts[0] === "snap" && !p.differ && name === "snap" && !own) s += 3
    // variety (a shape handed on is exempt: continuity is the point, however many times running)
    if (name === last && name !== "morph") s -= 4
    if (name === last && name === last2 && name !== "morph") s = -Infinity
    out[name] = s
  }
  return out
}

/** The cut for a pair: the best scored (ties broken by the seed). */
export function pickCut(p: Pair, c: Ctx): Cut {
  const sc = scores(p, c)
  const names = (Object.keys(sc) as Cut[]).filter((n) => sc[n] > -Infinity)
  if (!names.length) return p.differ ? "iris" : "snap"
  const best = Math.max(...names.map((n) => sc[n]))
  const tied = names.filter((n) => sc[n] >= best - 1e-6)
  return tied[Math.abs(Math.floor(c.seed)) % tied.length]
}
