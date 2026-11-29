// Home. A sidebar like a design tool's (Search, Home, Recents; a divider; the workspace's All projects and Drafts; you,
// at its foot) that folds away from the bar's toggle, and the page beside it.
//
// Home itself is a stage: a painted dusk (public/home/stage.webp, made by scripts/backdrop.mjs), one line in the
// display face, and a chat box in the middle: describe the film, add a codebase or pictures with +, pick the AI it goes
// to (Claude's models, or another provider connected in Settings), send. That makes a project, a film in it, and opens
// its canvas with the AI already at work on it (App: onPrompt). A row of hairline buttons under it are the other ways
// to start. Scrolled down, the painting blurs under a sheet of templates: a row per kind of film, sideways, each
// template its own video in its own shape, blurred at the edges where the row runs on; a menu on the right narrows
// them by kind and shape.
//
// Projects work the way they do in Figma: a project is a folder of videos with a canvas of its own; a video in no
// project is a draft. Pages sort by date or size, descending or ascending. Settings is a page here too: you, the
// theme, the AI connections, the shortcuts.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type ReactNode } from "react"
import { ArrowRight, ArrowUp, CaretDown, CaretLeft, CaretRight, CaretUpDown, Check, ClaudeMark, ClockCounterClockwise, CornersOut, DotsThree, FileDraft, FilmSlate, Folder, FolderCode, FolderPlus, GearSix, GeminiMark, House, ImageAdd, Keyboard, Laptop, Lightning, MagnifyingGlass, OpenAiMark, Package, Pause, Play, Plus, RouterMark, SortDown, SortUp, Sparkle, SquaresFour, Timer, UploadSimple, X, type Icon } from "./icons"
import { CATEGORIES } from "./refs"
import { TEMPLATES, total, type Comp, type Template } from "./studio/comp"
import { SIZES } from "./studio/config"
import { CompPoster, FilmPoster, madeOf } from "./FilmPoster"
import { Dialog, Popover, Switch, WordTabs, closePopover } from "./ui"
import type { BoardFrame, Project } from "./board/model"
import { CLAUDE_MODELS, PROVIDERS, connectAi, disconnectAi, modelName, modelsOf, pickAi, setModel, useAi, type Conn, type ProviderId } from "./ai"
import { pickCodebase, type Codebase } from "./codebase"
import { initials, setProfile, shrinkPhoto, useProfile, type Profile } from "./profile"
import { isDesktop } from "./desktop"
import "./home.css"

export type Theme = "light" | "dark" | "auto"
export type PromptOut = { text: string; codebase: Codebase | null; files: File[] }

type Props = {
  /** the product every template is made from: its name */
  product: string
  accent?: string
  /** the product's own still (a library id), for a video of devices with no titles yet */
  still: string
  /** every video you've made */
  videos: BoardFrame[]
  projects: Project[]
  /** the sidebar is out (the bar's toggle) */
  side: boolean
  /** a web-player link for a video, to play it while it's pointed at */
  linkFor: (c: Comp) => Promise<string>
  /** the project whose page is showing (null: none), so a new video made from here goes into it */
  onPage: (project: string | null) => void
  /** a video opened: its project's canvas, on it */
  onOpen: (id: string) => void
  /** a project's canvas, in front */
  onOpenProject: (id: string) => void
  /** a new project started empty (a blank video in it, its canvas in front) */
  onStartProject: () => void
  /** a project made here (holding these videos, if any): its id */
  onNewProject: (name?: string, videos?: string[]) => string
  onRenameProject: (id: string, name: string) => void
  onDeleteProject: (id: string) => void
  /** a video moved into a project, or Drafts (null) */
  onMove: (id: string, to: string | null) => void
  onBlank: (project: string | null) => void
  onArtist: () => void
  /** pictures or videos of yours, each a new video */
  onImport: (files: File[], project: string | null) => void
  /** a template made into a new video */
  onUse: (t: Template, project: string | null) => void
  onDuplicate: (id: string) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  /** the stage's chat box: a new project, its film made from the words by the AI picked */
  onPrompt: (p: PromptOut) => void
  theme: Theme
  onTheme: (t: Theme) => void
  tips: boolean
  onTips: (on: boolean) => void
  onShortcuts: () => void
  /** the Brand kit, on this machine's server only */
  kit?: boolean
  onKit?: () => void
}

/** The kinds of template, each a row: the kinds of film first, then the generator's two families. */
const KINDS: { id: string; name: string; of: (t: Template) => boolean }[] = [
  ...CATEGORIES.film.map((c) => ({ id: c.id, name: c.name, of: (t: Template) => !t.group && t.category === c.id })),
  { id: "motion", name: "Motion styles", of: (t) => t.group === "motion" },
  { id: "engine", name: "Generative", of: (t) => t.group === "engine" },
]
/** The shapes a template can be, for the filter. */
const SHAPES: { id: string; name: string; fits: (ar: number) => boolean }[] = [
  { id: "any", name: "Any shape", fits: () => true },
  { id: "wide", name: "Landscape", fits: (ar) => ar >= 1.2 },
  { id: "square", name: "Square", fits: (ar) => ar > 0.85 && ar < 1.2 },
  { id: "tall", name: "Vertical", fits: (ar) => ar <= 0.85 },
]
/** The shapes, named for where they go. */
const SHAPE_NAME: Record<string, string> = { "16x9": "Landscape", "16x9-4k": "Landscape", "4x3": "Landscape 4:3", "1x1": "Square", "4x5": "Portrait", "9x16": "Vertical", "app-store": "App preview" }
export const ratioOf = (size: string) => {
  const z = SIZES.find((x) => x.id === size) ?? SIZES[0]
  return z.w / z.h
}
const ratioName = (size: string) => SIZES.find((x) => x.id === size)?.name.replace(/ 4K$/, "") ?? size
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches
/** every video card's picture has this shape; a video of another shape fills it (it's cut, never boxed) */
const CARD = 16 / 10
const cover = (ar: number): CSSProperties => (ar >= CARD ? { height: "100%", width: `${(ar / CARD) * 100}%` } : { width: "100%", height: `${(CARD / ar) * 100}%` })
/** each AI's mark */
const MARKS: Record<ProviderId, Icon> = { claude: ClaudeMark, openai: OpenAiMark, gemini: GeminiMark, groq: Lightning, openrouter: RouterMark, ollama: Laptop }

