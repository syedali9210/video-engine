// Search (Ctrl K, the sidebar's glass): one field that finds what you'd do next and does it. Empty, it offers the
// ways to start a video, where to go, a few templates and the preferences; typed into, it finds templates by name and
// kind, actions, places and your own work (in plain words, from the server). Arrows move, Enter runs one, Escape
// closes; the pointer works the same. One quiet list: a glyph or the template's own picture, its name, a word on what
// it is, nothing else.
import { useEffect, useMemo, useRef, useState } from "react"
import { CornerDownLeft, MagnifyingGlass } from "./icons"
import { Dialog, type Icon } from "./ui"

export type PaletteGroup = "actions" | "places" | "films" | "work" | "prefs"
export type PaletteItem = { id: string; group: PaletteGroup; title: string; sub?: string; icon?: Icon; /** a picture instead of a glyph (a template's still) */ picture?: string; kbd?: string; words?: string; /** shown only when what's typed finds it */ secret?: boolean; /** found by the server's search, in plain words: shown as it is */ found?: boolean; run: () => void }

const GROUPS: { id: PaletteGroup; name: string; /** how many show before anything's typed */ idle: number }[] = [
  { id: "actions", name: "Start", idle: 3 },
  { id: "places", name: "Go to", idle: 4 },
  { id: "films", name: "Templates", idle: 4 },
  // the server's word-by-word search: a name typed exactly finds its template first
  { id: "work", name: "Your work", idle: 0 },
  { id: "prefs", name: "Preferences", idle: 3 },
]

export function Palette({ open, onClose, items: own, query: start = "", search }: { open: boolean; onClose: () => void; items: PaletteItem[]; query?: string; /** your own work, found in plain words as you type */ search?: (q: string) => Promise<PaletteItem[]> }) {
  const [q, setQ] = useState(start)
  const [work, setWork] = useState<PaletteItem[]>([])
  // (the app hands a new function each render: what's typed is what asks again)
  const ask = useRef(search)
  ask.current = search
  useEffect(() => {
    if (!ask.current || q.trim().length < 2) return setWork([])
    let on = true
    const t = setTimeout(() => void ask.current?.(q).then((w) => on && setWork(w), () => {}), 180)
    return () => {
      on = false
      clearTimeout(t)
    }
  }, [q])
  const items = useMemo(() => [...own, ...work], [own, work])
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    setQ(start)
    setAt(0)
    requestAnimationFrame(() => input.current?.focus())
  }, [open, start])
  const found = useMemo(() => {
    const t = q.trim().toLowerCase()
    const hit = (x: PaletteItem) => !t || x.found || `${x.title} ${x.sub ?? ""} ${x.words ?? ""}`.toLowerCase().includes(t)
    const keep = (x: PaletteItem) => (x.secret ? t.length >= 4 : true)
    return GROUPS.map((g) => ({ g, rows: items.filter((x) => x.group === g.id && keep(x) && hit(x)).slice(0, t ? 8 : g.idle) })).filter((x) => x.rows.length)
  }, [items, q])
  const flat = found.flatMap((x) => x.rows)
  const run = (x?: PaletteItem) => {
    if (!x) return
    onClose()
    x.run()
  }
  useEffect(() => setAt(0), [q])
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${at}"]`)?.scrollIntoView({ block: "nearest" })
  }, [at])
  let i = -1
  return (
    <Dialog open={open} onClose={onClose} label="Search" className="modal palette">
      <div className="flex max-h-[inherit] flex-col">
        <div className="pal-field">
          <MagnifyingGlass size={19} aria-hidden className="shrink-0 text-fg-3" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault()
                setAt((a) => Math.min(flat.length - 1, a + 1))
              } else if (e.key === "ArrowUp") {
                e.preventDefault()
                setAt((a) => Math.max(0, a - 1))
              } else if (e.key === "Enter") {
                e.preventDefault()
                run(flat[at])
              }
            }}
            role="combobox"
            aria-expanded
            aria-controls="palette-list"
            aria-activedescendant={flat[at] ? `pal-${flat[at].id}` : undefined}
            placeholder="Search templates, actions and places"
          />
          <kbd className="pal-key">esc</kbd>
        </div>
        <div ref={list} id="palette-list" role="listbox" aria-label="Results" className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {found.map(({ g, rows }) => (
            <div key={g.id} role="group" aria-label={g.name} className="pal-group">
              <p className="pal-head">{g.name}</p>
              {rows.map((x) => {
                i += 1
                const me = i
                const on = me === at
                return (
                  <div key={x.id} id={`pal-${x.id}`} role="option" aria-selected={on} data-i={me} onPointerMove={() => setAt(me)} onClick={() => run(x)} className="pal-row">
                    {x.picture ? (
                      <span className="pal-pic">
                        <img src={x.picture} alt="" onError={(e) => (e.currentTarget.style.opacity = "0")} />
                      </span>
                    ) : x.icon ? (
                      <span className="pal-glyph">
                        <x.icon size={17} aria-hidden />
                      </span>
                    ) : null}
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-body font-medium text-fg">{x.title}</span>
                      {x.sub && <span className="ml-2 text-body text-fg-3">{x.sub}</span>}
                    </span>
                    {x.kbd ? <kbd className="pal-key">{x.kbd}</kbd> : on ? <CornerDownLeft size={15} aria-hidden className="shrink-0 text-fg-3" /> : null}
                  </div>
                )
              })}
            </div>
          ))}
          {!flat.length && <p className="px-3 py-12 text-center text-body text-fg-3">Nothing called “{q}”. Try a template's name or a kind of video.</p>}
        </div>
      </div>
    </Dialog>
  )
}
