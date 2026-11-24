// The frame every place sits in. On a desktop a sidebar on the ground is how you move around, most important first:
// New video (the one bright button), then the places (Home, your Brand kit), and Settings at its foot; Search sits by
// the mark. Beside it, a page on one sheet. Opening something goes full-screen into its editor, whose bar starts with
// the way back.
import { createContext, startTransition, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { ArrowLeft, GearSix, House, MagnifyingGlass, Plus, SidebarSimple, Package } from "./icons"
import type { Icon } from "./ui"
import { Logo, MARK, Popover, Tip, rove } from "./ui"

/** On a desktop the island carries the places, so a left panel's own top shows only its actions (or nothing): the
    panel is the place's content, never navigation. */
export const InBar = createContext(false)

/** The top of every left panel: on a desktop just its actions; without the island (phone, tablet), the mark and the
    app's name with whatever the panel adds there. */
export function BrandRow({ children }: { children?: ReactNode }) {
  const bar = useContext(InBar)
  if (bar) return children ? <div className="flex h-11 shrink-0 items-center justify-end gap-0.5 px-2">{children}</div> : null
  return (
    <div className="flex h-12 shrink-0 items-center gap-2.5 pl-4 pr-2">
      <Logo size={20} />
      <Wordmark className="truncate" />
      {children && <span className="ml-auto flex items-center gap-0.5">{children}</span>}
    </div>
  )
}

/** Where you can be. "lab" is the engine's own workshop: on this machine only, opened with ?lab, never in the nav. */
export type Space = "home" | "product" | "lab"
/** The places in the nav, most used first, named for what's in them. */
export const SPACES: { id: Space; name: string; icon: Icon }[] = [
  { id: "home", name: "Home", icon: House },
  // your product's kit lives on the engine's server, with your files: a build for the web leaves it out
  ...(import.meta.env.DEV ? [{ id: "product" as const, name: "Brand kit", icon: Package }] : []),
]

/** The engine's mark, alive: when it dances (`dance` changes: the engine finished something) the two slits run into
    the play again, one after the other. Still under reduced motion. */
export function LiveLogo({ size = 22, dance = 0 }: { size?: number; dance?: number }) {
  const id = `ll${useId().replace(/:/g, "")}`
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={`live-logo shrink-0 text-fg ${dance ? "dancing" : ""}`} key={dance}>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <path d={MARK.play} fill="#fff" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round" />
          {MARK.slits.map((s, i) => (
            <rect key={i} className={`slit s${i}`} x="-1" y={s.y} width={s.w + 1} height={s.h} rx={s.h / 2} fill="#000" />
          ))}
        </mask>
      </defs>
      <rect width="24" height="24" fill="currentColor" mask={`url(#${id})`} />
    </svg>
  )
}

/** The wordmark beside the mark. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`text-[14.5px] font-semibold tracking-[-0.025em] ${className}`}>Video Engine</span>
}

/** One recent thing (kept for callers that still pass them; the sidebar no longer lists them: Home's Your projects does). */
export type RecentItem = { id: string; name: string; thumb?: string; onOpen: () => void }

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "

/** The sidebar: the app's navigation, on the ground beside the page. Most important first: New video (the one bright
    button: it opens the ways to start), the places (the one you're in on a soft fill), Settings at its foot. Search sits
    beside the mark (⌘K). Folded it keeps only glyphs, each naming itself on hover. */
export function Sidebar({ at, go, onSearch, newMenu, meMenu, collapsed, onCollapse, onLogo, dance }: { at: Space; go: (s: Space) => void; onSearch: () => void; /** the ways to start a video */ newMenu: ReactNode; /** the settings: the theme, tips, shortcuts */ meMenu: ReactNode; collapsed: boolean; onCollapse: (c: boolean) => void; /** five quick clicks on the mark */ onLogo?: () => void; dance?: number }) {
  // the place you pressed lights at once; the page follows (it renders after the light has moved)
  const [want, setWant] = useState<Space | null>(null)
  useEffect(() => setWant(null), [at])
  const here = want ?? at
  const goTo = (s: Space) => {
    if (s === here) return
    setWant(s)
    startTransition(() => go(s))
  }
  const clicks = useRef<number[]>([])
  // folded, each glyph names itself on hover; open, the names are there
  const tip = (label: string, node: ReactNode, kbd?: string) =>
    collapsed ? (
      <Tip label={label} kbd={kbd} side="right">
        {node}
      </Tip>
    ) : (
      node
    )
  const search = (
    <Tip label="Search" kbd={`${MOD}K`} side={collapsed ? "right" : "bottom"}>
      <button type="button" aria-label="Search" onClick={onSearch} className={collapsed ? "nav-item" : "side-icon"}>
        <MagnifyingGlass aria-hidden />
      </button>
    </Tip>
  )
  return (
    <aside className="sidebar" data-collapsed={collapsed} aria-label="Video Engine">
      <div className="side-top">
        {tip(
          collapsed ? "Open the sidebar" : "Home",
          <button
            type="button"
            aria-label={collapsed ? "Open the sidebar" : "Video Engine, home"}
            onClick={() => {
              if (collapsed) return onCollapse(false)
              const now = performance.now()
              clicks.current = [...clicks.current.filter((t) => now - t < 1600), now]
              if (clicks.current.length >= 5) {
                clicks.current = []
                onLogo?.()
              } else goTo("home")
            }}
            className="side-mark"
          >
            <LiveLogo size={20} dance={dance} />
            <Wordmark className="side-label" />
          </button>,
        )}
        <span className="side-hide ml-auto flex items-center gap-0.5">
          {search}
          <Tip label="Close the sidebar" kbd={"Ctrl \\"} side="bottom">
            <button type="button" aria-label="Close the sidebar" onClick={() => onCollapse(true)} className="side-icon">
              <SidebarSimple aria-hidden />
            </button>
          </Tip>
        </span>
      </div>

      {tip(
        "New video",
        <button type="button" popoverTarget="side-new" className="side-new">
          <Plus weight="bold" aria-hidden />
          <span className="side-label">New video</span>
        </button>,
      )}
      <Popover id="side-new" side="right" align="start" label="New video">
        {newMenu}
      </Popover>

      <nav aria-label="Places" className="nav-list mt-5">
        {SPACES.map((s) => (
          <span key={s.id} className="contents">
            {tip(
              s.name,
              <button type="button" aria-current={s.id === here ? "page" : undefined} onPointerDown={(e) => e.button === 0 && goTo(s.id)} onClick={() => goTo(s.id)} className="nav-item">
                <s.icon aria-hidden />
                <span className="side-label">{s.name}</span>
              </button>,
            )}
          </span>
        ))}
        {collapsed && search}
      </nav>

      <div className="mt-auto pt-2">
        {tip(
          "Settings",
          <button type="button" popoverTarget="side-me" className="nav-item">
            <GearSix aria-hidden />
            <span className="side-label">Settings</span>
          </button>,
        )}
        <Popover id="side-me" side="right" align="end" label="Settings">
          {meMenu}
        </Popover>
      </div>
    </aside>
  )
}

