// The AI the app's chat talks to: the one picked (one of Claude's models, or another provider by its model), whether
// each is connected, and connecting one. Claude goes through the Anthropic SDK (server/claude.ts: /__claude); the
// others through their own OpenAI-compatible APIs (keys and models: the Work API, server/work.ts; a chat turn:
// server/assist.ts). Keys never reach the page: it only learns whether one is set, and its last four characters.
import { useSyncExternalStore } from "react"

export type ProviderId = "claude" | "openai" | "gemini" | "groq" | "openrouter" | "ollama"
export type AiPick = { provider: ProviderId; model: string }
/** a provider as the page knows it: connected or not, its key's last four, the model picked for it */
export type Conn = { id: ProviderId; name: string; ready: boolean; key: boolean; keyHint: string; model: string; needsKey: boolean; keys?: { url: string; where: string }; via?: string; refused?: string }

export const CLAUDE_MODELS = [
  { id: "claude-opus-5-5", name: "Opus 5.5" },
  { id: "claude-sonnet-5-5", name: "Sonnet 5.5" },
  { id: "claude-haiku-5-5", name: "Haiku 5.5" },
  { id: "claude-fable-5-2", name: "Fable 5.2" },
]
/** the providers the app offers, in the order it shows them */
export const PROVIDERS: { id: ProviderId; name: string; keyName?: string }[] = [
  { id: "claude", name: "Claude", keyName: "Anthropic API key" },
  { id: "openai", name: "OpenAI", keyName: "OpenAI API key" },
  { id: "gemini", name: "Gemini", keyName: "Gemini API key" },
  { id: "groq", name: "Groq", keyName: "Groq API key" },
  { id: "openrouter", name: "OpenRouter", keyName: "OpenRouter API key" },
  { id: "ollama", name: "Ollama" },
]
export const providerName = (id: ProviderId) => PROVIDERS.find((p) => p.id === id)?.name ?? id
/** a model's name as the picker shows it: Claude's by name, the others' id without its maker or ":free" */
export const modelName = (pick: AiPick) => (pick.provider === "claude" ? (CLAUDE_MODELS.find((m) => m.id === pick.model)?.name ?? pick.model) : pick.model.split("/").pop()!.replace(/:free$/, ""))

const KEPT = "anim-engine:ai"
const DEFAULT: AiPick = { provider: "claude", model: "claude-opus-5-5" }
const readPick = (): AiPick => {
  try {
    const v = JSON.parse(localStorage.getItem(KEPT) ?? "null")
    return v && PROVIDERS.some((p) => p.id === v.provider) && typeof v.model === "string" ? v : DEFAULT
  } catch {
    return DEFAULT
  }
}

type State = { pick: AiPick; conns: Conn[] | null; error: string }
let state: State = { pick: typeof localStorage === "undefined" ? DEFAULT : readPick(), conns: null, error: "" }
const subs = new Set<() => void>()
const set = (s: Partial<State>) => {
  state = { ...state, ...s }
  subs.forEach((f) => f())
}

async function call<T>(path: string, body?: object): Promise<T> {
  const r = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error ?? `The engine's server said ${r.status}`)
  return j as T
}

type WorkProvider = { id: string; name: string; keys?: { url: string; where: string }; needsKey: boolean; key: boolean; keyHint: string; model: string; ready: boolean; refused?: string }
let loading: Promise<void> | null = null
/** what's connected, asked of the server (once at a time) */
export function refreshAi() {
  loading ??= (async () => {
    try {
      const [c, w] = await Promise.all([call<{ ready: boolean; via?: string; keyHint?: string }>("/__claude/status"), call<{ providers: WorkProvider[] }>("/__work/state").catch(() => ({ providers: [] as WorkProvider[] }))])
      const conns: Conn[] = [{ id: "claude", name: "Claude", ready: c.ready, key: c.via === "key", keyHint: c.keyHint ?? "", model: "", needsKey: true, via: c.via, keys: { url: "https://platform.claude.com/settings/keys", where: "the Claude Console" } }]
      for (const p of PROVIDERS.slice(1)) {
        const x = w.providers.find((y) => y.id === p.id)
        if (x) conns.push({ id: p.id, name: p.name, ready: x.ready, key: x.key, keyHint: x.keyHint, model: x.model, needsKey: x.needsKey, keys: x.keys, refused: x.refused })
      }
      set({ conns, error: "" })
    } catch (e) {
      set({ conns: [], error: (e as Error).message })
    } finally {
      loading = null
    }
  })()
  return loading
}

export function pickAi(pick: AiPick) {
  try {
    localStorage.setItem(KEPT, JSON.stringify(pick))
  } catch {
    // a private window: the pick lasts this visit
  }
  set({ pick })
}
/** the pick as it is now (outside React: the chat reads it as it sends) */
export const aiNow = () => state

/** The models a provider's key can use, for writing. */
export const modelsOf = (id: ProviderId) => (id === "claude" ? Promise.resolve(CLAUDE_MODELS.map((m) => m.id)) : call<string[]>(`/__work/models?p=${id}`))

/** a model to start a provider on when none is picked: the newest of the usual ones */
const PREFER: Partial<Record<ProviderId, RegExp[]>> = {
  openai: [/^gpt-5(\.\d+)?$/, /^gpt-5(\.\d+)?-mini$/, /^gpt-5/, /^gpt-4\.1$/, /^gpt-4o$/, /^gpt/],
  groq: [/llama-3\.3-70b/, /llama-4/, /llama/, /qwen/],
  openrouter: [/deepseek/, /llama-3\.3-70b/, /qwen/, /gemma/],
  ollama: [/llama3|qwen|mistral|gemma/],
  gemini: [/flash/],
}
export async function setModel(id: ProviderId, model: string) {
  await call("/__work/settings", { provider: id, model })
  await refreshAi()
}

/** Connect a provider: its key kept on this machine (Ollama needs none: it's asked for its models), then a model
    picked for it when it has none. */
export async function connectAi(id: ProviderId, key: string) {
  if (id === "claude") await call("/__claude/key", { key })
  else if (id !== "ollama") await call("/__work/settings", { provider: id, key })
  if (id !== "claude") {
    const cur = state.conns?.find((c) => c.id === id)?.model
    const list = (await modelsOf(id).catch(() => [] as string[])).sort().reverse()
    if (id === "ollama" && !list.length) throw new Error("Ollama isn't answering on this Mac: start it, then try again.")
    if (!cur || !list.includes(cur)) {
      const best = (PREFER[id] ?? []).map((re) => list.find((m) => re.test(m))).find(Boolean) ?? list[0]
      if (best) await call("/__work/settings", { provider: id, model: best })
    }
  }
  await refreshAi()
}
export async function disconnectAi(id: ProviderId) {
  if (id === "claude") await call("/__claude/key", { key: "" })
  else if (id === "ollama") await call("/__work/settings", { provider: id, model: "" })
  else await call("/__work/settings", { provider: id, key: "" })
  await refreshAi()
}

/** Settings' AI connections, from anywhere in the app (App listens: Home, its Settings page, there) */
export const openAiSettings = () => window.dispatchEvent(new CustomEvent("engine:settings", { detail: "ai" }))

/** The AI, live: the pick, and each provider's connection (null until the server has said). */
export function useAi() {
  const s = useSyncExternalStore(
    (f) => {
      subs.add(f)
      if (!state.conns && !loading) void refreshAi()
      return () => subs.delete(f)
    },
    () => state,
    () => state,
  )
  const conn = s.conns?.find((c) => c.id === s.pick.provider)
  return { ...s, conn, ready: !!conn?.ready, name: providerName(s.pick.provider) }
}
