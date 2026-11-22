// Gate switching: a film is composed, judged against the guardrails, and where a gate fails the decision behind it is
// switched (not argued with) and the film judged again, round after round, the best film seen kept. What each failure
// switches:
//   complete, read   the scene that's cut short is given the time it needs
//   still            the scene that sits still is drawn again (another variant, another move)
//   cuts             the third cut alike is switched to another that can carry the pair
//   colour           the scene whose ground broke the family is drawn again
//   camera, text     the scene is drawn again (the gates in decide.ts shouldn't let these happen at all)
//   product, type    can't be switched by the generator: a person has to capture the product, or change the words
// Every switch is logged with the finding that caused it. Pure.
import { regenerate, review } from "./compose.ts"
import { fitted, starts, type Flow } from "./flow.ts"
import type { Finding, Verdict } from "./guardrails.ts"
import type { Cut } from "./styles.ts"

const weight = (v: Verdict) => v.findings.reduce((n, f) => n + (f.level === "error" ? 100 : 10), 0)
/** the scene a finding is about: its own, or the one playing at its moment */
function sceneOf(f: Flow, x: Finding): number | null {
  if (x.scene !== undefined) return x.scene
  if (x.at === undefined) return null
  const at = starts(f)
  for (let i = at.length - 1; i >= 0; i--) if (x.at >= at[i] - 1e-6) return i
  return 0
}
const ALTERNATES: Cut[] = ["dissolve", "blur", "push", "snap", "slide"]

/** The film that passes the gates (or comes nearest), and the switches it took to get there. */
export function steer(plan: Flow, o: { rounds?: number } = {}): { flow: Flow; verdict: Verdict; log: string[] } {
  const log: string[] = []
  let cur = fitted(plan)
  let v = review(cur).verdict
  let best = { flow: cur, verdict: v }
  for (let round = 1; round <= (o.rounds ?? 6) && v.findings.length; round++) {
    let next = cur
    const touched = new Set<number>()
    for (const x of v.findings) {
      const i = sceneOf(next, x)
      if (i === null || touched.has(i)) continue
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
