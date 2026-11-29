// The Studio's chat with Claude: a small conversation beside the film that edits it. The page holds the conversation and
// the film, and runs the tools (they change the film it has open: src/studio/chatRun.ts); this route only carries each
// turn to Claude through the official SDK and brings the answer back, so the key never leaves this machine.
//   GET  /__claude/status   { ready, model, via, keyHint }   whether Claude is connected, and how (a key, a token, a
//                                                            sign-in profile from `ant auth login`)
//   POST /__claude/turn     { messages, model? } -> { content, stop_reason, model }   one turn: Claude's text and tool calls
//   POST /__claude/key      { key } -> { ready }         a key pasted in the app, kept in .env.local (git ignores it);
//                                                       an empty key takes it out again
// The model is the one picked in the app (one of MODELS), else the environment's (CLAUDE_MODEL), else Opus 5.5; the
// effort comes from CLAUDE_EFFORT: a chat that edits a scene answers best quick, so it's low unless set. A turn
// Claude's safeguards decline is carried on by the model the API picks for it (server-side fallbacks), on every model
// that has them (Haiku 5.5 has none).
import Anthropic from "@anthropic-ai/sdk"
import { existsSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { homedir } from "node:os"
import { join } from "node:path"
import type { Plugin } from "vite"
import { CHAT_SYSTEM, CHAT_TOOLS } from "../src/studio/chatTools.ts"
import { loadEnv, saveEnv } from "./ai"

type Effort = "low" | "medium" | "high" | "xhigh" | "max"
const EFFORTS: Effort[] = ["low", "medium", "high", "xhigh", "max"]
/** the models the app offers to pick from */
export const MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"]
const model = () => process.env.CLAUDE_MODEL || "claude-opus-5-5"
const effort = (): Effort => EFFORTS.find((e) => e === process.env.CLAUDE_EFFORT) ?? "low"
/** a credential the SDK will find: a key or token in the environment, or a profile from `ant auth login` */
const connected = () => !!via()
const via = () => (process.env.ANTHROPIC_API_KEY ? "key" : process.env.ANTHROPIC_AUTH_TOKEN ? "token" : process.env.ANTHROPIC_PROFILE || existsSync(join(homedir(), ".config", "anthropic")) ? "profile" : "")

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.statusCode = code
  res.setHeader("content-type", "application/json")
  res.setHeader("cache-control", "no-store")
  res.end(JSON.stringify(body))
}
const body = (req: IncomingMessage) =>
  new Promise<Record<string, unknown>>((resolve, reject) => {
    const parts: Buffer[] = []
    let size = 0
    req.on("data", (c: Buffer) => {
      size += c.length
      if (size > 8 * 1024 * 1024) req.destroy(new Error("That conversation is too long to send."))
      else parts.push(c)
    })
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(parts).toString() || "{}"))
      } catch (e) {
        reject(e)
      }
    })
    req.on("error", reject)
  })

/** what went wrong, in words the Studio can show, most specific first (the SDK's typed errors) */
function trouble(e: unknown): { code: number; error: string; setup?: boolean } {
  if (e instanceof Anthropic.AuthenticationError) return { code: 401, error: "Claude didn't accept the key. Paste a working one.", setup: true }
  if (e instanceof Anthropic.PermissionDeniedError) return { code: 403, error: "This key can't use that model. Try another key, or set CLAUDE_MODEL." }
  if (e instanceof Anthropic.RateLimitError) return { code: 429, error: "Claude is busy right now. Try again in a moment." }
  if (e instanceof Anthropic.BadRequestError) return { code: 400, error: `Claude couldn't take that turn: ${e.message}` }
  if (e instanceof Anthropic.APIConnectionError) return { code: 502, error: "Couldn't reach Claude. Is the network up?" }
  if (e instanceof Anthropic.APIError) return { code: 502, error: `Claude answered with an error (${e.status ?? "no status"}). Try again.` }
  if (!connected()) return { code: 400, error: "Claude isn't connected yet.", setup: true }
  return { code: 500, error: (e as Error).message }
}

export function claude(): Plugin {
  return {
    name: "claude-chat",
    async configureServer(s) {
      loadEnv(s.config.root)
      const { fromEngine } = await import("./studio")
      s.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://x")
        if (!url.pathname.startsWith("/__claude/")) return next()
        if (!fromEngine(req)) return json(res, 403, { error: "Not from the engine" })
        const what = url.pathname.split("/")[2]
        void (async () => {
          try {
            if (what === "status" && req.method === "GET") {
              const k = process.env.ANTHROPIC_API_KEY ?? ""
              return json(res, 200, { ready: connected(), model: model(), via: via(), keyHint: k ? `…${k.slice(-4)}` : "" })
            }
            if (req.method !== "POST") return json(res, 404, { error: "Not found" })
            const b = await body(req)
            if (what === "key") {
              const key = typeof b.key === "string" ? b.key.trim() : ""
              // an empty key disconnects (a sign-in profile, if there is one, still connects)
              if (!key) {
                saveEnv("ANTHROPIC_API_KEY", "")
                return json(res, 200, { ready: connected() })
              }
              if (key.length > 400 || /\s/.test(key)) return json(res, 400, { error: "That doesn't look like a key." })
              saveEnv("ANTHROPIC_API_KEY", key)
              return json(res, 200, { ready: true })
            }
            if (what !== "turn") return json(res, 404, { error: "Not found" })
            const messages = b.messages as Anthropic.Beta.BetaMessageParam[]
            if (!Array.isArray(messages) || !messages.length || messages[0]?.role !== "user") return json(res, 400, { error: "A conversation, starting with the person, please." })
            // a new client each turn: a key saved a moment ago is the one it uses
            const client = new Anthropic()
            const picked = typeof b.model === "string" && MODELS.includes(b.model) ? b.model : model()
            // Haiku 5.5 has no server-side fallback: a refusal there simply stops
            const fallback = picked !== "claude-haiku-5-5"
            const reply = await client.beta.messages.create({
              model: picked,
              max_tokens: 16000,
              ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
              output_config: { effort: effort() },
              // the system prompt and the tools never change between turns: cached, so each turn pays only for what's new
              cache_control: { type: "ephemeral" },
              system: CHAT_SYSTEM,
              tools: CHAT_TOOLS as Anthropic.Beta.BetaTool[],
              messages,
            })
            return json(res, 200, { content: reply.content, stop_reason: reply.stop_reason, model: reply.model })
          } catch (e) {
            const t = trouble(e)
            return json(res, t.code, { error: t.error, setup: t.setup })
          }
        })()
      })
    },
  }
}