/** What a template is, in one short line: its first sentence, cut at its first colon or semicolon when it runs on. */
const gist = (hint: string) => {
  let s = hint.split(/(?<=\.)\s/)[0].trim()
  if (s.length > 90) s = s.split(/[:;]|\s—\s/)[0].trim()
  return /[.!?]$/.test(s) ? s : `${s}.`
}
/** when, in words: "just now", "5 min ago", "3 hours ago", "2 days ago", else the date */
export function ago(iso?: string) {
  if (!iso) return "a while ago"
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (!Number.isFinite(s)) return "a while ago"
  if (s < 50) return "just now"
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} ${Math.round(s / 3600) === 1 ? "hour" : "hours"} ago`
  if (s < 86400 * 7) return `${Math.round(s / 86400)} ${Math.round(s / 86400) === 1 ? "day" : "days"} ago`
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

type Page = { kind: "home" } | { kind: "recents" } | { kind: "projects" } | { kind: "project"; id: string } | { kind: "drafts" } | { kind: "settings"; section?: string }
const KEPT = "anim-engine:home"
const read = <T,>(k: string, d: T): T => {
  try {
    const v = JSON.parse(localStorage.getItem(`${KEPT}:${k}`) ?? "null")
    return v ?? d
  } catch {
    return d
  }
}
const keep = (k: string, v: unknown) => {
  try {
    localStorage.setItem(`${KEPT}:${k}`, JSON.stringify(v))
  } catch {
    // a private window: Home opens as it started next time
  }
}
/** A page of Home, opened from elsewhere (Settings from the canvas's chat, the menu's ⌘,): kept for when Home opens,
    and told to a Home that's open. */
export function openHomePage(p: Page) {
  keep("page", p)
  window.dispatchEvent(new CustomEvent("engine:home-page", { detail: p }))
}

/* ---------------- sorting ---------------- */

type Sort = { by: "date" | "size"; order: "desc" | "asc" }
const BY = [
  { value: "date" as const, label: "Date" },
  { value: "size" as const, label: "Size" },
]
function useSort(k: string) {
  const [s, setS] = useState<Sort>(() => read(`sort-${k}`, { by: "date", order: "desc" }))
  return [s, (v: Sort) => (setS(v), keep(`sort-${k}`, v))] as const
}
/** in order: by a date (latest first, descending) or a size; ties by name */
const ordered = <T,>(list: T[], s: Sort, date: (x: T) => string, size: (x: T) => number, name: (x: T) => string) =>
  [...list].sort((a, b) => {
    const d = s.by === "date" ? date(a).localeCompare(date(b)) : size(a) - size(b)
    return (s.order === "desc" ? -d : d) || name(a).localeCompare(name(b))
  })
const videoOrder = (list: BoardFrame[], s: Sort) =>
  ordered(
    list,
    s,
    (f) => f.at ?? "",
    (f) => total(f.comp),
    (f) => f.name,
  )

/** Date or Size as words, the pick underlined; the order as a menu: descending or ascending. */
function SortBar({ id, value, onChange }: { id: string; value: Sort; onChange: (s: Sort) => void }) {
  const O = value.order === "desc" ? SortDown : SortUp
  const pick = (order: Sort["order"]) => {
    onChange({ ...value, order })
    closePopover(document.getElementById(id))
  }
  return (
    <div className="hm-sort">
      <WordTabs label="Sort by" value={value.by} onChange={(by) => onChange({ ...value, by })} options={BY} className="hm-words" />
      <button type="button" className="hm-line-btn" popoverTarget={id} aria-label={`Order: ${value.order === "desc" ? "descending" : "ascending"}`}>
        <O size={15} aria-hidden />
        {value.order === "desc" ? "Descending" : "Ascending"}
        <CaretDown size={12} aria-hidden />
      </button>
      <Popover id={id} align="end" label="Order">
        <div role="menu" aria-label="Order" className="w-[200px] p-1.5">
          {(["desc", "asc"] as const).map((o) => {
            const I = o === "desc" ? SortDown : SortUp
            return (
              <button key={o} type="button" role="menuitemradio" aria-checked={value.order === o} className="pick-opt" onClick={() => pick(o)}>
                <I size={15} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{o === "desc" ? "Descending" : "Ascending"}</span>
                <span className="grid w-4 place-items-center">{value.order === o && <Check size={15} aria-hidden />}</span>
              </button>
            )
          })}
        </div>
      </Popover>
    </div>
  )
}

/* ---------------- Home ---------------- */

export function Home(p: Props) {
  const [page, setPageState] = useState<Page>(() => read<Page>("page", { kind: "home" }))
  const [q, setQ] = useState("")
  const setPage = (x: Page) => {
    setPageState(x)
    keep("page", x)
    setQ("")
  }
  // a page opened from elsewhere while Home is open
  useEffect(() => {
    const on = (e: Event) => {
      setPageState((e as CustomEvent<Page>).detail)
      setQ("")
    }
    window.addEventListener("engine:home-page", on)
    return () => window.removeEventListener("engine:home-page", on)
  }, [])
  const project = page.kind === "project" ? p.projects.find((x) => x.id === page.id) : undefined
  // a project's page whose project is gone (deleted, undone): All projects
  useEffect(() => {
    if (page.kind === "project" && !project) setPage({ kind: "projects" })
  }, [page, project]) // eslint-disable-line react-hooks/exhaustive-deps
  const into = project?.id ?? null
  const onPage = useRef(p.onPage)
  onPage.current = p.onPage
  useEffect(() => {
    onPage.current(into)
  }, [into])
  const drafts = p.videos.filter((f) => !f.project)
  const importer = useRef<HTMLInputElement>(null)
  const searching = q.trim().length > 0
  const where = (f: BoardFrame) => (f.project ? (p.projects.find((x) => x.id === f.project)?.name ?? "Project") : "Drafts")
  const nav = (to: Page, I: Icon, label: string, n?: number) => {
    const on = !searching && page.kind === to.kind
    return (
      <button type="button" className="hm-nav" aria-current={on ? "page" : undefined} onClick={() => setPage(to)}>
        <I size={18} strokeWidth={on ? 1.9 : 1.5} aria-hidden />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {n !== undefined && n > 0 && <span className="hm-nav-n">{n}</span>}
      </button>
    )
  }
  const cards = { ...p, where, projects: p.projects }
  const stage = !searching && page.kind === "home"
  const key = searching ? "search" : page.kind === "project" ? `project-${page.id}` : page.kind
  // the painting blurs as the page scrolls to the templates (a number the stylesheet reads: no re-render)
  const wrap = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLElement>(null)
  const raf = useRef(0)
  const onScroll = () => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      const m = main.current
      if (m && wrap.current) wrap.current.style.setProperty("--p", String(Math.min(1, m.scrollTop / Math.max(1, m.clientHeight * 0.62)).toFixed(3)))
    })
  }
  useEffect(() => {
    wrap.current?.style.setProperty("--p", "0")
    if (main.current) main.current.scrollTop = 0
  }, [key])
  return (
    <div className="hm" data-side={p.side || undefined}>
      <aside className="hm-side" aria-label="Navigation" aria-hidden={!p.side} inert={!p.side}>
        <div className="hm-side-in">
          <label className="hm-search">
            <MagnifyingGlass size={16} aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} placeholder="Search" aria-label="Search your videos, projects and templates" />
            {q && (
              <button type="button" aria-label="Clear the search" onClick={() => setQ("")}>
                <X size={12} aria-hidden />
              </button>
            )}
          </label>
          <nav className="hm-navs" aria-label="Where">
            {nav({ kind: "home" }, House, "Home")}
            {nav({ kind: "recents" }, ClockCounterClockwise, "Recents")}
          </nav>
          <hr className="hm-div" />
          <p className="hm-side-h">Workspace</p>
          <nav className="hm-navs" aria-label="Workspace">
            {nav({ kind: "projects" }, Folder, "All projects", p.projects.length)}
            {nav({ kind: "drafts" }, FileDraft, "Drafts", drafts.length)}
          </nav>
          <span className="flex-1" />
          <Me kit={p.kit} onKit={p.onKit} onSettings={() => setPage({ kind: "settings" })} onShortcuts={p.onShortcuts} on={page.kind === "settings" && !searching} />
        </div>
      </aside>
      <div className="hm-mainwrap" ref={wrap} data-stage={stage || undefined}>
        {stage && <Backdrop />}
        <main ref={main} className="hm-main scroll-thin" aria-label="Home" onScroll={stage ? onScroll : undefined}>
          <input
            ref={importer}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ""
              if (files.length) p.onImport(files, into)
            }}
          />
          {stage ? (
            <Stage {...p} onImportPick={() => importer.current?.click()} onSettings={(section) => setPage({ kind: "settings", section })} />
          ) : (
            <div className="hm-page" key={key}>
              {searching ? (
                <Search {...cards} q={q} onProject={(id) => setPage({ kind: "project", id })} />
              ) : page.kind === "recents" ? (
                <Videos title="Recents" sortKey="recents" list={p.videos} badge {...cards} />
              ) : page.kind === "projects" ? (
                <Projects {...p} onProject={(id) => setPage({ kind: "project", id })} />
              ) : page.kind === "drafts" ? (
                <Videos title="Drafts" sortKey="drafts" list={drafts} first={<NewCard title="New video" onClick={() => p.onBlank(null)} />} {...cards} />
              ) : page.kind === "settings" ? (
                <Settings {...p} section={page.section} />
              ) : project ? (
                <Videos
                  title={<ProjectName key={project.id} name={project.name} onRename={(n) => p.onRenameProject(project.id, n)} />}
                  sortKey="project"
                  list={p.videos.filter((f) => f.project === project.id)}
                  first={<NewCard title="New video" onClick={() => p.onBlank(project.id)} />}
                  actions={
                    <>
                      <button type="button" className="hm-line-btn" onClick={() => p.onOpenProject(project.id)}>
                        <SquaresFour size={15} aria-hidden />
                        Open canvas
                      </button>
                      <ProjectMore id={project.id} name={project.name} onOpen={() => p.onOpenProject(project.id)} onDelete={() => p.onDeleteProject(project.id)} />
                    </>
                  }
                  {...cards}
                />
              ) : null}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

/* ---------------- you ---------------- */

const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17)
function Avatar({ me, size }: { me: Profile; size: number }) {
  return me.photo ? (
    <img className="hm-av" src={me.photo} alt="" style={{ width: size, height: size }} />
  ) : (
    <span className="hm-av" aria-hidden style={{ width: size, height: size, fontSize: Math.round(size * 0.38), "--hue": hueOf(me.name || "you") } as CSSProperties}>
      {initials(me.name)}
    </span>
  )
}

/** You, at the sidebar's foot: your picture and name; its menu, Settings, the Brand kit, the shortcuts. */
function Me({ kit, onKit, onSettings, onShortcuts, on }: { kit?: boolean; onKit?: () => void; onSettings: () => void; onShortcuts: () => void; on: boolean }) {
  const me = useProfile()
  const item = (I: Icon, label: string, run: () => void, kbd?: string) => (
    <button
      type="button"
      className="pick-opt"
      onClick={(e) => {
        closePopover(e.currentTarget)
        run()
      }}
    >
      <I size={16} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {kbd && <span className="pick-n">{kbd}</span>}
    </button>
  )
  return (
    <>
      <button type="button" className="hm-me" popoverTarget="hm-me-menu" aria-current={on ? "page" : undefined} aria-label={`${me.name || "You"}: settings and more`}>
        <Avatar me={me} size={30} />
        <span className="hm-me-n">{me.name || "You"}</span>
        <CaretUpDown size={14} aria-hidden className="hm-me-c" />
      </button>
      <Popover id="hm-me-menu" side="top" align="start" label="You">
        <div className="w-[226px] p-1.5">
          {item(GearSix, "Settings", onSettings, isDesktop ? "⌘," : undefined)}
          {kit && onKit && item(Package, "Brand kit", onKit)}
          {item(Keyboard, "Keyboard shortcuts", onShortcuts)}
        </div>
      </Popover>
    </>
  )
}

/* ---------------- the stage ---------------- */

/** the painting, and its blurred copy that the page's scroll brings up under the templates */
function Backdrop() {
  return (
    <div className="hm-bg" aria-hidden>
      <img className="hm-bg-sharp" src="/home/stage.webp" alt="" decoding="async" draggable={false} />
      <img className="hm-bg-soft" src="/home/stage-soft.webp" alt="" decoding="async" draggable={false} />
      <span className="hm-bg-shade" />
      <span className="hm-bg-tint" />
    </div>
  )
}

function Stage(p: Props & { onImportPick: () => void; onSettings: (section?: string) => void }) {
  const [over, setOver] = useState(false)
  const take = (e: DragEvent) => {
    if (![...e.dataTransfer.types].includes("Files")) return
    e.preventDefault()
    setOver(e.type === "dragover")
    if (e.type === "drop") {
      const files = [...e.dataTransfer.files].filter((f) => /^(image|video)\//.test(f.type))
      if (files.length) p.onImport(files, null)
    }
  }
  const toTemplates = () => document.getElementById("hm-templates")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" })
  return (
    <>
      <section className="hm-stage" aria-label="Start">
        <div className="hm-hero">
          <h1 className="hm-hero-h">
            Don’t record a demo.
            <br />
            <em>Direct a film.</em>
          </h1>
          <p className="hm-hero-sub">Describe the launch. Add the codebase. Get the film.</p>
          <Composer onPrompt={p.onPrompt} onConnect={() => p.onSettings("ai")} />
          <div className="hm-ctas">
            <button type="button" className="hm-cta" onClick={p.onStartProject}>
              <Plus size={15} aria-hidden />
              New project
            </button>
            <button type="button" className="hm-cta" data-over={over || undefined} onClick={p.onImportPick} onDragOver={take} onDragLeave={() => setOver(false)} onDrop={take}>
              <UploadSimple size={15} aria-hidden />
              Import
            </button>
            <button type="button" className="hm-cta" onClick={p.onArtist}>
              <Sparkle size={15} aria-hidden />
              Let the Artist direct
            </button>
            <button type="button" className="hm-cta" onClick={toTemplates}>
              <SquaresFour size={15} aria-hidden />
              Templates
            </button>
          </div>
        </div>
      </section>
      <section className="hm-tpl" id="hm-templates" aria-label="Templates">
        <Templates {...p} />
      </section>
    </>
  )
}

/** what the box shows while it's empty: things to ask, typed out and taken back */
const EXAMPLES = ["A 20-second launch film for Halo, a budgeting app for couples", "Announce dark mode in three calm scenes, ending on Try it free", "An intro to our API, made from the codebase I added", "A vertical teaser for the new home screen widgets"]
function useTyping(box: { current: HTMLTextAreaElement | null }, on: boolean) {
  useEffect(() => {
    const el = box.current
    if (!el) return
    if (!on || reduced()) {
      el.placeholder = "Describe the film…"
      return
    }
    let i = 0
    let n = 0
    let back = false
    let t = 0
    const tick = () => {
      const s = EXAMPLES[i]
      n += back ? -2 : 1
      el.placeholder = s.slice(0, Math.max(0, n))
      if (!back && n >= s.length) return void ((back = true), (t = window.setTimeout(tick, 2200)))
      if (back && n <= 0) {
        back = false
        n = 0
        i = (i + 1) % EXAMPLES.length
        return void (t = window.setTimeout(tick, 380))
      }
      t = window.setTimeout(tick, back ? 18 : 42 + Math.random() * 40)
    }
    t = window.setTimeout(tick, 600)
    return () => clearTimeout(t)
  }, [box, on])
}

/** The chat box: what you want, what it's made from (+: a codebase, pictures or videos), the AI it goes to, send. */
function Composer({ onPrompt, onConnect }: { onPrompt: (p: PromptOut) => void; onConnect: () => void }) {
  const ai = useAi()
  const [text, setText] = useState("")
  const [code, setCode] = useState<Codebase | null>(null)
  const [reading, setReading] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [note, setNote] = useState("")
  const box = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  useTyping(box, text === "")
  const can = text.trim().length > 0 && !reading
  const send = (e?: FormEvent) => {
    e?.preventDefault()
    if (!can) return
    if (ai.conns && !ai.ready) return setNote(`${ai.name} isn’t connected yet.`)
    onPrompt({ text: text.trim(), codebase: code, files })
    setText("")
    setCode(null)
    setFiles([])
    setNote("")
  }
  const addCode = async () => {
    setReading(true)
    setNote("")
    try {
      const c = await pickCodebase()
      if (c) setCode(c)
    } catch (e) {
      setNote((e as Error).message)
    } finally {
      setReading(false)
    }
  }
  const take = (list: File[]) => setFiles((f) => [...f, ...list.filter((x) => /^(image|video)\//.test(x.type))].slice(0, 8))
  const menu = (I: Icon, label: string, run: () => void) => (
    <button
      type="button"
      className="pick-opt"
      onClick={(e) => {
        closePopover(e.currentTarget)
        run()
      }}
    >
      <I size={16} aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  )
  return (
    <form
      className="hm-cmp"
      onSubmit={send}
      onDragOver={(e) => [...e.dataTransfer.types].includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (![...e.dataTransfer.types].includes("Files")) return
        e.preventDefault()
        e.stopPropagation()
        take([...e.dataTransfer.files])
      }}
    >
      {(code || reading || files.length > 0) && (
        <div className="hm-cmp-att">
          {reading && (
            <span className="hm-chip">
              <FolderCode size={14} aria-hidden />
              <span className="shimmer">Reading the codebase…</span>
            </span>
          )}
          {code && (
            <span className="hm-chip" title={`${code.read} of ${code.files} files read`}>
              <FolderCode size={14} aria-hidden />
              <b>{code.name}</b>
              <i>{code.read < code.files ? `${code.read} of ${code.files} files` : `${code.files} files`}</i>
              <button type="button" aria-label={`Take ${code.name} out`} onClick={() => setCode(null)}>
                <X size={11} aria-hidden />
              </button>
            </span>
          )}
          {files.map((f, i) => (
            <span className="hm-chip" key={`${f.name}-${i}`}>
              <ImageAdd size={14} aria-hidden />
              <b>{f.name}</b>
              <button type="button" aria-label={`Take ${f.name} out`} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>
                <X size={11} aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
      <textarea
        ref={box}
        className="hm-cmp-in"
        value={text}
        rows={2}
        aria-label="Describe the film"
        onChange={(e) => (setText(e.target.value), note && setNote(""))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
      />
      <div className="hm-cmp-bar">
        <button type="button" className="hm-cmp-add" popoverTarget="hm-add" aria-label="Add a codebase, pictures or videos">
          <Plus size={17} aria-hidden />
        </button>
        <Popover id="hm-add" align="start" label="Add">
          <div className="w-[236px] p-1.5">
            {menu(FolderCode, "Add a codebase", () => void addCode())}
            {menu(ImageAdd, "Add pictures or videos", () => picker.current?.click())}
          </div>
        </Popover>
        <AiPicker onConnect={onConnect} />
        <span className="min-w-0 flex-1" />
        {note && (
          <span className="hm-cmp-note" role="status">
            {note}
            {ai.conns && !ai.ready && (
              <button type="button" onClick={onConnect}>
                Connect
              </button>
            )}
          </span>
        )}
        <button type="submit" className="hm-send" aria-label="Make the film" disabled={!can}>
          <ArrowUp size={17} weight="bold" aria-hidden />
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          take([...(e.target.files ?? [])])
          e.target.value = ""
        }}
      />
    </form>
  )
}

/** The AI the box goes to: Claude's models, then the other providers that are connected; the rest to connect. */
function AiPicker({ onConnect }: { onConnect: () => void }) {
  const ai = useAi()
  const conns = ai.conns ?? []
  const claude = conns.find((c) => c.id === "claude")
  const others = conns.filter((c) => c.id !== "claude")
  const Mark = MARKS[ai.pick.provider]
  const pick = (provider: ProviderId, model: string) => {
    pickAi({ provider, model })
    closePopover(document.getElementById("hm-ai"))
  }
  const connect = () => {
    closePopover(document.getElementById("hm-ai"))
    onConnect()
  }
  const tick = (on: boolean) => <span className="grid w-4 place-items-center">{on && <Check size={15} aria-hidden />}</span>
  return (
    <>
      <button type="button" className="hm-ai" popoverTarget="hm-ai" aria-label={`The AI: ${ai.name}${ai.pick.provider === "claude" ? ` ${modelName(ai.pick)}` : ""}`}>
        <Mark size={15} aria-hidden />
        <span>{ai.pick.provider === "claude" ? modelName(ai.pick) : ai.name}</span>
        {ai.conns && !ai.ready && <i className="hm-ai-dot" aria-hidden />}
        <CaretDown size={12} aria-hidden />
      </button>
      <Popover id="hm-ai" align="start" label="The AI">
        <div role="menu" aria-label="The AI" className="w-[264px] p-1.5">
          {claude?.ready && (
            <>
              <p className="hm-menu-h">
                <ClaudeMark size={13} aria-hidden />
                Claude
              </p>
              {CLAUDE_MODELS.map((m) => (
                <button key={m.id} type="button" role="menuitemradio" aria-checked={ai.pick.provider === "claude" && ai.pick.model === m.id} className="pick-opt" onClick={() => pick("claude", m.id)}>
                  <span className="min-w-0 flex-1 truncate">{m.name}</span>
                  {tick(ai.pick.provider === "claude" && ai.pick.model === m.id)}
                </button>
              ))}
            </>
          )}
          {claude?.ready && others.some((c) => c.ready) && <div className="mx-2 my-1 border-t" />}
          {others
            .filter((c) => c.ready)
            .map((c) => {
              const M = MARKS[c.id]
              return (
                <button key={c.id} type="button" role="menuitemradio" aria-checked={ai.pick.provider === c.id} className="pick-opt" onClick={() => pick(c.id, c.model)}>
                  <M size={15} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="pick-n max-w-[96px] truncate">{modelName({ provider: c.id, model: c.model })}</span>
                  {tick(ai.pick.provider === c.id)}
                </button>
              )
            })}
          {conns.some((c) => !c.ready) && (
            <>
              {conns.some((c) => c.ready) && <div className="mx-2 my-1 border-t" />}
              <p className="hm-menu-h">Connect</p>
              {conns
                .filter((c) => !c.ready)
                .map((c) => {
                  const M = MARKS[c.id]
                  return (
                    <button key={c.id} type="button" className="pick-opt" onClick={connect}>
                      <M size={15} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      <ArrowRight size={14} aria-hidden />
                    </button>
                  )
                })}
            </>
          )}
        </div>
      </Popover>
    </>
  )
}

/* ---------------- the templates ---------------- */

type Facts = Map<string, { size: string; seconds: number }>
type By = "category" | "ratio"
const BY_TPL = [
  { value: "category" as const, label: "Category" },
  { value: "ratio" as const, label: "Ratio" },
]

/** Templates, sorted two ways: by category (a row per kind of film, in a box of its own height that scrolls inside,
    fading where it runs on) or by ratio (a row per shape). Each row runs sideways, blurred at its edges. */
function Templates(p: Props) {
  const all = useMemo(() => TEMPLATES.filter((t) => t.category), [])
  const facts: Facts = useMemo(() => {
    const m: Facts = new Map()
    for (const t of all) {
      const c = madeOf(t, p.product, p.accent).c
      m.set(t.id, { size: t.size ?? c?.size ?? "16x9", seconds: c ? total(c) : 0 })
    }
    return m
  }, [all, p.product, p.accent])
  const [by, setByState] = useState<By>(() => read("tby", "category"))
  const setBy = (v: By) => (setByState(v), keep("tby", v))
  const [open, setOpen] = useState<Template | null>(null)
  const ar = (t: Template) => ratioOf(facts.get(t.id)?.size ?? "16x9")
  const rows =
    by === "category"
      ? KINDS.map((k) => ({ id: k.id, name: k.name, items: all.filter(k.of) }))
      : SHAPES.filter((s) => s.id !== "any").map((s) => ({ id: s.id, name: s.name, items: all.filter((t) => s.fits(ar(t))) }))
  const shown = rows.filter((r) => r.items.length)
  const list = shown.map((r) => <Row key={`${by}-${r.id}`} title={r.name} items={r.items} facts={facts} product={p.product} accent={p.accent} onOpen={setOpen} />)
  return (
    <div className="hm-tpl-in">
      <header className="hm-tpl-h">
        <h2 className="hm-title">Templates</h2>
        <span className="hm-count">{all.length}</span>
        <span className="flex-1" />
        <WordTabs label="Sort the templates by" value={by} onChange={setBy} options={BY_TPL} className="hm-words" />
      </header>
      <div key={by} className="hm-tpl-body">
        {by === "category" ? <FadeScroll>{list}</FadeScroll> : list}
      </div>
      <TemplatePreview t={open} product={p.product} accent={p.accent} onClose={() => setOpen(null)} onUse={(t) => (setOpen(null), p.onUse(t, null))} />
    </div>
  )
}

/** A box of its own height that scrolls inside, its top and foot fading where there's more. */
function FadeScroll({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ top: false, foot: false })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () =>
      setEdge((e) => {
        const top = el.scrollTop > 4
        const foot = el.scrollTop + el.clientHeight < el.scrollHeight - 4
        return e.top === top && e.foot === foot ? e : { top, foot }
      })
    read()
    el.addEventListener("scroll", read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => (el.removeEventListener("scroll", read), ro.disconnect())
  }, [])
  return (
    <div ref={box} className="hm-fscroll scroll-thin" data-top={edge.top || undefined} data-foot={edge.foot || undefined}>
      {children}
    </div>
  )
}

/** A row of templates: its name and how many, arrows when it runs on, then its templates sideways, the edges blurred
    where there's more. */
function Row({ title, items, facts, product, accent, onOpen }: { title: string; items: Template[]; facts: Facts; product: string; accent?: string; onOpen: (t: Template) => void }) {
  const list = useRef<HTMLUListElement>(null)
  const [more, setMore] = useState({ l: false, r: false })
  useEffect(() => {
    const el = list.current
    if (!el) return
    const read = () =>
      setMore((m) => {
        const l = el.scrollLeft > 4
        const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
        return m.l === l && m.r === r ? m : { l, r }
      })
    read()
    el.addEventListener("scroll", read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => (el.removeEventListener("scroll", read), ro.disconnect())
  }, [items.length])
  const by = (d: number) => list.current?.scrollBy({ left: d * Math.max(320, list.current.clientWidth * 0.75), behavior: reduced() ? "auto" : "smooth" })
  return (
    <section className="hm-row" aria-label={title}>
      <header className="hm-row-h">
        <h3>{title}</h3>
        <span className="hm-row-n">{items.length}</span>
        <span className="flex-1" />
        {(more.l || more.r) && (
          <span className="hm-row-arrows">
            <button type="button" aria-label={`Earlier in ${title}`} disabled={!more.l} onClick={() => by(-1)}>
              <CaretLeft size={15} aria-hidden />
            </button>
            <button type="button" aria-label={`More in ${title}`} disabled={!more.r} onClick={() => by(1)}>
              <CaretRight size={15} aria-hidden />
            </button>
          </span>
        )}
      </header>
      <div className="hm-row-view" data-l={more.l || undefined} data-r={more.r || undefined}>
        <ul ref={list} className="hm-row-list">
          {items.map((t, i) => {
            const f = facts.get(t.id) ?? { size: "16x9", seconds: 0 }
            return (
              <li key={t.id} style={{ "--ar": ratioOf(f.size), "--i": i } as CSSProperties}>
                <button type="button" className="hm-tcard" onClick={() => onOpen(t)} aria-label={`${t.name}: preview it`}>
                  <Clip id={t.id} size={f.size} own offset={(i * 2.6) % 11} fallback={<FilmPoster bare t={t} product={product} accent={accent} />} />
                  <span className="hm-tcard-l">
                    <b>{t.name}</b>
                    {f.seconds > 0 && <i>{clock(f.seconds)}</i>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <span className="hm-edge hm-edge-l" aria-hidden />
        <span className="hm-edge hm-edge-r" aria-hidden />
      </div>
    </section>
  )
}

/* ---------------- settings ---------------- */

const THEMES: { id: Theme; name: string }[] = [
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
  { id: "auto", name: "System" },
]

/** Settings: you, the theme, the AI connections, the shortcuts. */
function Settings(p: Props & { section?: string }) {
  useEffect(() => {
    if (p.section) document.getElementById(`set-${p.section}`)?.scrollIntoView({ block: "start" })
  }, [p.section])
  return (
    <section className="hm-set" aria-label="Settings">
      <header className="hm-head">
        <h1 className="hm-title">Settings</h1>
      </header>
      <Group id="profile" title="Profile">
        <ProfileRow />
      </Group>
      <Group id="appearance" title="Appearance">
        <div className="hm-themes" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={p.theme === t.id} className="hm-theme" onClick={() => p.onTheme(t.id)}>
              <span className="hm-theme-pic" data-t={t.id} aria-hidden>
                <i />
                <b />
              </span>
              <span className="hm-theme-n">
                {t.name}
                {p.theme === t.id && <Check size={14} aria-hidden />}
              </span>
            </button>
          ))}
        </div>
        <div className="hm-set-row">
          <span id="set-tips" className="hm-set-l">
            Tips in panels
          </span>
          <Switch on={p.tips} onChange={p.onTips} labelledBy="set-tips" />
        </div>
      </Group>
      <Group id="ai" title="AI">
        <AiConnections />
      </Group>
      <Group id="keys" title="Keyboard">
        <div className="hm-set-row">
          <span className="hm-set-l">Keyboard shortcuts</span>
          <button type="button" className="hm-line-btn" onClick={p.onShortcuts}>
            <Keyboard size={15} aria-hidden />
            Show
          </button>
        </div>
      </Group>
    </section>
  )
}

function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="hm-set-g" id={`set-${id}`} aria-labelledby={`set-${id}-h`}>
      <h2 id={`set-${id}-h`}>{title}</h2>
      <div className="hm-set-body">{children}</div>
    </section>
  )
}

function ProfileRow() {
  const me = useProfile()
  const [name, setName] = useState(me.name)
  useEffect(() => setName(me.name), [me.name])
  const file = useRef<HTMLInputElement>(null)
  const save = () => {
    const n = name.trim()
    if (n && n !== me.name) setProfile({ name: n })
    else setName(me.name)
  }
  return (
    <div className="hm-prof">
      <button type="button" className="hm-prof-av" onClick={() => file.current?.click()} aria-label="Change your picture">
        <Avatar me={me} size={64} />
      </button>
      <div className="hm-prof-main">
        <label className="hm-field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && (e.currentTarget.blur(), save())} autoComplete="name" />
        </label>
        <span className="hm-prof-acts">
          <button type="button" className="hm-link" onClick={() => file.current?.click()}>
            {me.photo ? "Change picture" : "Add a picture"}
          </button>
          {me.photo && (
            <button type="button" className="hm-link" onClick={() => setProfile({ photo: undefined })}>
              Remove
            </button>
          )}
        </span>
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) void shrinkPhoto(f).then((photo) => setProfile({ photo }), () => {})
        }}
      />
    </div>
  )
}

/** Every AI the app can talk to: connected or not, its key's last four, its model; connect with a key, or disconnect. */
function AiConnections() {
  const ai = useAi()
  if (!ai.conns) return <p className="hm-none shimmer">Asking the engine’s server…</p>
  if (ai.error && !ai.conns.length) return <p className="hm-none">{ai.error}</p>
  return (
    <div className="hm-ais">
      {PROVIDERS.map((x) => {
        const c = ai.conns!.find((y) => y.id === x.id)
        return c ? <AiRow key={x.id} c={c} keyName={x.keyName} /> : null
      })}
    </div>
  )
}

function AiRow({ c, keyName }: { c: Conn; keyName?: string }) {
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState("")
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState("")
  const M = MARKS[c.id]
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr("")
    try {
      await fn()
      setOpen(false)
      setKey("")
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const sub = c.ready
    ? c.id === "claude"
      ? c.via === "key"
        ? `Key ${c.keyHint}`
        : c.via === "profile"
          ? "Signed in on this Mac"
          : "A token on this Mac"
      : c.id === "ollama"
        ? "On this Mac"
        : `Key ${c.keyHint}`
    : c.refused
      ? "The key was refused"
      : c.key && !c.model
        ? "Pick a model"
        : "Not connected"
  return (
    <div className="hm-ai-row" data-on={c.ready || undefined}>
      <span className="hm-ai-mark" aria-hidden>
        <M size={19} />
      </span>
      <span className="hm-ai-main">
        <span className="hm-ai-name">{c.name}</span>
        <span className="hm-ai-sub">
          {c.ready && <i className="hm-ai-on" aria-hidden />}
          {sub}
        </span>
      </span>
      {c.ready && c.id !== "claude" && <ModelPick c={c} />}
      {c.ready ? (
        (c.id !== "claude" || c.via === "key") && (
          <button type="button" className="hm-line-btn" disabled={busy} onClick={() => void run(() => disconnectAi(c.id))}>
            Disconnect
          </button>
        )
      ) : !open ? (
        <button type="button" className="hm-line-btn" disabled={busy} onClick={() => (c.needsKey ? setOpen(true) : void run(() => connectAi(c.id, "")))}>
          {busy ? "Connecting…" : "Connect"}
        </button>
      ) : null}
      {open && (
        <form
          className="hm-ai-key"
          onSubmit={(e) => {
            e.preventDefault()
            if (key.trim()) void run(() => connectAi(c.id, key.trim()))
          }}
        >
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={keyName} aria-label={keyName} autoComplete="off" autoFocus />
          <button type="submit" className="hm-line-btn" disabled={!key.trim() || busy}>
            {busy ? "Connecting…" : "Connect"}
          </button>
          <button type="button" className="hm-line-btn" onClick={() => (setOpen(false), setKey(""), setErr(""))}>
            Cancel
          </button>
          {c.keys && (
            <a className="hm-link" href={c.keys.url} target="_blank" rel="noreferrer">
              Get a key
              <ArrowRight size={12} aria-hidden />
            </a>
          )}
        </form>
      )}
      {err && <p className="hm-ai-err">{err}</p>}
    </div>
  )
}

/** a connected provider's model, picked from the ones its key can use */
function ModelPick({ c }: { c: Conn }) {
  const id = `hm-model-${c.id}`
  const [list, setList] = useState<string[] | null>(null)
  const [err, setErr] = useState("")
  return (
    <>
      <button type="button" className="hm-line-btn" popoverTarget={id} aria-label={`${c.name}'s model: ${c.model}`}>
        <span className="max-w-[180px] truncate">{modelName({ provider: c.id, model: c.model })}</span>
        <CaretDown size={12} aria-hidden />
      </button>
      <Popover id={id} align="end" label={`${c.name}'s model`} onToggle={(on) => on && !list && void modelsOf(c.id).then(setList, (e: Error) => setErr(e.message))}>
        <div role="menu" aria-label={`${c.name}'s model`} className="max-h-[320px] w-[280px] overflow-y-auto p-1.5">
          {!list && !err && <p className="hm-none shimmer px-2">Asking {c.name}…</p>}
          {err && <p className="hm-none px-2">{err}</p>}
          {list?.map((m) => (
            <button
              key={m}
              type="button"
              role="menuitemradio"
              aria-checked={m === c.model}
              className="pick-opt"
              onClick={() => {
                closePopover(document.getElementById(id))
                void setModel(c.id, m)
              }}
            >
              <span className="min-w-0 flex-1 truncate">{m}</span>
              <span className="grid w-4 place-items-center">{m === c.model && <Check size={15} aria-hidden />}</span>
            </button>
          ))}
        </div>
      </Popover>
    </>
  )
}

