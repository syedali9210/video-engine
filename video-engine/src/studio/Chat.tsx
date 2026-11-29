// A small chat with the AI under the inspector, to change the film by asking ("calmer cut into this one", "make the
// end say Start free", "another take of scene 3"). Folded, it's one line to type into. Each message goes with the film
// as it is now; the AI answers with tool calls, which run here on the film (chatRun.ts: through the engine and its
// gates for a generated film), then their results go back until it says what it did. The conversation is kept as
// Claude's API returns it (thinking and all), so every turn carries on from the last; another AI picked in the app
// (src/ai.ts) gets the same conversation through server/assist.ts. Kept for the session. A prompt sent from Home
// waits here (queuePrompt) until the canvas's chat opens on the video it made, then goes as its first message.
import { useEffect, useRef, useState, type FormEvent } from "react"
import type Anthropic from "@anthropic-ai/sdk"
import { ArrowUp, Check, Sparkle, AiChat, WarningCircle, X } from "../icons"
import type { Comp } from "./comp"
import { describeFilm, runTool } from "./chatRun"
import type { Sel } from "./Stage"
import { aiNow, connectAi, openAiSettings, providerName, useAi } from "../ai"

type Line = { who: "you" | "claude" | "did" | "error"; text: string }
type Status = { ready: boolean; model?: string }
// the conversation outlives the panel (it's drawn again when the Studio opens again)
const kept: { messages: Anthropic.Beta.BetaMessageParam[]; lines: Line[]; open: boolean } = { messages: [], lines: [], open: false }
const MOST_ROUNDS = 10

export type ChatLine = Line

/** A prompt from Home, waiting for the chat on the video it made: `context` goes before the film in the first message
    (a codebase), `lead` before the words (what to do with them); only the words are shown. */
type Queued = { frame: string; text: string; context: string[]; lead?: string }
let queued: Queued | null = null
export const queuePrompt = (q: Queued) => void (queued = q)
export const promptWaiting = () => !!queued
/** the prompt waiting for this video, taken (once) */
export const takePrompt = (frame: string) => {
  if (queued?.frame !== frame) return null
  const q = queued
  queued = null
  return q
}

/** Claude on a film: the conversation (kept for the session), sending a message with the film as it is now and the
    part of it that's picked (`sel`), running Claude's tool calls on it, connecting a key. Used by the editor's chat
    and the canvas's. */
