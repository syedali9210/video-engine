// Templates for the generator's films: one per motion style (styles.ts) and one per engine (engines.ts). A template
// here is a story's shape, not a film: what kind of scene comes where. Its words are the product's own copy (its hook,
// name, features, call), its colours the brand's, and every scene is composed fresh by the generator (compose.ts)
// and fitted to its own animation, so two products made from one template come out as two films.
import type { Comp, Template, TemplateCtx } from "./comp"
import { defaultComp, launchFilm, scene } from "./comp"
import { SOFT_MORPH, fitted, starts, type Flow, type FlowScene } from "./flow"

/** what a scene of a flow says, for its name in the Studio */
const say = (s: FlowScene) => (s.kind === "words" ? s.text : s.kind === "brand" ? s.name : s.kind === "end" ? `${s.lead} ${s.tail}` : s.kind === "engine" ? s.engine : "")
/** a flow scene's name in the Studio: its kind and what it says */
export const flowSceneName = (s: FlowScene) => `${s.kind}: ${say(s)}`.slice(0, 60)

/** a flow made into the Studio's scenes: each plays the one film from where its scene starts */
export function flowScenes(f: Flow) {
  const at = starts(f)
  const spec = JSON.stringify(f)
  return f.scenes.map((s, i) => scene(flowSceneName(s), [{ ...launchFilm("film-flow", 16 / 9, at[i]), values: { spec } }], { duration: s.dur, transition: "cut", move: "still" }))
}

export function flowComp(x: TemplateCtx, f: Flow): Comp {
  return {
    ...defaultComp(x.device, x.posture),
    brand: x.brand,
    size: "16x9",
    fill: "black",
    effect: "none",
    auto: false,
    scenes: flowScenes(f),
  } as Comp
}

const accentOf = (x: TemplateCtx) => x.brand?.accent || x.accent || "#3d5afe"
const words = (x: TemplateCtx) => {
  const c = x.copy
  const name = c.name || x.name || "Your product"
  const feats = c.features.filter(Boolean)
  return { name, hook: c.hook || `Meet ${name}.`, tagline: c.tagline || feats[0] || "Made to move", feats: feats.length ? feats : [c.tagline || "Made to move"], cta: c.cta || "Try it now" }
}
const W = (text: string, ground: FlowScene["ground"]): FlowScene => ({ kind: "words", text, dur: 1, ground })
const end = (x: TemplateCtx): FlowScene => {
  const w = words(x)
  const [lead, ...rest] = w.cta.split(" ")
  return { kind: "end", lead: lead || "Try", tail: rest.join(" ") || "it", swap: ["with", w.name], name: w.name, dur: 1, ground: { tone: "field", variant: "diagonal" } }
}
/** a number in the product's own words (a price, a count), for the geometry's bars and figures */
const numbersIn = (x: TemplateCtx) => [x.copy.proof, x.copy.tagline, ...x.copy.features].join(" ").match(/[-−]?[$€£]?\d+(?:[.,]\d+)?%?/g)?.slice(0, 4) ?? []

const make = (shape: (x: TemplateCtx) => FlowScene[], motion?: string) => (x: TemplateCtx) => {
  const w = words(x)
  return flowComp(x, fitted({ name: w.name, accent: accentOf(x), pace: SOFT_MORPH, ...(motion ? { motion } : {}), scenes: shape(x) }))
}

/** a story told the same way in every motion style: the hook, the mark, what it does, the call */
const told = (x: TemplateCtx): FlowScene[] => {
  const w = words(x)
  return [W(w.hook, { tone: "field", variant: "diagonal" }), { kind: "brand", name: w.name, dur: 1, ground: { tone: "white" } }, W(w.tagline, { tone: "dark" }), { kind: "cards", cards: w.feats.slice(0, 3).map((f) => ({ lines: [f] })), dur: 1, ground: { tone: "dark" } }, end(x)]
}

const MOTIONS: [string, string, string][] = [
  ["soft", "Soft flow", "Every scene becomes the next through a shape they share: smooth ~1 s morphs, words wiped on, satin grounds."],
  ["kinetic", "Kinetic flow", "A new idea every ~0.8 s: snaps, word swaps, punches of the camera on the beat."],
  ["tour", "Tour flow", "The camera snapping round the product's parts, close on what's pressed."],
  ["orbit", "Orbit flow", "Spin-ups, arrivals out of a glow, lines turning straight."],
  ["cta", "Call-to-action flow", "Quick changes between long reads: a dot growing out of the full stop, a wipe from the corner."],
]

