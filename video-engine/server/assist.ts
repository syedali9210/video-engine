// The film chat on an AI other than Claude. The chat (src/studio/Chat.tsx) keeps its conversation the way Claude's
// route returns it: text and tool_use blocks, tool results sent back. This route carries one turn of it to a provider
// the app has a key for (the Work API's providers, server/work.ts: OpenAI, Gemini, Groq, OpenRouter, Ollama), through
// that provider's own OpenAI-compatible chat completions with the film's tools, and brings the answer back in Claude's
// shape, so the chat runs the same whichever AI is picked. Keys stay on this machine.
//   POST /__assist/turn { provider, model?, messages } -> { content, stop_reason, model }
//   GET  /__assist/me                                   -> { name }   this Mac's user's name, for the profile to start from
import { execFileSync } from "node:child_process"
import type { IncomingMessage, ServerResponse } from "node:http"
import { userInfo } from "node:os"
import type { Plugin } from "vite"
import { CHAT_SYSTEM, CHAT_TOOLS } from "../src/studio/chatTools.ts"
import { endpointOf, PROVIDERS, type ProviderId } from "./work.ts"

type Block = { type: string; text?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: unknown; is_error?: boolean }
type Turn = { role: "user" | "assistant"; content: string | Block[] }
type Call = { id: string; type: "function"; function: { name: string; arguments: string } }
type Said = { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: Call[]; tool_call_id?: string }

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

/** an id both sides accept (Claude's tool ids are letters, digits, _ and -) */
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64)
const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.map((b) => (b && typeof b === "object" && "text" in b ? String((b as Block).text ?? "") : "")).join("\n") : "")

/** The conversation, Claude's shape to OpenAI's: tool calls on the assistant's turn, each result its own tool message;
    thinking and other blocks only Claude reads are left out. */
export function toChat(turns: Turn[]): Said[] {
  const out: Said[] = [{ role: "system", content: CHAT_SYSTEM }]
  for (const t of turns) {
    if (typeof t.content === "string") {
      out.push({ role: t.role, content: t.content })
      continue
    }
    if (t.role === "assistant") {
      const text = t.content
        .filter((b) => b.type === "text")
        .map((b) => b.text ?? "")
        .join("\n")
        .trim()
      const calls: Call[] = t.content.filter((b) => b.type === "tool_use").map((b) => ({ id: safeId(b.id ?? ""), type: "function", function: { name: b.name ?? "", arguments: JSON.stringify(b.input ?? {}) } }))
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) })
      continue
    }
    for (const b of t.content) if (b.type === "tool_result") out.push({ role: "tool", tool_call_id: safeId(b.tool_use_id ?? ""), content: textOf(b.content) || (b.is_error ? "That didn't work." : "Done.") })
    const text = t.content
      .filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("\n\n")
      .trim()
    if (text) out.push({ role: "user", content: text })
  }
  return out
}

/** a schema without what only OpenAI's strict mode reads (Gemini's endpoint refuses fields it doesn't know) */
const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "additionalProperties").map(([k, x]) => [k, plain(x)])) : v)

/** The answer, OpenAI's shape to Claude's: its words, its calls, why it stopped. */
export function fromChat(j: { model?: string; choices?: { finish_reason?: string; message?: { content?: unknown; tool_calls?: { id?: string; function?: { name?: string; arguments?: string } }[] } }[] }, model: string) {
  const choice = j.choices?.[0]
  const msg = choice?.message ?? {}
  const content: Block[] = []
  const words = typeof msg.content === "string" ? msg.content : textOf(msg.content)
  if (words.trim()) content.push({ type: "text", text: words.trim() })
  const stamp = Date.now().toString(36)
  for (const [i, c] of (msg.tool_calls ?? []).entries()) {
    let input: unknown = {}
    try {
      input = JSON.parse(c.function?.arguments || "{}")
    } catch {
      // arguments that aren't JSON: the tool says what's missing, and the model tries again
    }
    content.push({ type: "tool_use", id: c.id ? safeId(c.id) : `call_${stamp}_${i}`, name: c.function?.name ?? "", input })
  }
  const stop = content.some((b) => b.type === "tool_use") ? "tool_use" : choice?.finish_reason === "length" ? "max_tokens" : choice?.finish_reason === "content_filter" ? "refusal" : "end_turn"
  return { content, stop_reason: stop, model: j.model ?? model }
}

