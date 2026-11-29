// Paints Home's backdrop once (scripts/backdrop.html, a shader) in headless Chrome and saves it:
// public/home/stage.webp (the picture) and public/home/stage-soft.webp (small, blurred: under the templates).
// Run: npm run backdrop [seed]
import { spawn } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, "..", "public", "home")
const seed = Number(process.argv[2] ?? 0.37)
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const profile = mkdtempSync(join(tmpdir(), "backdrop-"))
const proc = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--enable-unsafe-swiftshader", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
try {
  const ws = await new Promise((ok, no) => {
    let e = ""
    const t = setTimeout(() => no(new Error("Chrome didn't start")), 20000)
    proc.stderr.on("data", (b) => {
      e += b
      const m = e.match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) (clearTimeout(t), ok(m[1]))
    })
  })
  const port = new URL(ws).port
  let page
  for (let i = 0; i < 50 && !page; i++) {
    page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page")
    if (!page) await sleep(100)
  }
  const sock = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => (sock.onopen = r))
  let seq = 0
  const waiting = new Map()
  sock.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id && waiting.has(d.id)) (waiting.get(d.id)(d), waiting.delete(d.id))
  }
  const send = (method, params = {}) =>
    new Promise((ok, no) => {
      const id = ++seq
      waiting.set(id, (d) => (d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result)))
      sock.send(JSON.stringify({ id, method, params }))
    })
  await send("Page.enable")
  await send("Page.navigate", { url: pathToFileURL(join(here, "backdrop.html")).href })
  await sleep(800)
  const r = await send("Runtime.evaluate", { expression: `bake(2560, 1600, ${seed})`, awaitPromise: true, returnByValue: true, timeout: 600000 })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  const { sharp, soft, ms } = r.result.value
  const save = (name, url) => writeFileSync(join(out, name), Buffer.from(url.split(",")[1], "base64"))
  save("stage.webp", sharp)
  save("stage-soft.webp", soft)
  console.log(`backdrop: painted in ${ms} ms, saved public/home/stage.webp and stage-soft.webp`)
  sock.close()
} finally {
  proc.kill()
  await sleep(200)
  try {
    rmSync(profile, { recursive: true, force: true })
  } catch {}
}