export const FLOW_TEMPLATES: Template[] = [
  ...MOTIONS.map(([id, name, hint]): Template => ({ id: `flow-${id}`, category: "product-launch", group: "motion", name, hint: `${hint} Made from your product's words and brand by the generator, held to its guardrails.`, scenes: 5, film: true, make: make(told, id) })),
  {
    id: "flow-dither",
    category: "product-launch",
    group: "engine",
    name: "Dither",
    hint: "The hook, then a flower unfolding in dithered pixels of your brand's colours, the mark, a butterfly flapping open, the call. Every scene drawn fresh by the generator.",
    scenes: 5,
    film: true,
    make: make((x) => [W(words(x).hook, { tone: "dark" }), { kind: "engine", engine: "dither", subject: "flower", dur: 1, ground: { tone: "dark" } }, { kind: "brand", name: words(x).name, dur: 1, ground: { tone: "white" } }, { kind: "engine", engine: "dither", subject: "butterfly", dur: 1, ground: { tone: "dark" } }, end(x)]),
  },
  {
    id: "flow-cartoon",
    category: "product-launch",
    group: "engine",
    name: "Cartoon",
    hint: "Flat colour with hand-drawn lines boiling on eights: a blob icon popping, doodles round what it does, a flower drawing itself, the call.",
    scenes: 5,
    film: true,
    make: make((x) => [{ kind: "engine", engine: "cartoon", subject: "blob", dur: 1, ground: { tone: "light" } }, W(words(x).hook, { tone: "dark" }), { kind: "engine", engine: "cartoon", subject: "doodles", dur: 1, ground: { tone: "light" } }, { kind: "engine", engine: "cartoon", subject: "flower", dur: 1, ground: { tone: "dark" } }, end(x)]),
  },
  {
    id: "flow-panels",
    category: "product-launch",
    group: "engine",
    name: "Panels",
    hint: "Motion graphics in upright panels that split, merge and slide from beat to beat; your features on their buttons, shapes in the rest, a selection drawn round one.",
    scenes: 4,
    film: true,
    make: make((x) => [W(words(x).hook, { tone: "light" }), { kind: "engine", engine: "mograph", words: words(x).feats.slice(0, 3), dur: 1, ground: { tone: "dark" } }, { kind: "brand", name: words(x).name, dur: 1, ground: { tone: "white" } }, end(x)]),
  },
  {
    id: "flow-geometry",
    category: "product-launch",
    group: "engine",
    name: "Deconstruct",
    hint: "The reference's geometry: glyphs gathering round your hook, dots spreading and stretching into bars, figures rolling, dashes streaming, a dot between two words swelling until it's the frame.",
    scenes: 4,
    film: true,
    make: make((x) => {
      const w = words(x)
      const nums = numbersIn(x)
      return [
        { kind: "engine", engine: "geometry", words: [w.hook], dur: 1, ground: { tone: "light" } },
        ...(nums.length ? [{ kind: "engine", engine: "geometry", numbers: nums, words: w.feats.slice(0, 3), dur: 1, ground: { tone: "light" } } as FlowScene] : []),
        { kind: "engine", engine: "geometry", reveal: ["meet", w.name], dur: 1, ground: { tone: "light" } },
        { kind: "brand", name: w.name, dur: 1, ground: { tone: "white" } },
        end(x),
      ]
    }),
  },
  {
    id: "flow-embed",
    category: "product-launch",
    group: "engine",
    name: "Embeds",
    hint: "Engines side by side and in a grid, framed in glass: dither beside cartoon, then panels, geometry, satin and dither together, then the call.",
    scenes: 4,
    film: true,
    make: make((x) => [W(words(x).hook, { tone: "dark" }), { kind: "engine", engine: "embed", layout: "split", style: "glass", slots: [{ engine: "dither", subject: "flower" }, { engine: "cartoon", subject: "flower" }], dur: 1, ground: { tone: "dark" } }, { kind: "engine", engine: "embed", layout: "grid", style: "flat", slots: [{ engine: "mograph" }, { engine: "geometry" }, { engine: "satin" }, { engine: "dither", subject: "orb" }], dur: 1, ground: { tone: "dark" } }, end(x)]),
  },
]
