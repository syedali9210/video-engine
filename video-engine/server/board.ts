// The canvas's board: every video on it, its effects and their wires, kept on this machine (.engine-data/board), so
// the browser and the desktop app open the same board. The copy before the last is kept beside it.
//   GET /__board/get -> { board, active, at } | null   POST /__board/save { board, active, at }
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { join } from "node:path"
import type { Plugin } from "vite"

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.statusCode = code
  res.setHeader("content-type", "application/json")
  res.setHeader("cache-control", "no-store")
  res.end(JSON.stringify(body))
}
const read = (req: IncomingMessage) =>
  new Promise<string>((resolve, reject) => {
    const parts: Buffer[] = []
    let size = 0
    req.on("data", (c: Buffer) => {
      size += c.length
      // a board of many generated films carries each film's plan: roomy, but not without end
      if (size > 80 * 1024 * 1024) req.destroy(new Error("That board is too big to keep."))
      else parts.push(c)
    })
    req.on("end", () => resolve(Buffer.concat(parts).toString()))
    req.on("error", reject)
  })

export function board(): Plugin {
  return {
    name: "board",
    async configureServer(s) {
      const { fromEngine } = await import("./studio")
      const dir = join(s.config.root, ".engine-data", "board")
      mkdirSync(dir, { recursive: true })
      const file = join(dir, "board.json")
      s.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://x")
        if (!url.pathname.startsWith("/__board/")) return next()
        if (!fromEngine(req)) return json(res, 403, { error: "Not from the engine" })
        const what = url.pathname.split("/")[2]
        void (async () => {
          try {
            if (req.method === "GET" && what === "get") {
              if (!existsSync(file)) return json(res, 200, null)
              res.statusCode = 200
              res.setHeader("content-type", "application/json")
              res.setHeader("cache-control", "no-store")
              return res.end(readFileSync(file))
            }
            if (req.method === "POST" && what === "save") {
              const raw = await read(req)
              const b = JSON.parse(raw) as { board?: { v?: number; frames?: unknown[] }; at?: string }
              if (!b.board || b.board.v !== 1 || !Array.isArray(b.board.frames) || typeof b.at !== "string") return json(res, 400, { error: "A board, please." })
              // written whole, then swapped in: a crash mid-write never leaves half a board
              mkdirSync(dir, { recursive: true })
              if (existsSync(file)) copyFileSync(file, join(dir, "board.prev.json"))
              writeFileSync(`${file}.tmp`, raw)
              renameSync(`${file}.tmp`, file)
              return json(res, 200, { at: b.at })
            }
            return json(res, 404, { error: "Not found" })
          } catch (e) {
            return json(res, 500, { error: (e as Error).message })
          }
        })()
      })
    },
  }
}
