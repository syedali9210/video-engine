// Studio — the engine's side of an export: hand the dev server a job, follow it, download what it made.
import { sceneLine } from "../quips"
import { useRef, useState } from "react"
import type { RenderConfig } from "./config"
import { toScript } from "./script"

export type ExportKind = "png" | "video"
export type ExportState =
  | { phase: "idle" }
  | { phase: "working"; kind: ExportKind; label: string; done: number; total: number; /** the scene being made, and what the engine says about it */ scene?: number; scenes?: number; line?: string }
  | { phase: "done"; kind: ExportKind; file: string; id?: string; /** the technical gate on the file (server/gates.ts) */ checks?: { pass: boolean; findings: { level: string; text: string }[] } }
  | { phase: "error"; message: string }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** which scene a frame falls in, and what kind of scene it is (a flow film's scene says so in its name or its flow) */
export function sceneAtFrame(comp: RenderConfig["comp"], frame: number, total: number) {
  const scenes = (comp as { scenes: { duration: number; name?: string; layers?: { anim?: string; from?: number; values?: Record<string, unknown> }[] }[] }).scenes ?? []
  const len = scenes.reduce((a, s) => a + s.duration, 0)
  let t = total > 1 ? (frame / total) * len : 0
  let i = 0
  while (i < scenes.length - 1 && t >= scenes[i].duration) (t -= scenes[i].duration), i++
  const sc = scenes[i]
  let kind = (sc?.name ?? "").split(":")[0].trim().toLowerCase()
  let words = (sc?.name ?? "").split(":").slice(1).join(":").trim()
  const flowL = sc?.layers?.find((l) => l.anim === "film-flow" && l.from !== undefined)
  if (flowL) {
    try {
      const f = JSON.parse(String(flowL.values?.spec ?? "")) as { scenes: { kind: string; engine?: string; text?: string; dur: number }[] }
      let at = 0
      const j = f.scenes.findIndex((s) => (Math.abs(at - (flowL.from ?? 0)) < 0.02 ? true : ((at += s.dur), false)))
      const fs = f.scenes[j]
      if (fs) (kind = fs.kind === "engine" ? fs.engine ?? "engine" : fs.kind), (words = fs.text ?? words)
    } catch {
      /* a scene of another kind: its name will do */
    }
  }
  return { i, n: scenes.length, kind, words }
}

/** A dropped background lives at a blob: URL only this tab can read; the renderer gets its own copy. */
const uploads = new Map<string, string>()
export async function serverMedia(blobUrl: string) {
  const known = uploads.get(blobUrl)
  if (known) return known
  const blob = await (await fetch(blobUrl)).blob()
  const r = await fetch("/__studio/media", { method: "POST", headers: { "content-type": blob.type || "application/octet-stream" }, body: blob })
  if (!r.ok) throw new Error("Couldn't hand the background to the renderer")
  const { url } = (await r.json()) as { url: string }
  uploads.set(blobUrl, url)
  return url
}

/** Hands a render to the dev server; the job's id comes back at once and the server renders on by itself. */
export async function submitJob(kind: ExportKind, cfg: RenderConfig, size: { w: number; h: number }, fps: number, draft = false, /** a preview, not an export: the lab doesn't learn from it */ quiet = false) {
  // a film exported is the strongest sign of taste there is: the lab learns from it (taste.ts), and never waits on it
  if (kind === "video" && cfg.comp.scenes.length > 1 && !quiet)
    void fetch("/__lab/signal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "export", script: toScript(cfg.comp, { id: "exported", name: "Exported film" }) }) }).catch(() => {})
  // render at twice the pixels per point for anything big, so the device's edges and the screen stay crisp
  const scale = !draft && Math.max(size.w, size.h) > 1400 ? 2 : 1
  const r = await fetch("/__studio/jobs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ config: cfg, kind, width: size.w, height: size.h, scale, fps, draft }),
  }).catch(() => null)
  if (!r || !r.ok) throw new Error("Exports are rendered by the engine's dev server: run it with npm run dev.")
  return ((await r.json()) as { id: string }).id
}

export function useExport() {
  const [state, setState] = useState<ExportState>({ phase: "idle" })
  const busy = useRef(false)

  async function run(kind: ExportKind, config: () => Promise<RenderConfig>, size: { w: number; h: number }, fps: number, name: string, draft = false) {
    if (busy.current) return
    busy.current = true
    try {
      setState({ phase: "working", kind, label: "Starting the renderer…", done: 0, total: 0 })
      const cfg = await config()
      const id = await submitJob(kind, cfg, size, fps, draft)
      let checks: { pass: boolean; findings: { level: string; text: string }[] } | undefined
      for (;;) {
        await sleep(350)
        const s = (await (await fetch(`/__studio/jobs/${id}`)).json()) as { state: string; frame: number; total: number; error?: string; checks?: typeof checks }
        if (s.state === "error") throw new Error(s.error || "The render failed")
        if (s.state === "done") {
          checks = s.checks
          break
        }
        const label = s.state === "queued" ? "Waiting for the renderer…" : s.state === "encoding" ? "Encoding…" : s.total > 1 ? `Rendering frame ${s.frame} of ${s.total}` : "Rendering…"
        // the scene being made, and the engine's line about it (a new one every few seconds)
        const at = s.state === "rendering" && s.total > 1 ? sceneAtFrame(cfg.comp, s.frame, s.total) : null
        const line = at ? sceneLine(at.kind, at.words, at.i, Math.floor(Date.now() / 3200)) : undefined
        setState({ phase: "working", kind, label, done: s.frame, total: s.total, ...(at ? { scene: at.i, scenes: at.n, line } : {}) })
      }
      // a transparent video comes back as ProRes 4444 with alpha
      const ext = kind === "png" ? "png" : cfg.transparent ? "mov" : "mp4"
      const file = `${name}.${ext}`
      const a = Object.assign(document.createElement("a"), { href: `/__studio/jobs/${id}/file`, download: file })
      document.body.appendChild(a)
      a.click()
      a.remove()
      setState({ phase: "done", kind, file, checks, id })
    } catch (e) {
      setState({ phase: "error", message: (e as Error).message })
    } finally {
      busy.current = false
    }
  }

  return { state, run, reset: () => setState({ phase: "idle" }) }
}
