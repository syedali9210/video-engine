// The AI, on the canvas's right (Claude, or the one picked in the app: src/ai.ts): a chat about the video that's
// picked, aimed at what's picked in it. Picking a scene, a title, a part or an effect on the board (or in the
// timeline) puts it at the top of the chat as what it's working on, and every message goes with it; while the chat is
// empty, a few things to ask sit over the box. A prompt sent from Home is its first message, on the video it made.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { AiChat, ArrowUp, Check, WarningCircle } from "../icons"
import { takePrompt, useClaude } from "../studio/Chat"
import { openAiSettings, useAi } from "../ai"
import type { Comp } from "../studio/comp"
import type { Sel } from "../studio/Stage"

/** what's picked, from the video down: each a chip (the last is what Claude works on) */
export type Crumb = { id: string; kind: "video" | "scene" | "title" | "part" | "effect"; name: string; icon: ReactNode }

const ASK: Record<Crumb["kind"], string[]> = {
  video: ["Make it calmer and slower", "Make the colours warmer", "Make it 15 seconds"],
  scene: ["Make this scene longer", "Use a softer cut into it", "Change what it says"],
  title: ["Make it bigger and bolder", "Put it at the top", "Make it come in word by word"],
  part: ["Make it stand out more", "Move it to the left", "Change its colour to the brand's"],
  effect: ["Make it stronger", "Make it subtler", "Use it on every title"],
}

export function CanvasChat({ comp, frame, setComp, sel, setSel, crumbs, onCrumb, onClose }: { comp: Comp | null; /** the video's id on the board */ frame?: string; setComp: (fn: (c: Comp) => Comp) => void; sel: Sel; setSel: (s: Sel) => void; crumbs: Crumb[]; onCrumb: (c: Crumb) => void; onClose: () => void }) {
  const { name } = useAi()
  return (
    <section aria-label={name} className="cc">
      <header className="cc-head">
        <span className="cc-mark" aria-hidden>
          <AiChat size={15} />
        </span>
        <h2>{name}</h2>
        <span className="cc-gap" />
        <button type="button" className="cc-icon" aria-label="Hide the chat" title="Hide the chat" onClick={onClose}>
          <ArrowUp size={14} aria-hidden style={{ transform: "rotate(90deg)" }} />
        </button>
      </header>
      {crumbs.length > 0 && <Context crumbs={crumbs} onCrumb={onCrumb} />}
      {comp ? <Talk comp={comp} frame={frame} setComp={setComp} sel={sel} setSel={setSel} crumbs={crumbs} /> : <span className="flex-1" />}
    </section>
  )
}

/** what Claude is working on: the picked thing and what it's in, each chip coming in as it changes */
function Context({ crumbs, onCrumb }: { crumbs: Crumb[]; onCrumb: (c: Crumb) => void }) {
  const key = crumbs.map((c) => c.id).join("/")
  const [flash, setFlash] = useState(0)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) return void (first.current = false)
    setFlash((n) => n + 1)
  }, [key])
  return (
    <div className="cc-ctx" aria-live="polite">
      <span className="cc-ctx-l">Working on</span>
      <div className="cc-crumbs" key={flash}>
        {crumbs.map((c, i) => (
          <span key={c.id} className="cc-crumb-wrap" style={{ "--i": i } as CSSProperties}>
            {i > 0 && <span className="cc-sep">›</span>}
            <button type="button" className="cc-crumb" data-last={i === crumbs.length - 1 || undefined} onClick={() => onCrumb(c)} title={c.name}>
              {c.icon}
              <span className="truncate">{c.name}</span>
            </button>
          </span>
        ))}
      </div>
    </div>
  )
}

function Talk({ comp, frame, setComp, sel, setSel, crumbs }: { comp: Comp; frame?: string; setComp: (fn: (c: Comp) => Comp) => void; sel: Sel; setSel: (s: Sel) => void; crumbs: Crumb[] }) {
  const c = useClaude({ comp, setComp, sel, setSel })
  const last = crumbs[crumbs.length - 1]
  // Home's prompt, on the video it made: a new conversation, its first message
  useEffect(() => {
    const q = frame && takePrompt(frame)
    if (!q) return
    c.restart()
    void c.send(q.text, { context: q.context, lead: q.lead })
  }, [frame]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {c.lines.length ? (
        <ol ref={c.list} aria-live="polite" className="cc-lines bd-scroll scroll-thin">
          {c.lines.map((l, k) =>
            l.who === "you" ? (
              <li key={k} className="cc-you">
                {l.text}
              </li>
            ) : l.who === "did" ? (
              <li key={k} className="cc-did">
                <Check size={12} weight="bold" aria-hidden />
                {l.text}
              </li>
            ) : l.who === "error" ? (
              <li key={k} className="cc-err">
                <WarningCircle size={13} aria-hidden />
                {l.text}
              </li>
            ) : (
              <li key={k} className="cc-claude">
                {l.text}
              </li>
            ),
          )}
          {c.busy && <li className="cc-busy shimmer">{c.ai.name} is on it…</li>}
        </ol>
      ) : (
        <div className="cc-start">
          {last && c.status?.ready !== false && (
            <div className="cc-asks" key={last.kind}>
              {ASK[last.kind].map((q, i) => (
                <button key={q} type="button" className="cc-ask" style={{ "--i": i } as CSSProperties} disabled={c.busy} onClick={() => void c.send(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {c.lines.length > 0 && (
        <button type="button" className="cc-new" onClick={c.restart} disabled={c.busy}>
          New chat
        </button>
      )}
      {c.status && !c.status.ready && c.ai.pick.provider !== "claude" ? (
        <div className="cc-key">
          <button type="button" className="cc-connect" onClick={openAiSettings}>
            Connect {c.ai.name}
          </button>
        </div>
      ) : c.status && !c.status.ready ? (
        <form onSubmit={(e) => void c.connect(e)} className="cc-key">
          <div>
            <input type="password" value={c.key} onChange={(e) => c.setKey(e.target.value)} placeholder="Anthropic API key" title="Kept on this Mac" aria-label="Anthropic API key, kept on this Mac" autoComplete="off" />
            <button type="submit" disabled={!c.key.trim()}>
              Connect
            </button>
          </div>
          {c.keyError && <p className="cc-err">{c.keyError}</p>}
        </form>
      ) : (
        <form onSubmit={c.submit} className="cc-form">
          <textarea
            value={c.draft}
            onChange={(e) => c.setDraft(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                ;(e.currentTarget.form as HTMLFormElement | null)?.requestSubmit()
              }
            }}
            rows={1}
            placeholder={last ? (last.kind === "video" ? "Change this video…" : `Change “${last.name.length > 28 ? `${last.name.slice(0, 26)}…` : last.name}”…`) : `Ask ${c.ai.name}…`}
            aria-label={`Ask ${c.ai.name} to change what's picked`}
          />
          <button type="submit" aria-label="Send" disabled={!c.draft.trim() || c.busy || !c.status}>
            <ArrowUp size={14} weight="bold" aria-hidden />
          </button>
        </form>
      )}
    </>
  )
}