/** this Mac's user, by name (macOS's full name, else the account's) */
function me() {
  try {
    const n = execFileSync("id", ["-F"], { encoding: "utf8", timeout: 2000 }).trim()
    if (n) return n
  } catch {
    // not a Mac: the account's name
  }
  return userInfo().username
}

export function assist(): Plugin {
  return {
    name: "assist",
    async configureServer(s) {
      const { fromEngine } = await import("./studio")
      s.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://x")
        if (!url.pathname.startsWith("/__assist/")) return next()
        if (!fromEngine(req)) return json(res, 403, { error: "Not from the engine" })
        const what = url.pathname.split("/")[2]
        void (async () => {
          try {
            if (what === "me" && req.method === "GET") return json(res, 200, { name: me() })
            if (what !== "turn" || req.method !== "POST") return json(res, 404, { error: "Not found" })
            const b = await body(req)
            const id = String(b.provider ?? "") as ProviderId
            const p = PROVIDERS.find((x) => x.id === id)
            const ep = p && endpointOf(id)
            if (!p || !ep) return json(res, 400, { error: "Which AI?" })
            if (p.env && !ep.key) return json(res, 400, { error: `${p.name} isn't connected yet.`, setup: true })
            const model = typeof b.model === "string" && /^[\w@./:-]{1,120}$/.test(b.model) ? b.model : ep.model
            if (!model) return json(res, 400, { error: `Pick a model for ${p.name} in Settings.`, setup: true })
            const turns = b.messages as Turn[]
            if (!Array.isArray(turns) || !turns.length || turns[0]?.role !== "user") return json(res, 400, { error: "A conversation, starting with the person, please." })
            const strict = id === "openai"
            const tools = CHAT_TOOLS.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: strict ? t.input_schema : plain(t.input_schema), ...(strict ? { strict: true } : {}) } }))
            const r = await fetch(`${ep.url}/chat/completions`, {
              method: "POST",
              headers: { "content-type": "application/json", ...(ep.key ? { authorization: `Bearer ${ep.key}` } : {}) },
              body: JSON.stringify({ model, messages: toChat(turns), tools, tool_choice: "auto", ...(strict ? { max_completion_tokens: 8000 } : { max_tokens: Math.min(8000, ep.out) }) }),
              signal: AbortSignal.timeout(180000),
            }).catch((e: Error) => {
              throw new Error(id === "ollama" ? "Couldn't reach Ollama: is it running on this Mac?" : `Couldn't reach ${p.name}: ${e.message}`)
            })
            const text = await r.text()
            let j: Record<string, unknown> = {}
            try {
              j = JSON.parse(text)
            } catch {
              // not JSON: the words of the failure below
            }
            if (!r.ok) {
              const said = (Array.isArray(j) ? j[0] : j) as { error?: { message?: string } }
              const why = said?.error?.message ?? text.slice(0, 200)
              const refused = r.status === 401 || r.status === 403
              return json(res, refused ? 401 : r.status === 429 ? 429 : 502, { error: refused ? `${p.name} didn't accept the key. Connect it again in Settings.` : r.status === 429 ? `${p.name} is out of requests for now: ${why}` : `${p.name} couldn't take that turn: ${why}`, setup: refused })
            }
            return json(res, 200, fromChat(j as Parameters<typeof fromChat>[0], model))
          } catch (e) {
            return json(res, 502, { error: (e as Error).message })
          }
        })()
      })
    },
  }
}
