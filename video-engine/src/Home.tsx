// Home: pick a template to remix, or pick up your work. Two places on one page, named as words at its top:
//   Templates      every film the engine makes from your product, by kind, each drawn as its poster with its name and
//                  a line under it; a search, the kind (made by the generator, or cut from real ads) and the size narrow
//                  them. A poster opens the film in the Studio, made from your product.
//   Your projects  the film in the Studio, the canvas, your product, what's waiting for your verdict, links you shared.
// Nothing else is on the page: no greeting, no hero, no guide. Every piece says what's true while it loads and when its
// source is down, with the step that helps.
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { ChatCircle, MagnifyingGlass, UploadSimple, X } from "@phosphor-icons/react"
import { CATEGORIES } from "./refs"
import { TEMPLATES, total, type Comp, type Template } from "./studio/comp"
import { SIZES } from "./studio/config"
import { DocSketch } from "./canvas/CreateDialog"
import { loadDoc } from "./canvas/Canvas"
import type { Screened } from "./studio/NewFilms"
import { CompPoster, FilmPoster, ScriptPoster, madeOf } from "./FilmPoster"
import type { ProductKit } from "./studio/product"
import { Problem, Skeleton } from "./States"

type Props = {
  /** the product everything is made from: the open component's brand, or its name */
  product: string
  anim: string
  dark: boolean
  accent?: string
  /** the film in the Studio */
  film: Comp
  lab: { films: number; ideas: number } | null
  /** on this machine, with the engine's server: your product, what's waiting for you, your links */
  labOn: boolean
  onStudio: () => void
  onCanvas: () => void
  onFilm: (t: Template) => void
  onProduct: () => void
  onReview: () => void
}

/** A fetch from the engine's own server, with its three states: loading (undefined), done, or failed. */
function useServer<T>(path: string | null, deps: unknown[] = []) {
  const [state, setState] = useState<{ data?: T; error?: unknown; at: number }>({ at: 0 })
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!path) return
    let on = true
    setState((s) => ({ ...s, error: undefined }))
    fetch(path)
      .then(async (r) => {
        // a static host answers these with a page, not JSON: no server here
        const j = await r.json().catch(() => undefined)
        if (!r.ok || j === undefined) throw new Error((j as { error?: string } | undefined)?.error ?? (r.ok ? "The engine's server isn't running here" : `The engine's server said ${r.status}`))
        return j as T
      })
      .then(
        (data) => on && setState({ data, at: Date.now() }),
        (error) => on && setState({ error, at: Date.now() }),
      )
    return () => {
      on = false
    }
  }, [path, n, ...deps]) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, loading: !!path && !state.data && !state.error, retry: () => setN((x) => x + 1) }
}

const remembered = <T extends string>(k: string, fallback: T): T => {
  try {
    return (localStorage.getItem("anim-engine:" + k) as T | null) ?? fallback
  } catch {
    return fallback
  }
}
const remember = (k: string, v: string) => {
  try {
    localStorage.setItem("anim-engine:" + k, v)
  } catch {
    /* private mode: it just isn't remembered */
  }
}

type Place = "templates" | "projects"

export function Home(p: Props) {
  const [place, setPlaceState] = useState<Place>(() => remembered<Place>("home", "templates"))
  const setPlace = (v: Place) => {
    setPlaceState(v)
    remember("home", v)
  }
  const places: { value: Place; label: string }[] = [
    { value: "templates", label: "Templates" },
    { value: "projects", label: "Your projects" },
  ]
  return (
    <main aria-label="Home" className="page-ground scroll-thin min-w-0 flex-1 overflow-y-auto">
      <div className="dash">
        <div role="tablist" aria-label="Home" className="words words-lg">
          {places.map((o) => (
            <button key={o.value} type="button" role="tab" aria-selected={place === o.value} tabIndex={place === o.value ? 0 : -1} onClick={() => setPlace(o.value)} className="word">
              {o.label}
            </button>
          ))}
        </div>
        <div className="mt-7">{place === "templates" ? <Templates {...p} /> : <Projects {...p} />}</div>
      </div>
    </main>
  )
}

/* ---------------- templates: pick one to remix ---------------- */

