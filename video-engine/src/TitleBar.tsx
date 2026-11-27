// The app's one bar, across the top of the window (in the desktop app, its title bar: the window drags from it, and on
// a Mac it starts after the window's three buttons). On its left, the places as tabs, the way a browser or an editor
// keeps what's open: Home, the Canvas with every video on it, the video open in the editor, the Brand kit; then +, the
// ways to start a video. In its middle, the open place's own tools (the canvas's). On its right, what you do with what's
// open, Search, Settings.
import type { ReactNode, Ref } from "react"
import { FilmSlate, GearSix, House, MagnifyingGlass, Package, Plus, SquaresFour } from "./icons"
import { Popover, Tip } from "./ui"
import { LiveLogo } from "./shell"
import { isDesktop } from "./desktop"

export type Place = "home" | "canvas" | "work" | "product" | "lab"

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "

export function TitleBar(p: {
  at: Place
  go: (to: Place) => void
  /** the video open in the editor: its tab's name (none: no editor tab) */
  video?: string
  /** how many videos are on the canvas */
  videos: number
  /** the Brand kit is on this machine's server only */
  kit: boolean
  newMenu: ReactNode
  meMenu: ReactNode
  onSearch: () => void
  onLogo: () => void
  dance?: number
  /** the open place's own tools, in the middle (the canvas puts its tools here) */
  midRef?: Ref<HTMLDivElement>
  right?: ReactNode
}) {
  const tab = (id: Place, icon: ReactNode, label: ReactNode, kbd?: string, title?: string) => {
    const b = (
      <button type="button" role="tab" aria-selected={p.at === id} aria-current={p.at === id ? "page" : undefined} onClick={() => p.go(id)} className="ed-tab" title={title}>
        {icon}
        <span className="t">{label}</span>
      </button>
    )
    return kbd && isDesktop ? (
      <Tip label={typeof label === "string" ? label : (title ?? "")} kbd={kbd}>
        {b}
      </Tip>
    ) : (
      b
    )
  }
  return (
    <header className="titlebar @container">
      <div className="titlebar-left">
        <Tip label="Video Engine" side="bottom" align="start">
          <button type="button" aria-label="Video Engine, home" onClick={p.onLogo} className="tb-mark">
            <LiveLogo size={19} dance={p.dance} />
          </button>
        </Tip>
        <nav aria-label="Places" role="tablist" className="ed-tabs">
          {tab("home", <House aria-hidden />, "Home", `${MOD}1`)}
          {tab(
            "canvas",
            <SquaresFour aria-hidden />,
            <>
              Canvas{p.videos > 0 && <span className="tb-n">{p.videos}</span>}
            </>,
            `${MOD}2`,
            "Canvas",
          )}
          {p.video && tab("work", <FilmSlate aria-hidden />, p.video, `${MOD}3`, `${p.video}, on the timeline`)}
          {p.kit && tab("product", <Package aria-hidden />, "Brand kit")}
        </nav>
        <Tip label="New video" kbd={isDesktop ? `${MOD}N` : undefined}>
          <button type="button" popoverTarget="side-new" aria-label="New video" className="tb-new">
            <Plus size={16} aria-hidden />
          </button>
        </Tip>
        <Popover id="side-new" align="start" label="New video">
          {p.newMenu}
        </Popover>
      </div>
      <div ref={p.midRef} className="titlebar-mid" />
      <div className="titlebar-right">
        {p.right}
        {p.right && <span aria-hidden className="tb-sep" />}
        <Tip label="Search" kbd={`${MOD}K`} align="end">
          <button type="button" aria-label="Search" onClick={p.onSearch} className="tb-new !m-0">
            <MagnifyingGlass size={16} aria-hidden />
          </button>
        </Tip>
        <Tip label="Settings" align="end">
          <button type="button" aria-label="Settings" popoverTarget="side-me" className="tb-new !m-0">
            <GearSix size={16} aria-hidden />
          </button>
        </Tip>
        <Popover id="side-me" align="end" label="Settings">
          {p.meMenu}
        </Popover>
      </div>
    </header>
  )
}