/** The way back out of an editor: the place it opened from. Empty (no button) off a desktop. */
export const Back = createContext<{ label: string; go: () => void } | null>(null)
/** The way back out of an editor, first in its toolbar: the place it opened from. */
export function BarBack() {
  const b = useContext(Back)
  if (!b) return null
  return (
    <>
      <Tip label={`Back to ${b.label}`}>
        <button type="button" onClick={b.go} className="bar-back">
          <ArrowLeft aria-hidden />
          {b.label}
        </button>
      </Tip>
      <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-line-strong" />
    </>
  )
}

/** A page beside the sidebar: one column with room to breathe. */
export function Page({ children, label }: { children: ReactNode; label: string }) {
  return (
    <main aria-label={label} className="page-ground scroll-thin min-w-0 flex-1 overflow-y-auto">
      <div className="dash">{children}</div>
    </main>
  )
}

/** A page's head: a small line over it (whose it is), the title, one line, and its actions. */
export function PageTitle({ eyebrow, title, sub, actions }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 max-w-[720px]">
        {eyebrow && <div className="mb-3 text-body text-fg-3">{eyebrow}</div>}
        <h1 className="dash-title text-balance">{title}</h1>
        {sub && <p className="dash-sub text-pretty">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

/** A section of a page: its title (and how many), what's at its right, then its content. */
export function PageSection({ title, count, aside, icon: I, children, className = "" }: { title: string; count?: number; aside?: ReactNode; icon?: Icon; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`below-fold ${className}`}>
      <div className="dash-head flex-wrap">
        <h2 className="flex items-center gap-2">
          {I && <I size={16} aria-hidden className="text-fg-3" />}
          {title}
          {count != null && <span className="n">{count}</span>}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** The one category control: words in a row, the picked one in ink with a short line under it. Arrow keys move. */
export function Pills<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number; icon?: Icon }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} onKeyDown={(e: KeyboardEvent<HTMLElement>) => rove(e, options.map((o) => o.value), value, onChange, "tab")} className="pills">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)} className="pill-item">
          {o.icon && <o.icon aria-hidden />}
          {o.label}
          {o.count != null && <span className="n">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** The same choice for a long list of categories, down the side: a glyph, the name and how many, the picked row on a
    soft fill. Arrow keys move. */
export function SideList<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number; icon?: Icon }[]; label: string }) {
  return (
    <div role="tablist" aria-orientation="vertical" aria-label={label} onKeyDown={(e: KeyboardEvent<HTMLElement>) => rove(e, options.map((o) => o.value), value, onChange, "tab")} className="flex flex-col gap-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)} className="side-item">
          {o.icon && <o.icon aria-hidden />}
          <span className="mr-auto truncate">{o.label}</span>
          {o.count != null && <span className="n">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** A panel's own head under the brand: its title (or its tabs) and its actions. */
export function PanelHead({ children }: { children: ReactNode }) {
  return <div className="flex h-11 shrink-0 items-center gap-2 border-y pl-4 pr-2">{children}</div>
}

/** The foot of every left panel: the app's buttons (theme, shortcuts, the lab) and what the panel holds. */
export function PanelFoot({ children, info }: { children?: ReactNode; info?: ReactNode }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-0.5 border-t px-2">
      {children}
      {info && <span className="ml-auto min-w-0 truncate pr-2 text-caption tabular-nums text-fg-3">{info}</span>}
    </div>
  )
}

/** The picked thing's kind, as the inspector's header shows it: its icon on a tint of its colour. */
export function KindTile({ icon: I, tone }: { icon: Icon; tone?: string }) {
  return (
    <span aria-hidden className="k-tint k-ink grid h-6 w-6 shrink-0 place-items-center rounded-md" style={tone ? ({ "--k": tone } as React.CSSProperties) : undefined}>
      <I size={14} />
    </span>
  )
}

/** A row of categories that narrows a list to one: "All" first, each with how many it holds. The same pills as the
    galleries, so every category choice in the app looks and moves the same. */
export function CategoryChips({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { id: string; name: string; count?: number }[]; label: string }) {
  return <Pills value={value} onChange={onChange} label={label} options={options.map((o) => ({ value: o.id, label: o.name, count: o.count }))} />
}