type Kind = "all" | "generated" | "classic"
type Size = string
const KIND_WORDS: { value: Kind; label: string; hint: string }[] = [
  { value: "all", label: "All", hint: "Every template" },
  { value: "generated", label: "Generated", hint: "Made scene by scene by the engine and held to its gates" },
  { value: "classic", label: "From real ads", hint: "Cut from launch films that ran" },
]

/** the shelves: the generator's two first, then the kinds of film the classic templates are cut from */
function shelvesOf(all: Template[]) {
  const out: { id: string; name: string; hint: string; list: Template[] }[] = [
    { id: "motion", name: "Motion styles", hint: "One story told in each measured style", list: all.filter((t) => t.group === "motion") },
    { id: "engine", name: "Engines", hint: "Dither, cartoon, panels, geometry, embeds", list: all.filter((t) => t.group === "engine") },
    ...CATEGORIES.film.map((c) => ({ id: c.id, name: c.name, hint: c.hint, list: all.filter((t) => !t.group && t.category === c.id) })),
  ]
  return out.filter((s) => s.list.length)
}

function Templates(p: Props) {
  const [q, setQ] = useState("")
  const [kind, setKind] = useState<Kind>("all")
  const [size, setSize] = useState<Size>("any")
  // a shelf opened up into a grid ("See all"); a search or a filter shows every shelf as a grid
  const [open, setOpen] = useState<string | null>(null)
  const all = useMemo(() => TEMPLATES.filter((t) => t.category), [])
  // the size a template's film takes, from the film itself (made once and kept with its poster)
  const sizeOf = (t: Template) => t.size ?? madeOf(t, p.product, p.accent).c?.size ?? "16x9"
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const fits = (t: Template) =>
    (kind === "all" || (kind === "generated") === !!t.group) &&
    (size === "any" || sizeOf(t) === size) &&
    words.every((w) => `${t.name} ${t.hint} ${CATEGORIES.film.find((c) => c.id === t.category)?.name ?? ""}`.toLowerCase().includes(w))
  const shelves = shelvesOf(all.filter(fits))
  // the sizes the templates come in, as the film sizes name them
  const sizeWords = useMemo(() => {
    const have = new Set(all.map(sizeOf))
    return [{ value: "any", label: "Any size" }, ...SIZES.filter((z) => have.has(z.id)).map((z) => ({ value: z.id, label: z.name }))]
  }, [all, p.product, p.accent]) // eslint-disable-line react-hooks/exhaustive-deps
  const narrowed = words.length > 0 || kind !== "all" || size !== "any"
  const shown = open ? shelves.filter((s) => s.id === open) : shelves
  const count = shelves.reduce((n, s) => n + s.list.length, 0)
  const poster = (t: Template) => (
    <Poster
      key={t.id}
      onClick={() => p.onFilm(t)}
      title={t.name}
      meta={t.hint}
      shot={<FilmPoster bare t={t} product={p.product} accent={p.accent} />}
    />
  )
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h1 className="dash-title">Pick a template to remix</h1>
          <p className="dash-sub">
            Made from <span className="text-fg-2">{p.product}</span>'s words, screens and brand.
          </p>
        </div>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="search w-full max-w-[340px]">
          <MagnifyingGlass size={15} aria-hidden />
          <input type="search" value={q} onChange={(e) => (setQ(e.target.value), setOpen(null))} placeholder="Search templates" aria-label="Search templates" />
          {q && (
            <button type="button" aria-label="Clear the search" onClick={() => setQ("")} className="grid h-5 w-5 place-items-center rounded text-fg-3 hover:text-fg">
              <X size={12} weight="bold" aria-hidden />
            </button>
          )}
        </label>
        <Words label="Kind of template" value={kind} onChange={(v) => (setKind(v), setOpen(null))} options={KIND_WORDS} />
        <Words label="Size" value={size} onChange={(v) => (setSize(v), setOpen(null))} options={sizeWords} />
      </div>

      <div className="mt-9">
        {open && (
          <button type="button" onClick={() => setOpen(null)} className="dash-more mb-5">
            ← Every kind
          </button>
        )}
        {!count && (
          <div className="rounded-xl bg-subtle px-6 py-10 text-center">
            <p className="text-ui font-medium">No templates match</p>
            <p className="mt-1 text-body text-fg-3">Try fewer words, or another size.</p>
            <button type="button" onClick={() => (setQ(""), setKind("all"), setSize("any"))} className="dash-more mt-3">
              Show every template
            </button>
          </div>
        )}
        {shown.map((s) => (
          <section key={s.id} aria-label={s.name} className="dash-section">
            <div className="dash-head">
              <h2>
                {s.name}
                <span className="n">{s.list.length}</span>
                <span className="ml-3 hidden text-body font-normal text-fg-3 md:inline">{s.hint}</span>
              </h2>
              {!open && !narrowed && s.list.length > 4 && (
                <button type="button" onClick={() => setOpen(s.id)} className="dash-more shrink-0">
                  See all
                </button>
              )}
            </div>
            {open || narrowed ? <ul className="poster-grid">{s.list.map(poster)}</ul> : <ul className="shelf">{s.list.map(poster)}</ul>}
          </section>
        ))}
      </div>
    </>
  )
}

