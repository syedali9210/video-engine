// The app's one bar, across the top of the window (in the desktop app, its title bar: the window drags from it, and on
// a Mac it starts after the window's three buttons). On its left, the sidebar's toggle, always in the same place
// whether the sidebar is open or not; then the tabs, the way a browser keeps what's open: Home, then each project's
// canvas you've opened (and Drafts'), each with its ✕; the one in front is a tab shaped into the page under it, and
// that shape glides to whichever you pick. Tabs share the room they have, and scroll when there are more than fit (an
// arrow at the end says so). + starts a new project. In the middle, the open place's own tools (the canvas's); on the
// right, what you do with what's open. (Settings is a page of Home, from you at the foot of its sidebar, or ⌘,.)
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react"
import { CaretRight, FileDraft, Folder, House, Package, Plus, SidebarSimple, X } from "./icons"
import { Tip } from "./ui"
import { isDesktop } from "./desktop"

/** a tab: an open project's canvas, Drafts' canvas, or the brand kit */
export type BarTab = { key: string; name: string; kind: "drafts" | "project" | "kit" }

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "

export function TitleBar(p: {
  /** the tab in front: "home", or a tab's key */
  current: string
  tabs: BarTab[]
  onTab: (key: string) => void
  onClose: (key: string) => void
  onNew: () => void
  onRename: (key: string, name: string) => void
  /** the sidebar (Home's, or the canvas's properties) is open */
  side: boolean
  onSide: () => void
  /** the open place's own tools, in the middle (the canvas puts its tools here) */
  midRef?: Ref<HTMLDivElement>
  right?: ReactNode
}) {
  const strip = useRef<HTMLDivElement>(null)
  const [shape, setShape] = useState<{ x: number; w: number } | null>(null)
  const [more, setMore] = useState({ left: false, right: false })
  const [naming, setNaming] = useState<string | null>(null)
  const keys = ["home", ...p.tabs.map((t) => t.key)].join("|")

  // the shape under the tab in front, measured where the tab is; tabs that moved slide from where they were
  const was = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const el = strip.current
    if (!el) return
    const tabs = [...el.querySelectorAll<HTMLElement>("[data-key]")]
    const on = tabs.find((t) => t.dataset.key === p.current)
    setShape(on ? { x: on.offsetLeft, w: on.offsetWidth } : null)
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
    for (const t of tabs) {
      const k = t.dataset.key!
      const before = was.current.get(k)
      if (before !== undefined && before !== t.offsetLeft && !reduce)
        t.animate([{ transform: `translateX(${before - t.offsetLeft}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.23, 1, 0.32, 1)" })
    }
    was.current = new Map(tabs.map((t) => [t.dataset.key!, t.offsetLeft]))
    on?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" })
  }, [p.current, keys]) // eslint-disable-line react-hooks/exhaustive-deps
  // the arrows when there are more tabs than fit
  useLayoutEffect(() => {
    const el = strip.current
    if (!el) return
    const read = () => setMore((m) => {
      const left = el.scrollLeft > 2
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
      return m.left === left && m.right === right ? m : { left, right }
    })
    read()
    el.addEventListener("scroll", read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => (el.removeEventListener("scroll", read), ro.disconnect())
  }, [keys])
  const by = (d: number) => strip.current?.scrollBy({ left: d * 220, behavior: "smooth" })

  return (
    <header className="titlebar @container">
      <div className="titlebar-left">
        <Tip label={p.side ? "Hide the sidebar" : "Show the sidebar"} kbd={`${MOD}\\`} side="bottom" align="start">
          <button type="button" className="tb-side" aria-label={p.side ? "Hide the sidebar" : "Show the sidebar"} aria-pressed={p.side} onClick={p.onSide}>
            <SidebarSimple size={17} aria-hidden />
          </button>
        </Tip>
        <div className="tb-strip" data-left={more.left || undefined} data-right={more.right || undefined}>
          <div className="tb-tabs" role="tablist" aria-label="Open" ref={strip}>
            {shape && <span className="tb-shape" aria-hidden style={{ transform: `translateX(${shape.x}px)`, width: shape.w }} />}
            <button type="button" role="tab" data-key="home" aria-selected={p.current === "home"} aria-label="Home" title={isDesktop ? `Home  ${MOD}1` : "Home"} className="tb-tab tb-home" onClick={() => p.onTab("home")}>
              <House size={16} aria-hidden />
            </button>
            {p.tabs.map((t) => {
              const Glyph = t.kind === "drafts" ? FileDraft : t.kind === "kit" ? Package : Folder
              return (
                <div
                  key={t.key}
                  role="tab"
                  tabIndex={0}
                  data-key={t.key}
                  aria-selected={p.current === t.key}
                  className="tb-tab"
                  title={t.name}
                  onClick={() => p.onTab(t.key)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), p.onTab(t.key))}
                  onAuxClick={(e) => e.button === 1 && (e.preventDefault(), p.onClose(t.key))}
                  onDoubleClick={() => t.kind === "project" && setNaming(t.key)}
                >
                  <Glyph size={14} aria-hidden className="tb-tab-g" />
                  {naming === t.key ? (
                    <TabName name={t.name} onDone={(n) => (setNaming(null), n && n !== t.name && p.onRename(t.key, n))} />
                  ) : (
                    <span className="tb-tab-t">{t.name}</span>
                  )}
                  <button
                    type="button"
                    className="tb-x"
                    aria-label={`Close ${t.name}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      p.onClose(t.key)
                    }}
                  >
                    <X size={11} aria-hidden />
                  </button>
                </div>
              )
            })}
          </div>
          {more.left && (
            <button type="button" className="tb-more tb-more-l" aria-label="Earlier tabs" onClick={() => by(-1)}>
              <CaretRight size={13} aria-hidden style={{ transform: "scaleX(-1)" }} />
            </button>
          )}
          {more.right && (
            <button type="button" className="tb-more tb-more-r" aria-label="More tabs" onClick={() => by(1)}>
              <CaretRight size={13} aria-hidden />
            </button>
          )}
        </div>
        <Tip label="New project" kbd={isDesktop ? `${MOD}N` : undefined}>
          <button type="button" aria-label="New project" className="tb-new" onClick={p.onNew}>
            <Plus size={16} aria-hidden />
          </button>
        </Tip>
      </div>
      <div ref={p.midRef} className="titlebar-mid" />
      <div className="titlebar-right">{p.right}</div>
    </header>
  )
}

/** a project's name typed into its tab */
function TabName({ name, onDone }: { name: string; onDone: (n: string | null) => void }) {
  const [v, setV] = useState(name)
  const ref = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => ref.current?.select(), [])
  return (
    <input
      ref={ref}
      className="tb-tab-in"
      value={v}
      aria-label="The project's name"
      onChange={(e) => setV(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => onDone(v.trim() || null)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === "Enter") onDone(v.trim() || null)
        if (e.key === "Escape") onDone(null)
      }}
    />
  )
}
