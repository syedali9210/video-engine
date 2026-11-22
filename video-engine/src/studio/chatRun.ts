// The Claude chat's tools, run on the film that's open (chatTools.ts says what they are). A generated film is changed
// through its plan, the way the generator would: every change is fitted again and steered through the gates (only
// the scene it touched, unless it touched the whole film), and what the gates said goes back to Claude. A Studio film
// takes its words, cuts, lengths and order. Each tool returns the film after it, what to tell Claude, and a line for
// the chat. Pure: no DOM, no network.
import type { Comp, ComponentLayer, Scene } from "./comp"
import { compose } from "./compose"
import { fitted, type Flow, type FlowScene } from "./flow"
import { flowSceneName, flowScenes } from "./flowTemplates"
import { flowOf, recut } from "./FlowTools"
import { retimed } from "./library"
import { TRANSITIONS } from "./sceneCuts"
import { STYLES } from "./styles"
import { retake, sceneOf, steer } from "./steer"
import { CATALOGUE } from "./transitions"
import { GROUND_TONES, type Ground } from "./graph"
import type { Sel } from "./Stage"

export type Ctx = { comp: Comp; sel: Sel }
export type Done = Ctx & { result: string; note: string; error?: boolean }

/** the generated part of a film: the one flow its generated scenes play, which flow scene each Studio scene shows (-1:
    a scene built in the Studio), and whether every scene is generated */
export function generatedFilm(comp: Comp): { f: Flow; map: number[]; whole: boolean } | null {
  let f: Flow | null = null
  const map = comp.scenes.map((sc) => {
    const L = sc.layers.find((l): l is ComponentLayer => l.kind === "component" && l.anim === "film-flow" && l.from !== undefined && !l.hidden)
    const o = L ? flowOf(L) : null
    if (o) f ??= o.f
    return o ? o.j : -1
  })
  return f ? { f, map, whole: map.every((j) => j >= 0) } : null
}

const say = (s: FlowScene) =>
  s.kind === "words" ? `"${s.text}"` : s.kind === "brand" ? `brand "${s.name}"` : s.kind === "end" ? `call to action "${s.lead} ${s.tail}"` : s.kind === "engine" ? `${s.engine} picture${s.words?.length ? ` with "${s.words.join(", ")}"` : ""}${s.numbers?.length ? ` (figures ${s.numbers.join(", ")})` : ""}` : s.kind
const groundName = (g: Ground) => (g.tone === "field" ? `field (${g.variant})` : g.tone)
const titleOf = (sc: Scene) => sc.layers.filter((l) => l.kind === "text" && !l.hidden).sort((a, b) => (b.kind === "text" ? b.size : 0) - (a.kind === "text" ? a.size : 0))[0]

/** The film as it is now, in a few lines, for the start of each turn. */
export function describeFilm(comp: Comp, sel: Sel): string {
  const picked = Math.max(0, comp.scenes.findIndex((s) => s.id === sel.scene)) + 1
  const len = comp.scenes.reduce((a, s) => a + s.duration, 0)
  const g = generatedFilm(comp)
  const ch = g ? compose(g.f).choices : null
  const studio = (sc: Scene, i: number) => {
    const t = titleOf(sc)
    const devices = sc.layers.filter((l) => l.kind === "device").length
    return `${i + 1}. built in the Studio, "${sc.name}" · ${sc.duration.toFixed(1)} s${i > 0 ? ` · cut in: ${sc.transition}` : ""}${t && t.kind === "text" ? ` · title "${t.text.replace(/\|/g, " ")}"` : ""}${devices ? ` · ${devices} device${devices > 1 ? "s" : ""}` : ""}`
  }
  const lines = comp.scenes.map((sc, i) => {
    const j = g ? g.map[i] : -1
    if (!g || !ch || j < 0) return studio(sc, i)
    const s = g.f.scenes[j]
    const cut = j > 0 ? ` · cut in: ${ch.transitions[j]}${g.f.style?.transitions?.[j] ? " (set by hand)" : " (the engine's pick)"}` : ""
    return `${i + 1}. generated ${s.kind}: ${say(s)} · ground ${groundName(s.ground as Ground)} · ${sc.duration.toFixed(1)} s${cut}`
  })
  const head = g && ch ? `${g.whole ? "A generated film" : "A film of generated scenes and Studio scenes"}, "${g.f.name}" · moves in the ${STYLES[ch.motion]?.name ?? ch.motion} style · brand colour ${g.f.accent}` : `A Studio film${comp.brand?.accent ? ` · brand colour ${comp.brand.accent}` : ""}`
  return [`${head} · ${comp.scenes.length} scenes · ${len.toFixed(1)} s · size ${comp.size.replace("x", ":")}`, ...lines, `Picked: scene ${picked}.`].join("\n")
}