/** A choice of a few, as words: the pick in ink with a short line under it. Arrow keys move. */
function Words<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; hint?: string }[]; label: string }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="words"
      onKeyDown={(e) => {
        const i = options.findIndex((o) => o.value === value)
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0
        if (!d) return
        e.preventDefault()
        const next = options[(i + d + options.length) % options.length]
        onChange(next.value)
        ;(e.currentTarget.querySelector(`[data-v="${next.value}"]`) as HTMLElement | null)?.focus()
      }}
    >
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" data-v={o.value} aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} title={o.hint} onClick={() => onChange(o.value)} className="word">
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A poster: the work itself, its name and a line under it. One button; it opens the thing. */
function Poster({ onClick, shot, title, meta, tag }: { onClick: () => void; shot: ReactNode; title: string; meta?: ReactNode; tag?: string }) {
  return (
    <li className="min-w-0">
      <button type="button" onClick={onClick} className="poster">
        <span className="poster-shot">
          {shot}
          {tag && <span className="poster-tag">{tag}</span>}
        </span>
        <span className="poster-name">{title}</span>
        {meta && <span className="poster-meta">{meta}</span>}
      </button>
    </li>
  )
}

/* ---------------- your projects ---------------- */

function Projects(p: Props) {
  const doc = useMemo(() => loadDoc(), [])
  const scenes = p.film.scenes.length
  return (
    <>
      <header>
        <h1 className="dash-title">Your projects</h1>
        <p className="dash-sub">The film in the Studio, the canvas, and your product, as you left them.</p>
      </header>
      <section aria-label="Open" className="dash-section mt-8">
        <ul className="poster-grid">
          <Poster onClick={p.onStudio} title={`${p.product}, your film`} meta={`${scenes} ${scenes === 1 ? "scene" : "scenes"} · ${total(p.film).toFixed(1)} s · ${p.film.size.replace("x", ":")}`} tag="Film" shot={<CompPoster bare comp={p.film} product={p.product} accent={p.accent} still={p.anim} />} />
          {doc && (
            <Poster
              onClick={p.onCanvas}
              title={doc.name ? `${doc.name}, your canvas` : "Your canvas"}
              meta={`${doc.layers.length} ${doc.layers.length === 1 ? "layer" : "layers"} · ${doc.frame.w} × ${doc.frame.h}`}
              tag="Creative"
              shot={
                <span className="grid aspect-video place-items-center bg-white p-4">
                  <DocSketch doc={doc} className="max-h-full w-full" />
                </span>
              }
            />
          )}
          {p.labOn && <ProductPoster {...p} />}
        </ul>
      </section>
      {p.labOn && <Waiting {...p} />}
      {p.labOn && <Shared />}
    </>
  )
}