/* ---------------- cards ---------------- */

/** the first card of a page: a new one, outlined, starting empty */
function NewCard({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button type="button" className="hm-card hm-newcard" onClick={onClick}>
      <span className="hm-thumb hm-thumb-new" aria-hidden>
        <Plus size={22} />
      </span>
      <span className="hm-meta">
        <span className="hm-name">{title}</span>
        <span className="hm-sub">Start empty</span>
      </span>
    </button>
  )
}

type Cards = Props & { where: (f: BoardFrame) => string }

/** a page of videos: its title (and what you do with it), how they're sorted, then the grid */
function Videos({ title, sortKey, list, first, actions, badge, ...p }: Cards & { title: ReactNode; sortKey: string; list: BoardFrame[]; first?: ReactNode; actions?: ReactNode; badge?: boolean }) {
  const [sort, setSort] = useSort("videos")
  const shown = videoOrder(list, sort)
  return (
    <section aria-label={typeof title === "string" ? title : "Project"}>
      <header className="hm-head">
        <h1 className="hm-title">{title}</h1>
        <span className="hm-count">{list.length}</span>
        <span className="flex-1" />
        {list.length > 1 && <SortBar id={`hm-order-${sortKey}`} value={sort} onChange={setSort} />}
        {actions}
      </header>
      {!first && !list.length ? (
        <p className="hm-none">Nothing here yet.</p>
      ) : (
        <ul className="hm-grid">
          {first && <li style={{ "--i": 0 } as CSSProperties}>{first}</li>}
          {shown.map((f, i) => (
            <li key={f.id} style={{ "--i": i + 1 } as CSSProperties}>
              <VideoCard f={f} badge={badge} {...p} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** A video as a card: its video, filling the card, playing while it's pointed at; where it lives on it (when the page
    mixes places); its name, when it was edited and how long it is under it. No frame, no ring. */
function VideoCard({ f, badge, ...p }: Cards & { f: BoardFrame; badge?: boolean }) {
  const [hot, setHot] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [ready, setReady] = useState<string | null>(null)
  const [naming, setNaming] = useState(false)
  useEffect(() => {
    if (!hot || reduced()) return
    let on = true
    const t = setTimeout(
      () =>
        p.linkFor(f.comp).then(
          (l) => on && setLink(l),
          () => {},
        ),
      300,
    )
    return () => {
      on = false
      clearTimeout(t)
    }
  }, [hot, f.comp]) // eslint-disable-line react-hooks/exhaustive-deps
  const ar = ratioOf(f.comp.size)
  const play = hot && !!link
  const Glyph = f.project ? Folder : FileDraft
  return (
    <div className="hm-card" onPointerEnter={() => setHot(true)} onPointerLeave={() => (setHot(false), setReady(null))}>
      <button type="button" className="hm-thumb" onClick={() => p.onOpen(f.id)} aria-label={`Open ${f.name}`}>
        <span className="hm-film" style={cover(ar)}>
          <CompPoster bare comp={f.comp} product={p.product} accent={p.accent} still={p.still} />
          {play && <iframe key={link} src={link!} title={`${f.name}, playing`} tabIndex={-1} aria-hidden onLoad={() => setTimeout(() => setReady(link), 500)} data-ready={ready === link || undefined} />}
        </span>
        {badge && (
          <span className="hm-badge">
            <Glyph size={12} aria-hidden />
            <span className="truncate">{p.where(f)}</span>
          </span>
        )}
        <span className="hm-playing" data-on={(play && ready === link) || undefined} aria-hidden>
          {play && ready === link ? <Pause size={10} weight="fill" /> : <Play size={10} weight="fill" />}
        </span>
      </button>
      <VideoMore f={f} {...p} setNaming={setNaming} />
      <div className="hm-meta">
        {naming ? <NameField name={f.name} label="The video's name" onRename={(n) => p.onRename(f.id, n)} onDone={() => setNaming(false)} /> : <span className="hm-name">{f.name}</span>}
        <span className="hm-sub">
          {ago(f.at)}
          <i aria-hidden>·</i>
          <Timer size={12} aria-hidden />
          {clock(total(f.comp))}
        </span>
      </div>
    </div>
  )
}

/** a video's ⋯: open it, rename it, a copy, move it into a project (or Drafts), delete */
function VideoMore({ f, setNaming, ...p }: Cards & { f: BoardFrame; setNaming: (v: boolean) => void }) {
  const id = `hm-more-${f.id}`
  const item = (label: ReactNode, run: () => void, o: { tone?: string; on?: boolean; key?: string } = {}) => (
    <button
      key={o.key}
      type="button"
      className="pick-opt"
      style={o.tone ? { color: o.tone } : undefined}
      onClick={(e) => {
        closePopover(e.currentTarget)
        run()
      }}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="grid w-4 place-items-center">{o.on && <Check size={14} aria-hidden />}</span>
    </button>
  )
  return (
    <>
      <button type="button" className="hm-more" popoverTarget={id} aria-label={`More for ${f.name}`} onClick={(e) => e.stopPropagation()}>
        <DotsThree size={16} aria-hidden />
      </button>
      <Popover id={id} align="end" label={f.name}>
        <div className="w-[220px] p-1.5">
          {item("Open", () => p.onOpen(f.id))}
          {item("Rename", () => setNaming(true))}
          {item("Make a copy", () => p.onDuplicate(f.id))}
          <div className="mx-2 my-1 border-t" />
          <p className="hm-menu-h">Move to</p>
          {item("Drafts", () => p.onMove(f.id, null), { on: !f.project })}
          {p.projects.map((x) => item(x.name, () => p.onMove(f.id, x.id), { on: f.project === x.id, key: x.id }))}
          {item(
            <span className="inline-flex items-center gap-2">
              <FolderPlus size={14} aria-hidden />
              New project
            </span>,
            () => p.onNewProject(undefined, [f.id]),
          )}
          <div className="mx-2 my-1 border-t" />
          {item("Delete", () => p.onDelete(f.id), { tone: "var(--red-11)" })}
        </div>
      </Popover>
    </>
  )
}

function NameField({ name, label, onRename, onDone, big }: { name: string; label: string; onRename: (n: string) => void; onDone: () => void; big?: boolean }) {
  const [v, setV] = useState(name)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.select(), [])
  const done = () => {
    const n = v.trim()
    if (n && n !== name) onRename(n)
    onDone()
  }
  return <input ref={ref} className={big ? "hm-rename hm-rename-big" : "hm-rename"} value={v} aria-label={label} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => (e.key === "Enter" ? done() : e.key === "Escape" && onDone())} onClick={(e) => e.stopPropagation()} />
}

/* ---------------- projects ---------------- */

/** when a project last changed: itself, or the newest of its videos */
const changed = (x: Project, list: BoardFrame[]) => [x.at, ...list.map((f) => f.at)].filter(Boolean).sort().pop() ?? ""

function Projects({ projects, videos, onStartProject, onProject, ...p }: Props & { onProject: (id: string) => void }) {
  const [sort, setSort] = useSort("projects")
  const of = (x: Project) => videos.filter((f) => f.project === x.id)
  // size: how many videos it holds (then how long they run)
  const list = ordered(
    projects,
    sort,
    (x) => changed(x, of(x)),
    (x) => of(x).length * 1e6 + of(x).reduce((s, f) => s + total(f.comp), 0),
    (x) => x.name,
  )
  return (
    <section aria-label="All projects">
      <header className="hm-head">
        <h1 className="hm-title">All projects</h1>
        <span className="hm-count">{projects.length}</span>
        <span className="flex-1" />
        {projects.length > 1 && <SortBar id="hm-order-projects" value={sort} onChange={setSort} />}
      </header>
      <ul className="hm-grid">
        <li style={{ "--i": 0 } as CSSProperties}>
          <NewCard title="New project" onClick={onStartProject} />
        </li>
        {list.map((x, i) => (
          <li key={x.id} style={{ "--i": i + 1 } as CSSProperties}>
            <ProjectCard {...p} projects={projects} videos={videos} onStartProject={onStartProject} x={x} list={of(x)} onPick={() => onProject(x.id)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A project as a card: its newest videos side by side (or its folder, empty), how many, its name, when it changed. */
function ProjectCard({ x, list, onPick, product, accent, still, onOpenProject, onDeleteProject, onRenameProject }: Props & { x: Project; list: BoardFrame[]; onPick: () => void }) {
  const [naming, setNaming] = useState(false)
  const shown = videoOrder(list, { by: "date", order: "desc" }).slice(0, 4)
  return (
    <div className="hm-card">
      <button type="button" className="hm-thumb hm-folder" onClick={onPick} aria-label={`Open ${x.name}`}>
        {shown.length ? (
          <span className="hm-mosaic" data-n={shown.length}>
            {shown.map((f) => (
              <span key={f.id} className="hm-cell">
                <span className="hm-film" style={cover(ratioOf(f.comp.size))}>
                  <CompPoster bare comp={f.comp} product={product} accent={accent} still={still} />
                </span>
              </span>
            ))}
          </span>
        ) : (
          <span className="hm-folder-empty" aria-hidden>
            <Folder size={26} />
          </span>
        )}
        <span className="hm-badge">
          <FilmSlate size={12} aria-hidden />
          {list.length} {list.length === 1 ? "video" : "videos"}
        </span>
      </button>
      <ProjectMore id={x.id} name={x.name} onOpen={() => onOpenProject(x.id)} onDelete={() => onDeleteProject(x.id)} onRename={() => setNaming(true)} floating />
      <div className="hm-meta">
        {naming ? <NameField name={x.name} label="The project's name" onRename={(n) => onRenameProject(x.id, n)} onDone={() => setNaming(false)} /> : <span className="hm-name">{x.name}</span>}
        <span className="hm-sub">Edited {ago(changed(x, list))}</span>
      </div>
    </div>
  )
}

/** a project's ⋯: its canvas, rename, delete (its videos go to Drafts) */
function ProjectMore({ id, name, onOpen, onDelete, onRename, floating }: { id: string; name: string; onOpen: () => void; onDelete: () => void; onRename?: () => void; floating?: boolean }) {
  const pop = `hm-pmore-${id}${floating ? "" : "-h"}`
  const item = (label: string, run: () => void, tone?: string) => (
    <button
      type="button"
      className="pick-opt"
      style={tone ? { color: tone } : undefined}
      onClick={(e) => {
        closePopover(e.currentTarget)
        run()
      }}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  )
  return (
    <>
      <button type="button" className={floating ? "hm-more" : "hm-line-btn hm-line-icon"} popoverTarget={pop} aria-label={`More for ${name}`} onClick={(e) => e.stopPropagation()}>
        <DotsThree size={16} aria-hidden />
      </button>
      <Popover id={pop} align="end" label={name}>
        <div className="w-[200px] p-1.5">
          {item("Open canvas", onOpen)}
          {onRename && item("Rename", onRename)}
          <div className="mx-2 my-1 border-t" />
          {item("Delete project", onDelete, "var(--red-11)")}
        </div>
      </Popover>
    </>
  )
}

/** a project's name as its page's title: click to type a new one */
function ProjectName({ name, onRename }: { name: string; onRename: (n: string) => void }) {
  const [naming, setNaming] = useState(false)
  return naming ? (
    <NameField name={name} label="The project's name" big onRename={onRename} onDone={() => setNaming(false)} />
  ) : (
    <button type="button" className="hm-title-btn" onClick={() => setNaming(true)} title="Rename">
      {name}
    </button>
  )
}

/* ---------------- search ---------------- */

function Search({ q, onProject, ...p }: Cards & { q: string; onProject: (id: string) => void }) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const has = (s: string) => words.every((w) => s.toLowerCase().includes(w))
  const videos = videoOrder(
    p.videos.filter((f) => has(`${f.name} ${p.where(f)}`)),
    { by: "date", order: "desc" },
  )
  const projects = p.projects.filter((x) => has(x.name))
  const templates = TEMPLATES.filter((t) => t.category && has(`${t.name} ${t.hint}`))
  const [open, setOpen] = useState<Template | null>(null)
  return (
    <section aria-label="Search">
      <header className="hm-head">
        <h1 className="hm-title">“{q.trim()}”</h1>
        <span className="hm-count">{videos.length + projects.length + templates.length}</span>
      </header>
      {!videos.length && !projects.length && !templates.length && <p className="hm-none">Nothing called “{q.trim()}”.</p>}
      {projects.length > 0 && (
        <section className="hm-sec" aria-label="Projects">
          <div className="hm-sec-h">
            <h2>Projects</h2>
          </div>
          <ul className="hm-grid">
            {projects.map((x, i) => (
              <li key={x.id} style={{ "--i": i } as CSSProperties}>
                <ProjectCard {...p} x={x} list={p.videos.filter((f) => f.project === x.id)} onPick={() => onProject(x.id)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {videos.length > 0 && (
        <section className="hm-sec" aria-label="Videos">
          <div className="hm-sec-h">
            <h2>Videos</h2>
          </div>
          <ul className="hm-grid">
            {videos.map((f, i) => (
              <li key={f.id} style={{ "--i": i } as CSSProperties}>
                <VideoCard f={f} badge {...p} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {templates.length > 0 && (
        <section className="hm-sec" aria-label="Templates">
          <div className="hm-sec-h">
            <h2>Templates</h2>
          </div>
          <ul className="hm-tgrid">
            {templates.map((t, i) => {
              const size = t.size ?? madeOf(t, p.product, p.accent).c?.size ?? "16x9"
              return (
                <li key={t.id} style={{ "--ar": ratioOf(size), "--i": i } as CSSProperties}>
                  <button type="button" className="hm-tcard" onClick={() => setOpen(t)} aria-label={`${t.name}: preview it`}>
                    <Clip id={t.id} size={size} own offset={(i * 2.6) % 11} fallback={<FilmPoster bare t={t} product={p.product} accent={p.accent} />} />
                    <span className="hm-tcard-l">
                      <b>{t.name}</b>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <TemplatePreview t={open} product={p.product} accent={p.accent} onClose={() => setOpen(null)} onUse={(t) => (setOpen(null), p.onUse(t, null))} />
    </section>
  )
}

/* ---------------- a template's video ---------------- */

/** A template's video, looping: it plays while it's on screen and rests off it, a still first and under reduced
    motion. A template with no preview yet is drawn as its poster. `own`: the box is the video's own shape, so it
    fills it; otherwise a square or upright one stands on a soft copy of itself. */
export function Clip({ id, size, fallback, playing = true, video, onTime, offset = 0, own }: { id: string; size: string; fallback: React.ReactNode; playing?: boolean; video?: React.RefObject<HTMLVideoElement | null>; onTime?: (f: number) => void; /** seconds in to start from: a row of them each at its own moment, never all on the same frame */ offset?: number; own?: boolean }) {
  const mine = useRef<HTMLVideoElement>(null)
  const ref = video ?? mine
  const [failed, setFailed] = useState(false)
  const fills = own || ratioOf(size) >= 1.6
  useEffect(() => {
    const v = ref.current
    if (!v || failed) return
    if (!playing || reduced()) {
      v.pause()
      return
    }
    // the ones you can see play (a third of it in view at least); the rest rest, so a page of them decodes only what's
    // on screen
    const io = new IntersectionObserver(([e]) => (e.intersectionRatio >= 0.34 ? void v.play().catch(() => {}) : v.pause()), { threshold: [0, 0.34, 0.67] })
    io.observe(v)
    return () => io.disconnect()
  }, [failed, playing, ref])
  useEffect(() => {
    const v = ref.current
    if (!v || !onTime) return
    let raf = 0
    const tick = () => {
      if (v.duration) onTime(v.currentTime / v.duration)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [onTime, ref])
  if (failed) return <>{fallback}</>
  return (
    <span className="clip">
      {!fills && <img src={`/previews/${id}.jpg`} alt="" aria-hidden className="clip-blur" />}
      <video ref={ref} src={`/previews/${id}.mp4`} poster={`/previews/${id}.jpg`} muted loop playsInline preload="metadata" onError={() => setFailed(true)} onLoadedMetadata={(e) => offset && (e.currentTarget.currentTime = offset % Math.max(1, e.currentTarget.duration))} className={fills ? "clip-cover" : "clip-contain"} />
    </span>
  )
}

/** A template opened big: its video with its controls, what it is in one line, its shape and length, and the one
    button that makes it yours. */
function TemplatePreview({ t, product, accent, onClose, onUse }: { t: Template | null; product: string; accent?: string; onClose: () => void; onUse: (t: Template) => void }) {
  // the last one shown stays drawn while the dialog fades out
  const last = useRef<Template | null>(null)
  if (t) last.current = t
  const shown = last.current
  const facts = useMemo(() => {
    if (!shown) return null
    const c = madeOf(shown, product, accent).c
    return { size: shown.size ?? c?.size ?? "16x9", seconds: c ? total(c) : 0, scenes: c?.scenes.length ?? shown.scenes }
  }, [shown, product, accent])
  const video = useRef<HTMLVideoElement>(null)
  const [paused, setPaused] = useState(false)
  const [f, setF] = useState(0)
  useEffect(() => setPaused(false), [t])
  const toggle = () => {
    const v = video.current
    if (!v) return
    if (v.paused) void v.play().catch(() => {})
    else v.pause()
    setPaused(!paused)
  }
  return (
    <Dialog open={!!t} onClose={onClose} label={shown ? `${shown.name}, a template` : "A template"} className="modal preview">
      {shown && facts && (
        <div className="pv">
          <div className="pv-media">
            <div className="pv-frame" style={{ "--ar": ratioOf(facts.size) } as CSSProperties}>
              <Clip key={shown.id} id={shown.id} size={facts.size} own playing={!!t && !paused} video={video} onTime={setF} fallback={<FilmPoster bare t={shown} product={product} accent={accent} />} />
            </div>
            <div className="pv-bar">
              <button type="button" aria-label={paused ? "Play" : "Pause"} onClick={toggle} className="pv-btn">
                {paused ? <Play size={15} weight="fill" /> : <Pause size={15} weight="fill" />}
              </button>
              <span
                role="slider"
                tabIndex={0}
                aria-label="Where in the preview"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(f * 100)}
                className="pv-track"
                onPointerDown={(e) => {
                  const v = video.current
                  if (!v?.duration) return
                  const r = e.currentTarget.getBoundingClientRect()
                  v.currentTime = ((e.clientX - r.left) / r.width) * v.duration
                }}
                onKeyDown={(e) => {
                  const v = video.current
                  if (!v?.duration || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return
                  e.preventDefault()
                  v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + (e.key === "ArrowLeft" ? -1 : 1)))
                }}
              >
                <span style={{ width: `${f * 100}%` }} />
              </span>
              <span className="pv-time tabular-nums">{clock((video.current?.duration ?? 0) * f)}</span>
              <button type="button" aria-label="Full screen" onClick={() => void video.current?.requestFullscreen?.()} className="pv-btn">
                <CornersOut size={16} />
              </button>
            </div>
          </div>
          <div className="pv-side">
            <div className="flex items-start gap-3">
              <h2 className="pv-title">{shown.name}</h2>
              <button type="button" aria-label="Close" onClick={onClose} className="side-icon -mr-1.5 -mt-0.5">
                <X size={17} />
              </button>
            </div>
            <p className="mt-2 text-body leading-[1.55] text-fg-2">{gist(shown.hint)}</p>
            <dl className="pv-facts">
              <div>
                <dt>Shape</dt>
                <dd>
                  {SHAPE_NAME[facts.size] ?? facts.size} · {ratioName(facts.size)}
                </dd>
              </div>
              <div>
                <dt>Length</dt>
                <dd className="tabular-nums">
                  {clock(facts.seconds)} · {facts.scenes} {facts.scenes === 1 ? "scene" : "scenes"}
                </dd>
              </div>
            </dl>
            <button type="button" onClick={() => onUse(shown)} className="btn-bright mt-auto h-10 w-full justify-center text-ui">
              Use this template
              <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
