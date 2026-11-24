#!/usr/bin/env node
// Renders every Home template as a short looping preview (public/previews/<id>.mp4 and a still, <id>.jpg) through the
// running dev server, made from the product that's open, the way a click on its card makes it. Home plays these on
// every card, all the time; a template without one shows its drawn poster until it has one.
// Run: npm run dev, then npm run previews            (or npm run previews <id> <id>… for just those; --force redoes)
import { spawn, execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, renameSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const ENGINE = process.env.ENGINE_URL || "http://localhost:5180"
const OUT = join(root, "public", "previews")
const args = process.argv.slice(2)
const only = args.filter((a) => !a.startsWith("--"))
const force = args.includes("--force")
const WIDTH = 640 // the render's longer side, px
const SECONDS = 14 // a preview loops at most this much of its film
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
mkdirSync(OUT, { recursive: true })

const up = await fetch(ENGINE).catch(() => null)
if (!up) {
  console.error(`previews: no dev server at ${ENGINE} (start it with npm run dev)`)
  process.exit(1)
}
const chrome = process.env.STUDIO_CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync)
if (!chrome) throw new Error("No Chrome or Edge (set STUDIO_CHROME).")
const ffmpeg = process.env.FFMPEG || "ffmpeg"

const profile = mkdtempSync(join(tmpdir(), "engine-previews-"))
const proc = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] })
const wsUrl = await new Promise((ok, no) => {
  let e = ""
  const t = setTimeout(() => no(new Error("Chrome didn't start")), 20000)
  proc.stderr.on("data", (b) => {
    e += b
    const m = e.match(/DevTools listening on (ws:\/\/\S+)/)
    if (m) (clearTimeout(t), ok(m[1]))
  })
})
const port = new URL(wsUrl).port
let page
for (let i = 0; i < 50 && !page; i++) {
  page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page")
  if (!page) await sleep(100)
}
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let seq = 0
const wait = new Map()
ws.onmessage = (m) => {
  const d = JSON.parse(m.data)
  if (d.id && wait.has(d.id)) (wait.get(d.id)(d), wait.delete(d.id))
}
const send = (method, params = {}) =>
  new Promise((ok, no) => {
    const id = ++seq
    wait.set(id, (d) => (d.error ? no(new Error(d.error.message)) : ok(d.result)))
    ws.send(JSON.stringify({ id, method, params }))
  })
const run = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result?.value
}

const made = []
const failed = []
try {
  await send("Page.enable")
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  // a file saved mid-run mustn't reload the page between a template and its render: the live-reload socket stays shut
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const WS = window.WebSocket; const quiet = function (url, protocols) { if (String(protocols ?? "").includes("vite-hmr")) return { readyState: 0, send() {}, close() {}, addEventListener() {}, removeEventListener() {} }; return new WS(url, protocols) }; quiet.prototype = WS.prototype; Object.assign(quiet, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = quiet })()`,
  })
  await send("Page.navigate", { url: ENGINE })
  for (let i = 0; i < 200 && !(await run("!!window.__engine && typeof window.__engine.catalog === 'function'")); i++) await sleep(150)
  const catalog = await run("window.__engine.catalog()")
  const todo = catalog.filter((t) => (!only.length || only.includes(t.id)) && (force || only.length || !existsSync(join(OUT, `${t.id}.mp4`))))
  console.log(`previews: ${todo.length} of ${catalog.length} templates to render`)
  for (const t of todo) {
    const t0 = Date.now()
    try {
      await run(`window.__engine.remix(${JSON.stringify(t.id)})`)
      // the template's film settles in the Studio before it's handed over
      await sleep(1800)
      const job = await run(`window.__engine.render("video", { width: ${WIDTH} })`)
      for (;;) {
        await sleep(700)
        const s = await (await fetch(`${ENGINE}/__studio/jobs/${job}`)).json()
        if (s.state === "error") throw new Error(s.error || "the render failed")
        if (s.state === "done") break
        process.stdout.write(`\r  ${t.name}: ${s.state} ${s.frame ?? 0}/${s.total ?? "?"}      `)
      }
      const raw = join(profile, `${t.id}.mp4`)
      writeFileSync(raw, Buffer.from(await (await fetch(`${ENGINE}/__studio/jobs/${job}/file`)).arrayBuffer()))
      // light enough for a page of them playing at once: no sound, at most SECONDS long, small, starts at once
      const tmp = join(OUT, `${t.id}.tmp.mp4`)
      execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-i", raw, "-t", String(SECONDS), "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p", "-profile:v", "main", "-movflags", "+faststart", tmp])
      renameSync(tmp, join(OUT, `${t.id}.mp4`))
      // its still: the moment the film says what it is (a third of the way in), for before the video plays
      execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-ss", "1.6", "-i", join(OUT, `${t.id}.mp4`), "-frames:v", "1", "-q:v", "4", join(OUT, `${t.id}.jpg`)])
      made.push(t.id)
      process.stdout.write(`\r  ✓ ${t.name} (${t.id}) in ${((Date.now() - t0) / 1000).toFixed(0)} s                    \n`)
    } catch (e) {
      failed.push(`${t.id}: ${e.message}`)
      process.stdout.write(`\r  ✗ ${t.name} (${t.id}): ${e.message}\n`)
    }
  }
} finally {
  ws.close()
  proc.kill()
  await sleep(300)
  rmSync(profile, { recursive: true, force: true })
}
console.log(`previews: ${made.length} made in public/previews${failed.length ? `, ${failed.length} failed` : ""}`)
if (failed.length) process.exit(1)