/** Your product as the engine knows it: its first screen, its name, its colour. */
function ProductPoster(p: Props) {
  type Row = { id: string; name: string }
  const rows = useServer<Row[]>("/__kit/list")
  const want = remembered<string>("kit", "")
  const id = rows.data ? (rows.data.find((r) => r.id === want) ?? rows.data[0])?.id : undefined
  const kit = useServer<ProductKit>(id ? `/__kit/get?id=${id}` : null)
  const shot = (kit.data?.files ?? []).find((f) => f.type.startsWith("image/") && f.kind !== "logo")
  if (rows.loading || kit.loading)
    return (
      <li className="min-w-0">
        <Skeleton className="aspect-video w-full !rounded-xl" />
        <Skeleton className="mt-3 h-4 w-2/5" />
      </li>
    )
  const error = rows.error ?? kit.error
  if (error)
    return (
      <li className="flex min-w-0 items-center rounded-xl bg-subtle p-5">
        <Problem compact error={error} onRetry={() => (rows.retry(), kit.retry())} className="w-full" />
      </li>
    )
  if (!kit.data)
    return (
      <Poster
        onClick={p.onProduct}
        title="Add your product"
        meta="Its screens, its logo and its words, once for every film."
        shot={
          <span className="grid aspect-video place-items-center text-fg-3">
            <span className="flex items-center gap-2 text-body">
              <UploadSimple size={16} aria-hidden />
              Drop your screens
            </span>
          </span>
        }
      />
    )
  return (
    <Poster
      onClick={p.onProduct}
      title={kit.data.words.name || kit.data.name}
      meta={kit.data.understanding?.kind ?? kit.data.words.tagline ?? "Your product"}
      tag="Product"
      shot={
        shot ? (
          <span className="relative block aspect-video">
            <img src={shot.url} alt={shot.shows ?? shot.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top" />
          </span>
        ) : (
          <span className="grid aspect-video place-items-center text-fg-3">
            <span className="flex items-center gap-2 text-body">
              <UploadSimple size={16} aria-hidden />
              No screens yet
            </span>
          </span>
        )
      }
    />
  )
}

/** Films the engine made for you to judge (only when there are some): keep or pass in the review. */
function Waiting(p: Props) {
  const s = useServer<Screened[]>("/__lab/screening")
  const list = (s.data ?? []).filter((f) => f.status === "waiting")
  if (!list.length) return null
  return (
    <section aria-label="Waiting for your verdict" className="dash-section">
      <div className="dash-head">
        <h2>
          Waiting for your verdict<span className="n">{list.length}</span>
        </h2>
        <button type="button" onClick={p.onReview} className="dash-more shrink-0">
          Review them
        </button>
      </div>
      <ul className="shelf">
        {list.slice(0, 8).map((f) => (
          <Poster key={f.id} onClick={p.onReview} title={f.script.name} meta="Keep it or pass, and say why: the next batch follows." shot={<ScriptPoster bare script={f.script} product={p.product} accent={p.accent} />} />
        ))}
      </ul>
    </section>
  )
}

/** Films you shared for review, with their open notes (only once there are some: an export's panel makes them). */
function Shared() {
  type Row = { id: string; name: string; at: string; comments: number; open: number }
  const s = useServer<Row[]>("/__review/list")
  const list = s.data ?? []
  if (!list.length) return null
  return (
    <section aria-label="Shared for review" className="dash-section">
      <div className="dash-head">
        <h2>
          Shared for review<span className="n">{list.length}</span>
        </h2>
      </div>
      <ul className="grid gap-1 md:grid-cols-2 xl:grid-cols-3">
        {list.slice(0, 9).map((r) => (
          <li key={r.id}>
            <a href={`/review.html#${r.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors duration-100 hover:bg-hover">
              <ChatCircle size={17} aria-hidden className="shrink-0 text-fg-3" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-medium">{r.name}</span>
                <span className="block truncate text-caption text-fg-3">
                  {r.comments ? `${r.comments} ${r.comments === 1 ? "note" : "notes"}${r.open ? ` · ${r.open} open` : " · all done"}` : "No notes yet"} · {ago(r.at)}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
function ago(iso: string) {
  const s = (new Date(iso).getTime() - Date.now()) / 1000
  const [n, unit] = Math.abs(s) < 3600 ? [s / 60, "minute"] : Math.abs(s) < 86400 ? [s / 3600, "hour"] : [s / 86400, "day"]
  return rtf.format(Math.round(n), unit as Intl.RelativeTimeFormatUnit)
}
