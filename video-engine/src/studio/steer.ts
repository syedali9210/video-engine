// Gate switching: a film is composed, judged against the guardrails, and where a gate fails the decision behind it is
// switched (not argued with) and the film judged again, round after round, the best film seen kept. What each failure
// switches:
//   complete, read   the scene that's cut short is given the time it needs
//   still            the scene that sits still is drawn again (another variant, another move)
//   cuts             the third cut alike is switched to another that can carry the pair
//   colour           the scene whose ground broke the family is drawn again
//   camera, text     the scene is drawn again (the gates in decide.ts shouldn't let these happen at all)
//   product, type    can't be switched by the generator: a person has to capture the product, or change the words
// Every switch is logged with the finding that caused it.
//
// A retake (one scene drawn again on its own, from the Studio) runs the same switching held to that one scene: a new
// seed, its failing decisions switched until its gates pass, and its take compared with the one it replaces, element
// by element and key by key, so a take that comes out the same is never handed back (another seed is drawn). Pure.
import { regenerate, review } from "./compose.ts"
import { fitted, starts, type Flow } from "./flow.ts"
import type { Finding, Verdict } from "./guardrails.ts"
import type { Cut } from "./styles.ts"

const weight = (v: Verdict) => v.findings.reduce((n, f) => n + (f.level === "error" ? 100 : 10), 0)
/** the scene a finding is about: its own, or the one playing at its moment */
export function sceneOf(f: Flow, x: Finding): number | null {
  if (x.scene !== undefined) return x.scene
  if (x.at === undefined) return null
  const at = starts(f)
  for (let i = at.length - 1; i >= 0; i--) if (x.at >= at[i] - 1e-6) return i
  return 0
}
const ALTERNATES: Cut[] = ["dissolve", "blur", "push", "snap", "slide"]
/** the cuts a retake tries, in order, when its scene has nothing drawn from its seed */
const CUT_TRIES: Cut[] = ["dissolve", "blur", "push", "slide", "morph", "snap", "iris", "wipe", "fill", "dot", "radial", "sweep", "ink", "bars"]

/** The film that passes the gates (or comes nearest), and the switches it took to get there. */
export function steer(plan: Flow, o: { rounds?: number; /** switch only this scene's decisions (a retake): the rest of the film is left as it is */ only?: number } = {}): { flow: Flow; verdict: Verdict; log: string[] } {
  const log: string[] = []
  let cur = fitted(plan)
  let v = review(cur).verdict
  let best = { flow: cur, verdict: v }
  for (let round = 1; round <= (o.rounds ?? 6) && v.findings.length; round++) {
    let next = cur
    const touched = new Set<number>()
    for (const x of v.findings) {
      const i = sceneOf(next, x)
      if (i === null || touched.has(i) || (o.only !== undefined && i !== o.only)) continue
      const s = next.scenes[i]
      if (x.rule === "complete" || x.rule === "read") {
        next = { ...next, scenes: next.scenes.map((y, k) => (k === i ? { ...y, dur: y.dur + 0.4 } : y)) }
        log.push(`round ${round}: ${s.kind} (scene ${i + 1}) given 0.4 s more: ${x.text}`)
      } else if (x.rule === "still" && review(next).graph.needs[i] < s.dur - 0.2) {
        // the scene's own animation is over and it holds on: the hold was dead time, so the scene ends sooner
        const need = review(next).graph.needs[i]
        next = { ...next, scenes: next.scenes.map((y, k) => (k === i ? { ...y, dur: need } : y)) }
        log.push(`round ${round}: ${s.kind} (scene ${i + 1}) trimmed to ${need.toFixed(2)} s, its own length: ${x.text}`)
      } else if (x.rule === "still" || x.rule === "colour" || x.rule === "camera" || x.rule === "text") {
        next = regenerate(next, i)
        log.push(`round ${round}: ${s.kind} (scene ${i + 1}) drawn again: ${x.text}`)
      } else if (x.rule === "cuts") {
        const was = review(next).graph.choices.transitions[i]
        const to = ALTERNATES.find((c) => c !== was) ?? "dissolve"
        const ts = Array.from({ length: next.scenes.length }, (_, k) => (k === i ? to : next.style?.transitions?.[k] ?? null))
        next = { ...next, style: { ...(next.style ?? {}), transitions: ts } }
        log.push(`round ${round}: the cut into ${s.kind} (scene ${i + 1}) switched from ${was} to ${to}: ${x.text}`)
      } else {
        log.push(`needs a person: ${x.text}`)
        continue
      }
      touched.add(i)
    }
    if (next === cur) break
    cur = fitted(next)
    v = review(cur).verdict
    if (weight(v) < weight(best.verdict)) best = { flow: cur, verdict: v }
  }
  if (!best.verdict.findings.length) log.push("every gate passes")
  return { flow: best.flow, verdict: best.verdict, log }
}