/** the film steered through its gates (only scene `only`'s decisions, or the whole film's), and what they said */
function gated(f: Flow, only?: number): { flow: Flow; said: string; passes: boolean } {
  const s = steer(fitted(f), only === undefined ? {} : { only })
  const switched = s.log.filter((l) => !/^every gate passes|^needs a person/.test(l))
  const all = s.verdict.findings
  const here = only === undefined ? all : all.filter((x) => sceneOf(s.flow, x) === only)
  const elsewhere = all.length - here.length
  const said =
    (here.length ? `The gates found ${here.length} thing${here.length > 1 ? "s" : ""} to fix here: ${here.slice(0, 3).map((x) => x.text).join("; ")}.` : only === undefined ? "Every gate passes." : "This scene passes every gate.") +
    (elsewhere ? ` (${elsewhere} elsewhere in the film, left as they were.)` : "")
  return { flow: s.flow, said: switched.length ? `${said} The engine switched: ${switched.slice(0, 3).join("; ")}.` : said, passes: !here.length }
}

/** the Studio scenes for a new flow: re-cut in place when its scenes are the same ones, built again when they aren't */
function withFlow(comp: Comp, next: Flow, same: boolean): Comp {
  if (same) {
    const c = recut(comp, next)
    // a scene still named for what it said takes its new words
    return { ...c, scenes: c.scenes.map((sc, i) => (sc.name.startsWith(`${next.scenes[i]?.kind}:`) && next.scenes[i] ? { ...sc, name: flowSceneName(next.scenes[i]) } : sc)) }
  }
  return { ...comp, scenes: flowScenes(next) }
}
/** a style's per-scene choices, with scene j taken out, put in or moved, so they stay with their scenes */
const spliceStyle = (f: Flow, edit: <T>(a: T[]) => T[]): Flow["style"] =>
  f.style ? { ...f.style, ...(f.style.variants ? { variants: edit(f.style.variants) } : {}), ...(f.style.transitions ? { transitions: edit(f.style.transitions) } : {}) } : f.style

const fail = (ctx: Ctx, result: string): Done => ({ ...ctx, result, note: result, error: true })

