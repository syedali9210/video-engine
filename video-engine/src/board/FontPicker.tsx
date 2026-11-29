// The font picker, the way a motion tool does it: a search at its top, the faces used last (the one in use ticked),
// then every face, each name set in its own face. Pointing at one (or moving to it with the arrow keys) shows it on
// the picked title straight away; a click (or Enter) sets it. It opens under what opened it and closes when you click
// anywhere else or press Escape.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import { Check, MagnifyingGlass } from "../icons"
import { FONTS, ensureFont, fontStack } from "../studio/fonts"

const RECENT = "anim-engine:recent-fonts"
const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) || "[]")
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []
  } catch {
    return []
  }
}
const remember = (family: string) => {
  try {
    localStorage.setItem(RECENT, JSON.stringify([family, ...readRecent().filter((x) => x !== family)].slice(0, 6)))
  } catch {
    // a private window: nothing is remembered
  }
}

type Props = {
  /** what opened it: it sits under that (or over it, near the foot of the window) */
  anchor: DOMRect
  /** the face the title is in now */
  value: string
  onPreview: (family: string | null) => void
  onPick: (family: string) => void
  onClose: () => void
}

export function FontPicker({ anchor, value, onPreview, onPick, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState("")
  // the faces used last, the one in use first: fixed while it's open, so the tick moves and the rows don't
  const recent = useMemo(() => [...new Set([value, ...readRecent()])].filter((f) => FONTS.some((x) => x.family === f)).slice(0, 4), []) // eslint-disable-line react-hooks/exhaustive-deps
  const words = q.trim().toLowerCase()
  const all = useMemo(() => [...FONTS].sort((a, b) => a.family.localeCompare(b.family)).map((f) => f.family), [])
  const groups: { name?: string; list: string[] }[] = words
    ? [{ list: all.filter((f) => f.toLowerCase().includes(words)) }]
    : [
        { name: "Recently used", list: recent },
        { list: all.filter((f) => !recent.includes(f)) },
      ].filter((g) => g.list.length)
  const flat = groups.flatMap((g) => g.list)
  const [active, setActive] = useState(() => Math.max(0, flat.indexOf(value)))
  useEffect(() => setActive(0), [words])

  // every name in its own face
  useEffect(() => {
    for (const f of FONTS) void ensureFont(f.family)
  }, [])
  // under what opened it, kept on screen
  const [at, setAt] = useState<{ x: number; y: number; up: boolean }>({ x: anchor.left, y: anchor.bottom + 8, up: false })
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 320
    const w = box.current?.offsetWidth ?? 240
    const up = anchor.bottom + 8 + h > innerHeight - 12 && anchor.top - 8 - h > 12
    setAt({ x: Math.min(innerWidth - w - 12, Math.max(12, anchor.left)), y: up ? anchor.top - 8 - h : Math.min(anchor.bottom + 8, innerHeight - h - 12), up })
  }, [anchor])
  // a click anywhere else closes it (the title goes back to its own face)
  const close = useRef(onClose)
  close.current = onClose
  const preview = useRef(onPreview)
  preview.current = onPreview
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return
      preview.current(null)
      close.current()
    }
    addEventListener("pointerdown", down, true)
    return () => {
      removeEventListener("pointerdown", down, true)
      preview.current(null)
    }
  }, [])
  // the active row kept in view as the keys move it
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  const pick = (family: string) => {
    remember(family)
    onPick(family)
    onPreview(null)
    onClose()
  }
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      const n = flat.length
      if (!n) return
      const next = (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n
      setActive(next)
      onPreview(flat[next])
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (flat[active]) pick(flat[active])
    } else if (e.key === "Escape") {
      e.preventDefault()
      onPreview(null)
      onClose()
    }
  }

  let i = -1
  return createPortal(
    <div ref={box} className="fp" data-up={at.up || undefined} style={{ left: at.x, top: at.y } as CSSProperties} role="dialog" aria-label="Fonts" onKeyDown={key}>
      <label className="fp-search">
        <MagnifyingGlass size={15} aria-hidden />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Fonts" aria-label="Search fonts" spellCheck={false} />
      </label>
      <div ref={list} className="fp-list" role="listbox" aria-label="Fonts" onPointerLeave={() => onPreview(null)}>
        {!flat.length && <p className="fp-none">No font called “{q.trim()}”</p>}
        {groups.map((g, gi) => (
          <div key={g.name ?? gi} className="fp-group" role="group" aria-label={g.name ?? "Every font"}>
            {g.name && <p className="fp-h">{g.name}</p>}
            {g.list.map((family) => {
              const n = ++i
              return (
                <button
                  key={family}
                  type="button"
                  role="option"
                  data-i={n}
                  aria-selected={family === value}
                  data-active={n === active || undefined}
                  className="fp-row"
                  style={{ fontFamily: fontStack(family) }}
                  onPointerEnter={() => {
                    setActive(n)
                    onPreview(family)
                  }}
                  onClick={() => pick(family)}
                >
                  {family === value && <Check size={13} aria-hidden className="fp-tick" />}
                  <span className="truncate">{family}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>,
    document.body,
  )
}