/* ---------------- a retake: one scene drawn again, held to its gates, never the same ---------------- */

/** a scene's take as the film draws it: what it was built from, and a print of everything in its stretch of the film
    (each element's kind, content and keys; the camera's keys; the grounds), numbers rounded, so two takes that would
    render alike print alike */
export type Take = { variant: string; cutIn: string | null; cutOut: string | null; backdrop: string | null; dur: number; seed: number | null; print: string }
const round = (_k: string, v: unknown) => (typeof v === "number" ? Math.round(v * 100) / 100 : v)
const printOf = (x: unknown) => {
  const j = JSON.stringify(x, round)
  let h = 2166136261
  for (let k = 0; k < j.length; k++) h = Math.imul(h ^ j.charCodeAt(k), 16777619)
  return (h >>> 0).toString(36) + ":" + j.length
}
export function takeOf(f: Flow, i: number, g = review(f).graph): Take {
  const at = starts(f)
  const a = at[i] ?? 0
  const b = a + (f.scenes[i]?.dur ?? 0)
  const within = (t0: number, t1: number) => t1 > a + 1e-3 && t0 < b - 1e-3
  const els = g.els.filter((e) => within(e.a, e.b)).map((e) => ({ k: e.kind, c: e.c, a: e.a - a, b: e.b - a, keys: e.keys.map((y) => ({ ...y, t: y.t - a })) }))
  const cam = g.cam.filter((y) => y.t >= a - 1e-3 && y.t <= b + 1e-3).map((y) => ({ ...y, t: y.t - a }))
  const grounds = g.grounds.filter((y) => within(y.t, y.t + Math.max(0.01, y.blend)) || (y.t <= a && y.t >= a - 0.5))
  const backdrop = grounds.map((y) => y.g.motion?.kind).find(Boolean) ?? null
  return {
    variant: g.choices.variants[i],
    cutIn: g.choices.transitions[i] ?? null,
    cutOut: g.choices.transitions[i + 1] ?? null,
    backdrop,
    dur: f.scenes[i]?.dur ?? 0,
    seed: f.scenes[i]?.seed ?? null,
    print: printOf({ els, cam, grounds: grounds.map((y) => ({ ...y, t: y.t - a })) }),
  }
}

/** how a variant moves, in words */
const MOVES: Record<string, string> = {
  pullback: "pulled back from close",
  wipe: "wiped on",
  rise: "rising in",
  word: "word by word",
  type: "typed, a dot leading",
  swipe: "swiped in out of a blur",
  pop: "popped in",
  dot: "out of a dot",
  between: "between the lines",
  center: "centred",
  icon: "out of its icon",
  fly: "flying in",
  morph: "morphing from the last shape",
  skeleton: "from a grey placeholder",
}
const moveOf = (v: string) => MOVES[v] ?? v
const cutName = (c: string | null) => (c ? c[0].toUpperCase() + c.slice(1) : "none")

/** what changed from one take of a scene to the next, in words */
export function changes(was: Take, now: Take, kind: string): string[] {
  const out: string[] = []
  if (now.variant !== was.variant) out.push(`it moves differently: ${moveOf(now.variant)} (was ${moveOf(was.variant)})`)
  if (now.cutIn !== was.cutIn) out.push(`the cut into it: ${cutName(now.cutIn)} (was ${cutName(was.cutIn)})`)
  if (now.cutOut !== was.cutOut) out.push(`the cut out of it: ${cutName(now.cutOut)} (was ${cutName(was.cutOut)})`)
  if (now.backdrop !== was.backdrop) out.push(now.backdrop ? `the graphics behind it: ${now.backdrop}${was.backdrop ? ` (was ${was.backdrop})` : ""}` : "no graphics behind it now")
  if (Math.abs(now.dur - was.dur) > 0.05) out.push(`its length: ${now.dur.toFixed(2)} s (was ${was.dur.toFixed(2)} s), fitted to its animation`)
  if (!out.length) out.push(kind === "engine" ? "the engine's picture composed again from a new seed" : "its choreography drawn again from a new seed: where things come from, when, and how they land")
  return out
}