export function useClaude({ comp, setComp, sel, setSel }: { comp: Comp; setComp: (fn: (c: Comp) => Comp) => void; sel: Sel; setSel: (s: Sel) => void }) {
  const [lines, setLinesState] = useState<Line[]>(kept.lines)
  const [open, setOpenState] = useState(kept.open)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState("")
  const ai = useAi()
  // whether the AI picked is connected (null until the server has said)
  const status: Status | null = ai.conns ? { ready: ai.ready, model: ai.name } : null
  const [key, setKey] = useState("")
  const [keyError, setKeyError] = useState("")
  const live = useRef({ comp, sel })
  live.current = { comp, sel }
  const list = useRef<HTMLOListElement>(null)
  const setLines = (fn: (l: Line[]) => Line[]) => setLinesState((l) => (kept.lines = fn(l)))
  const setOpen = (o: boolean) => setOpenState((kept.open = o))
  const say = (line: Line) => setLines((l) => [...l, line])
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [lines, open])

  const send = async (words: string, o: { context?: string[]; lead?: string } = {}) => {
    const film = describeFilm(live.current.comp, live.current.sel)
    kept.messages.push({ role: "user", content: [...(o.context ?? []).map((text) => ({ type: "text" as const, text })), { type: "text", text: `<film>\n${film}\n</film>` }, { type: "text", text: o.lead ? `${o.lead}\n\n${words}` : words }] })
    say({ who: "you", text: words })
    setOpen(true)
    setBusy(true)
    try {
      for (let round = 0; round < MOST_ROUNDS; round++) {
        // the AI picked as it is now: Claude by its model, another through its own API
        const { pick } = aiNow()
        const r = await fetch(pick.provider === "claude" ? "/__claude/turn" : "/__assist/turn", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pick.provider === "claude" ? { messages: kept.messages, model: pick.model } : { messages: kept.messages, provider: pick.provider }) })
        const j = (await r.json().catch(() => ({ error: "The engine's server didn't answer." }))) as { content?: Anthropic.Beta.BetaContentBlock[]; stop_reason?: string; error?: string; setup?: boolean }
        if (!r.ok || !j.content) throw new Error(j.error ?? `${providerName(pick.provider)} didn't answer.`)
        // the turn exactly as it came back: its thinking goes back with it next time
        kept.messages.push({ role: "assistant", content: j.content as Anthropic.Beta.BetaContentBlockParam[] })
        const text = j.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim()
        if (j.stop_reason === "pause_turn") continue
        if (j.stop_reason === "tool_use") {
          let { comp: c, sel: s } = live.current
          const results: Anthropic.Beta.BetaToolResultBlockParam[] = []
          for (const b of j.content.filter((x): x is Anthropic.Beta.BetaToolUseBlock => x.type === "tool_use")) {
            let done
            try {
              done = runTool(b.name, (b.input ?? {}) as Record<string, unknown>, { comp: c, sel: s })
            } catch (e) {
              done = { comp: c, sel: s, result: `That didn't work: ${(e as Error).message}`, note: "Something went wrong", error: true }
            }
            c = done.comp
            s = done.sel
            results.push({ type: "tool_result", tool_use_id: b.id, content: done.result, ...(done.error ? { is_error: true } : {}) })
            say({ who: done.error ? "error" : "did", text: done.note })
          }
          // every result of the turn in one message, then the film shows what changed
          kept.messages.push({ role: "user", content: results })
          live.current = { comp: c, sel: s }
          setComp(() => c)
          setSel(s)
          if (text) say({ who: "claude", text })
          continue
        }
        if (text) say({ who: "claude", text })
        if (j.stop_reason === "refusal") say({ who: "error", text: `${providerName(pick.provider)} didn't take that one on. Try asking another way.` })
        else if (j.stop_reason === "max_tokens") say({ who: "error", text: `${providerName(pick.provider)} ran out of room mid-answer.` })
        break
      }
    } catch (e) {
      say({ who: "error", text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const words = draft.trim()
    if (!words || busy) return
    setDraft("")
    void send(words)
  }
  const connect = async (e: FormEvent) => {
    e.preventDefault()
    setKeyError("")
    try {
      await connectAi("claude", key)
      setKey("")
    } catch (e) {
      setKeyError((e as Error).message || "The engine's server didn't keep it.")
    }
  }
  const restart = () => {
    kept.messages = []
    setLines(() => [])
  }
  return { lines, open, busy, status, ai, draft, setDraft, key, setKey, keyError, list, send, submit, connect, restart }
}

export function ChatPanel({ comp, setComp, sel, setSel, onClose }: { comp: Comp; setComp: (fn: (c: Comp) => Comp) => void; sel: Sel; setSel: (s: Sel) => void; /** back to the inspector */ onClose?: () => void }) {
  const { lines, open, busy, status, ai, draft, setDraft, key, setKey, keyError, list, submit, connect, restart } = useClaude({ comp, setComp, sel, setSel })
  return (
    <section aria-label={ai.name} className="ed-panel min-h-0 flex-1">
      <div className="flex h-12 shrink-0 items-center gap-2 pl-4 pr-2">
        <AiChat size={15} aria-hidden className="text-fg-2" />
        <h2 className="mr-auto text-body font-semibold">{ai.name}</h2>
        {lines.length > 0 && open && (
          <button type="button" onClick={restart} disabled={busy} className="rounded-md px-2 py-1 text-caption text-fg-3 transition-colors duration-100 hover:bg-hover hover:text-fg disabled:opacity-40">
            New chat
          </button>
        )}
        {onClose && (
          <button type="button" aria-label={`Close ${ai.name}`} onClick={onClose} className="grid h-7 w-7 place-items-center rounded-md text-fg-3 transition-colors duration-100 hover:bg-hover hover:text-fg">
            <X size={14} aria-hidden />
          </button>
        )}
      </div>
      {lines.length === 0 && <p className="px-4 text-caption leading-[1.5] text-fg-3">Ask for a change in plain words: “make the title bigger”, “add a scene after this one”.</p>}
      {open && lines.length > 0 && (
        <ol ref={list} aria-live="polite" className="scroll-thin min-h-0 flex-1 space-y-2 overflow-y-auto px-3.5 pb-2.5">
          {lines.map((l, k) =>
            l.who === "you" ? (
              <li key={k} className="ml-6 rounded-lg bg-subtle px-2.5 py-1.5 text-body">
                {l.text}
              </li>
            ) : l.who === "did" ? (
              <li key={k} className="flex items-center gap-1.5 text-caption text-fg-3">
                <Check size={12} weight="bold" aria-hidden className="shrink-0 text-good" />
                {l.text}
              </li>
            ) : l.who === "error" ? (
              <li key={k} className="flex items-start gap-1.5 text-caption text-warn-ink">
                <WarningCircle size={13} aria-hidden className="mt-px shrink-0" />
                {l.text}
              </li>
            ) : (
              <li key={k} className="text-body text-fg-2">
                {l.text}
              </li>
            ),
          )}
          {busy && <li className="shimmer text-caption">{ai.name} is on it…</li>}
        </ol>
      )}
      {!(open && lines.length > 0) && <span aria-hidden className="min-h-0 flex-1" />}
      {status && !status.ready && ai.pick.provider !== "claude" ? (
        <div className="px-3.5 pb-3.5">
          <button type="button" onClick={openAiSettings} className="btn btn-2 h-8 w-full justify-center rounded-md px-3 text-body font-medium">
            Connect {ai.name}
          </button>
        </div>
      ) : status && !status.ready ? (
        <form onSubmit={(e) => void connect(e)} className="px-3.5 pb-3.5">
          <p className="text-caption text-fg-3">Connect Claude to change the film by asking. The key stays on this machine.</p>
          <div className="mt-2 flex gap-1.5">
            <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Anthropic API key" aria-label="Anthropic API key" autoComplete="off" className="h-8 min-w-0 flex-1 rounded-md bg-subtle px-2.5 text-body outline-none focus:shadow-[0_0_0_2px_var(--focus)]" />
            <button type="submit" disabled={!key.trim()} className="btn btn-2 h-8 rounded-md px-3 text-body font-medium disabled:opacity-40">
              Connect
            </button>
          </div>
          {keyError && <p className="mt-1.5 text-caption text-warn-ink">{keyError}</p>}
        </form>
      ) : (
        <form onSubmit={submit} className="px-2 pb-2">
          <div className="flex items-end gap-1 rounded-lg bg-subtle p-1 focus-within:shadow-[0_0_0_2px_var(--focus)]">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  ;(e.currentTarget.form as HTMLFormElement | null)?.requestSubmit()
                }
              }}
              rows={1}
              placeholder="Ask Claude to change this scene…"
              aria-label="Ask Claude to change the film"
              className="max-h-28 min-h-8 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-body leading-5 outline-none [field-sizing:content] placeholder:text-fg-3"
            />
            <button type="submit" aria-label="Send" disabled={!draft.trim() || busy || !status} className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-inverse text-[var(--text-inverse)] transition-opacity duration-100 disabled:opacity-30">
              <ArrowUp size={14} weight="bold" aria-hidden />
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