/** One tool on the film. Anything it can't do comes back as an error Claude reads (and the chat shows). */
export function runTool(name: string, input: Record<string, unknown>, ctx: Ctx): Done {
  const { comp } = ctx
  const n = comp.scenes.length
  const num = (k: string) => (typeof input[k] === "number" ? Math.round(input[k] as number) : NaN)
  const text = typeof input.text === "string" ? input.text.trim() : ""
  const i = num("scene") - 1
  const needScene = name !== "set_style" && name !== "set_color" && name !== "add_scene"
  if (needScene && !(i >= 0 && i < n)) return fail(ctx, `There's no scene ${num("scene")}: the film has ${n}.`)
  const g = generatedFilm(comp)
  const pick = (c: Comp, k: number): Sel => ({ scene: c.scenes[Math.max(0, Math.min(c.scenes.length - 1, k))].id })
  const ok = (c: Comp, result: string, note: string, k = i): Done => ({ comp: c, sel: k >= 0 ? pick(c, k) : ctx.sel, result, note })

  if (name === "pick_scene") return ok(comp, `Scene ${i + 1} is picked.`, `Picked scene ${i + 1}`)

  const filmWide = name === "set_style" || name === "set_color"
  const structural = name === "add_scene" || name === "remove_scene" || name === "move_scene"
  const viaFlow = !!g && (filmWide ? true : structural ? g.whole : g.map[i] >= 0)
  if (g && name === "add_scene" && !g.whole) return fail(ctx, "This film mixes generated scenes with Studio scenes: add a scene with the + under the stage.")
  if (g && viaFlow) {
    const { f, map } = g
    const j = needScene ? map[i] : -1
    if (name === "set_words") {
      if (!text) return fail(ctx, "Those words are empty.")
      const s = f.scenes[j]
      const [lead, ...rest] = text.split(/\s+/)
      const next: FlowScene | null =
        s.kind === "words" ? { ...s, text } : s.kind === "brand" ? { ...s, name: text } : s.kind === "end" ? { ...s, lead, tail: rest.join(" ") || s.tail } : s.kind === "engine" && s.words?.length ? { ...s, words: [text, ...s.words.slice(1)] } : null
      if (!next) return fail(ctx, `Scene ${i + 1} is a ${s.kind} scene: it has no words of its own to change.`)
      const r = gated({ ...f, scenes: f.scenes.map((x, k) => (k === j ? next : x)) }, j)
      return ok(withFlow(comp, r.flow, true), `Scene ${i + 1} now says "${text}". ${r.said}`, `Scene ${i + 1}: new words`)
    }
    if (name === "set_cut") {
      if (j === 0) return fail(ctx, "The first scene opens the film: there's no cut into it.")
      const cut = String(input.cut)
      if (cut !== "auto" && !(cut in CATALOGUE)) return fail(ctx, `A generated film's cuts are: ${Object.keys(CATALOGUE).join(", ")}.`)
      const ts = Array.from({ length: f.scenes.length }, (_, k) => (k === j ? (cut === "auto" ? null : cut) : (f.style?.transitions?.[k] ?? null))) as NonNullable<Flow["style"]>["transitions"]
      const r = gated({ ...f, style: { ...(f.style ?? {}), transitions: ts } }, j)
      const got = compose(r.flow).choices.transitions[j]
      const said = cut === "auto" ? `The engine chose ${got} for the cut into scene ${i + 1}.` : got === cut ? `The cut into scene ${i + 1} is now ${CATALOGUE[cut as keyof typeof CATALOGUE].name}.` : `${CATALOGUE[cut as keyof typeof CATALOGUE].name} can't carry these two scenes, so the engine kept ${got}.`
      return ok(withFlow(comp, r.flow, true), `${said} ${r.said}`, `Scene ${i + 1}: cut ${got}`)
    }
    if (name === "regenerate_scene") {
      const r = retake(f, j)
      const c = withFlow(comp, r.flow, true)
      const said = `${r.changed.join("; ")}. ${r.passes ? "It passes every gate." : `Still to fix: ${r.here.map((x) => x.text).join("; ")}.`}`
      return ok(c, `Scene ${i + 1} drawn again: ${said}`, `Scene ${i + 1}: a new take${r.passes ? " · passes every gate" : ""}`)
    }
    if (name === "set_ground") {
      const tone = String(input.tone)
      if (!(GROUND_TONES as readonly string[]).includes(tone)) return fail(ctx, `The grounds are: ${GROUND_TONES.join(", ")}.`)
      const was = f.scenes[j].ground as Ground
      const ground = (tone === "field" ? { tone, variant: was.tone === "field" ? was.variant : "diagonal" } : { tone }) as Ground
      const r = gated({ ...f, scenes: f.scenes.map((x, k) => (k === j ? ({ ...x, ground } as FlowScene) : x)) }, j)
      return ok(withFlow(comp, r.flow, true), `Scene ${i + 1} stands on ${tone} now. ${r.said}`, `Scene ${i + 1}: ${tone} ground`)
    }
    if (name === "set_style") {
      const style = String(input.style)
      if (!STYLES[style]) return fail(ctx, `The styles are: ${Object.keys(STYLES).join(", ")}.`)
      const r = gated({ ...f, motion: style, style: { ...(f.style ?? {}), motion: style } })
      return ok(withFlow(comp, r.flow, true), `The film moves in the ${STYLES[style].name} style now. ${r.said}`, `Style: ${STYLES[style].name}`, Math.max(0, comp.scenes.findIndex((s) => s.id === ctx.sel.scene)))
    }
    if (name === "set_length") {
      const sec = typeof input.seconds === "number" ? input.seconds : NaN
      if (!(sec > 0 && sec <= 60)) return fail(ctx, "A length between 0 and 60 seconds, please.")
      const r = gated({ ...f, scenes: f.scenes.map((x, k) => (k === j ? { ...x, dur: sec } : x)) }, j)
      const got = r.flow.scenes[j].dur
      return ok(withFlow(comp, r.flow, true), `${Math.abs(got - sec) > 0.05 ? `Scene ${i + 1} is ${got.toFixed(2)} s: its animation needs that long.` : `Scene ${i + 1} is ${got.toFixed(2)} s.`} ${r.said}`, `Scene ${i + 1}: ${got.toFixed(1)} s`)
    }
    if (name === "add_scene") {
      const after = num("after")
      if (!(after >= 0 && after <= f.scenes.length)) return fail(ctx, `After a scene from 0 to ${f.scenes.length}, please.`)
      if (!text) return fail(ctx, "A new scene needs its words.")
      const near = f.scenes[Math.max(0, after - 1)]
      const add = { kind: "words", text, dur: 1, ground: near?.ground ?? { tone: "dark" } } as FlowScene
      const at = after
      const r = gated({ ...f, scenes: [...f.scenes.slice(0, at), add, ...f.scenes.slice(at)], style: spliceStyle(f, (a) => [...a.slice(0, at), null as never, ...a.slice(at)]) }, at)
      return ok(withFlow(comp, r.flow, false), `A scene saying "${text}" is now scene ${at + 1}. ${r.said}`, `Added scene ${at + 1}`, at)
    }
    if (name === "remove_scene") {
      if (f.scenes.length < 2) return fail(ctx, "A film needs at least one scene.")
      const r = gated({ ...f, scenes: f.scenes.filter((_, k) => k !== j), style: spliceStyle(f, (a) => a.filter((_, k) => k !== j)) })
      return ok(withFlow(comp, r.flow, false), `Scene ${i + 1} is gone; the film has ${r.flow.scenes.length} scenes. ${r.said}`, `Removed scene ${i + 1}`, Math.min(i, r.flow.scenes.length - 1))
    }
    if (name === "move_scene") {
      const to = num("to") - 1
      if (!(to >= 0 && to < f.scenes.length)) return fail(ctx, `A place from 1 to ${f.scenes.length}, please.`)
      const move = <T,>(a: T[]) => {
        const out = [...a]
        const [x] = out.splice(j, 1)
        out.splice(to, 0, x)
        return out
      }
      const r = gated({ ...f, scenes: move(f.scenes), style: spliceStyle(f, move) })
      return ok(withFlow(comp, r.flow, false), `Scene ${i + 1} is now scene ${to + 1}. ${r.said}`, `Moved scene ${i + 1} to ${to + 1}`, to)
    }
    if (name === "set_color") {
      const hex = typeof input.hex === "string" ? input.hex.trim() : ""
      if (!/^#[0-9a-f]{6}$/i.test(hex)) return fail(ctx, "A colour like #3d5afe, please.")
      const r = gated({ ...f, accent: hex })
      const c = withFlow(comp, r.flow, true)
      return ok(comp.brand ? { ...c, brand: { ...comp.brand, accent: hex } } : c, `The film's gradients are drawn from ${hex} now. ${r.said}`, `Colour ${hex}`, Math.max(0, comp.scenes.findIndex((s) => s.id === ctx.sel.scene)))
    }
    return fail(ctx, `There's no tool called ${name}.`)
  }

  // a Studio film: its words, cuts, lengths and order
  const sc = comp.scenes[i]
  const scenes = (fn: (ss: Scene[]) => Scene[]) => ({ ...comp, scenes: fn(comp.scenes) })
  if (name === "set_words") {
    const t = sc && titleOf(sc)
    if (!t || t.kind !== "text") return fail(ctx, `Scene ${i + 1} has no title to change.`)
    if (!text) return fail(ctx, "Those words are empty.")
    return ok(scenes((ss) => ss.map((x, k) => (k === i ? { ...x, layers: x.layers.map((l) => (l.id === t.id ? { ...t, text } : l)) } : x))), `Scene ${i + 1}'s title now reads "${text}".`, `Scene ${i + 1}: new words`)
  }
  if (name === "set_cut") {
    if (i === 0) return fail(ctx, "The first scene opens the film: there's no cut into it.")
    const cut = String(input.cut) === "auto" ? "cut" : String(input.cut)
    const t = TRANSITIONS.find((x) => x.id === cut)
    if (!t) return fail(ctx, `This film's cuts are: ${TRANSITIONS.map((x) => x.id).join(", ")}.`)
    return ok(scenes((ss) => ss.map((x, k) => (k === i ? { ...x, transition: t.id } : x))), `The cut into scene ${i + 1} is now ${t.name}.`, `Scene ${i + 1}: cut ${t.name}`)
  }
  if (name === "set_length") {
    const sec = typeof input.seconds === "number" ? input.seconds : NaN
    if (!(sec > 0 && sec <= 60)) return fail(ctx, "A length between 0 and 60 seconds, please.")
    return ok(scenes((ss) => ss.map((x, k) => (k === i ? retimed(x, sec) : x))), `Scene ${i + 1} is ${sec.toFixed(1)} s.`, `Scene ${i + 1}: ${sec.toFixed(1)} s`)
  }
  if (name === "remove_scene") {
    if (n < 2) return fail(ctx, "A film needs at least one scene.")
    return ok(scenes((ss) => ss.filter((_, k) => k !== i)), `Scene ${i + 1} is gone.`, `Removed scene ${i + 1}`, Math.min(i, n - 2))
  }
  if (name === "move_scene") {
    const to = num("to") - 1
    if (!(to >= 0 && to < n)) return fail(ctx, `A place from 1 to ${n}, please.`)
    return ok(
      scenes((ss) => {
        const out = [...ss]
        const [x] = out.splice(i, 1)
        out.splice(to, 0, x)
        return out
      }),
      `Scene ${i + 1} is now scene ${to + 1}.`,
      `Moved scene ${i + 1} to ${to + 1}`,
      to,
    )
  }
  if (name === "set_color") {
    const hex = typeof input.hex === "string" ? input.hex.trim() : ""
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return fail(ctx, "A colour like #3d5afe, please.")
    if (!comp.brand) return fail(ctx, "This film has no brand colour to change: set the brand in the Studio first.")
    return ok({ ...comp, brand: { ...comp.brand, accent: hex } }, `The brand colour is ${hex} now.`, `Colour ${hex}`, Math.max(0, comp.scenes.findIndex((s) => s.id === ctx.sel.scene)))
  }
  return fail(ctx, `That works on a generated film only: this one is built in the Studio (its words, cuts, lengths and order can change).`)
}