export type Retake = {
  /** the film with the new take in it */
  flow: Flow
  verdict: Verdict
  /** every switch the gates made, take by take */
  log: string[]
  /** what's different, in words */
  changed: string[]
  was: Take
  now: Take
  /** how many seeds were drawn to get it */
  tries: number
  /** this scene passes every gate */
  passes: boolean
  /** findings elsewhere in the film, left as they were */
  elsewhere: Finding[]
  /** findings on this scene still (when no seed passed) */
  here: Finding[]
}

/** One scene drawn again: a new seed, held to its gates (its failing decisions switched, only its own), and never the
    take it replaces: a take that prints the same is drawn again from the next seed. The best take seen is kept (one
    that passes ends the search). The rest of the film stays as it was. */
export function retake(f: Flow, i: number, o: { tries?: number; rounds?: number } = {}): Retake {
  const was = takeOf(f, i)
  const kind = f.scenes[i]?.kind ?? "scene"
  const log: string[] = []
  const onScene = (fl: Flow, v: Verdict) => v.findings.filter((x) => sceneOf(fl, x) === i)
  let cand = f
  let best: { flow: Flow; verdict: Verdict; now: Take; w: number; k: number } | null = null
  const tries = o.tries ?? 6
  let k = 0
  for (k = 1; k <= tries; k++) {
    cand = regenerate(cand, i)
    const s = steer(cand, { rounds: o.rounds ?? 4, only: i })
    for (const line of s.log) if (!/^needs a person|every gate passes/.test(line)) log.push(`take ${k}, ${line}`)
    const now = takeOf(s.flow, i)
    if (now.print === was.print) {
      log.push(`take ${k} came out the same as the take it replaces: drawn again from the next seed`)
      cand = s.flow
      continue
    }
    const here = onScene(s.flow, s.verdict)
    const w = weight({ ...s.verdict, findings: here })
    if (!best || w < best.w) best = { flow: s.flow, verdict: s.verdict, now, w, k }
    if (w === 0) break
    log.push(`take ${k} still has ${here.length} ${here.length === 1 ? "finding" : "findings"} on this scene: another seed`)
    cand = s.flow
  }
  if (!best) {
    // nothing in this scene is drawn from its seed (one way to arrive, no graphics behind it): the cut into it (out of
    // it, for the opening) is switched instead, to the next one the transition engine lets this pair take
    const at = i > 0 ? i : i + 1
    const had = review(cand).graph.choices.transitions[at] ?? null
    for (const c of CUT_TRIES) {
      if (c === had || at >= cand.scenes.length) continue
      const ts = Array.from({ length: cand.scenes.length }, (_, x) => (x === at ? c : (cand.style?.transitions?.[x] ?? null)))
      const fl = fitted({ ...cand, style: { ...(cand.style ?? {}), transitions: ts } })
      const now = takeOf(fl, i)
      if (now.print === was.print) continue
      const v = review(fl).verdict
      const w = weight({ ...v, findings: onScene(fl, v) })
      if (!best || w < best.w) best = { flow: fl, verdict: v, now, w, k: tries }
      if (w === 0) break
    }
    if (best) log.push(`no seed changes this scene (it has one way to arrive): the cut ${i > 0 ? "into" : "out of"} it switched to ${best.now[i > 0 ? "cutIn" : "cutOut"]}`)
  }
  if (!best) {
    const v = review(cand).verdict
    return { flow: cand, verdict: v, log: [...log, "every seed and every cut drew this scene alike: it has nothing left to vary"], changed: [], was, now: takeOf(cand, i), tries, passes: onScene(cand, v).length === 0, elsewhere: v.findings.filter((x) => sceneOf(cand, x) !== i), here: onScene(cand, v) }
  }
  const here = onScene(best.flow, best.verdict)
  const elsewhere = best.verdict.findings.filter((x) => sceneOf(best!.flow, x) !== i)
  log.push(here.length ? `kept take ${best.k}, the nearest to passing` : `kept take ${best.k}: it passes every gate on this scene`)
  return { flow: best.flow, verdict: best.verdict, log, changed: changes(was, best.now, kind), was, now: best.now, tries: Math.min(k, tries), passes: here.length === 0, elsewhere, here }
}
