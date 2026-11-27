// Home: your video first, playing, with the one button that opens it again; then the templates, each its own video
// looping in its own shape (public/previews, made by `npm run previews`), with nothing written under it. Pointing at
// one shows its name and the hand that says it opens; a click opens it big, with what it is and the one button that
// uses it. One bar over the templates: the search on the left, the type and the shape as two menus on the right. Each
// type is a row under its heading that scrolls sideways (its arrows, a swipe or a trackpad), a hairline between rows.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowRight, CaretDown, CaretLeft, CaretRight, Check, CornersOut, MagnifyingGlass, Pause, Play, X } from "./icons"
import { CATEGORIES } from "./refs"
import { TEMPLATES, total, type Comp, type Template } from "./studio/comp"
import { SIZES } from "./studio/config"
import { CompPoster, FilmPoster, madeOf } from "./FilmPoster"
import { Dialog, Popover, closePopover } from "./ui"

type Props = {
  /** the product every template is made from: its name */
  product: string
  accent?: string
  /** the video in the editor */
  film: Comp
  /** the video in the editor as the web player plays it (play.html), once it's made; nothing yet, its poster */
  live?: string
  /** the product's own still (a library id), for a video of devices with no titles yet */
  still: string
  /** a video has been started here before: Home offers to pick it up */
  made: boolean
  /** the open video's name on the canvas */
  name?: string
  /** how many videos are on the canvas */
  videos?: number
  onContinue: () => void
  /** the canvas, with every video on it */
  onCanvas?: () => void
  /** a template made into a new video on the canvas */
  onUse: (t: Template) => void
}

/** The types of video, as the filter names them: the generator's two families first, then the kinds of film. */
const TYPES: { id: string; name: string; of: (t: Template) => boolean }[] = [
  { id: "motion", name: "Motion styles", of: (t) => t.group === "motion" },
  { id: "engine", name: "Generative", of: (t) => t.group === "engine" },
  ...CATEGORIES.film.map((c) => ({ id: c.id, name: c.name, of: (t: Template) => !t.group && t.category === c.id })),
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

/** What a template is, in one short line: its first sentence, cut at its first colon or semicolon when it runs on. */
const gist = (hint: string) => {
  let s = hint.split(/(?<=\.)\s/)[0].trim()
  if (s.length > 90) s = s.split(/[:;]|\s—\s/)[0].trim()
  return /[.!?]$/.test(s) ? s : `${s}.`
}

export function Home(p: Props) {
  const all = useMemo(() => {
    const list = TEMPLATES.filter((t) => t.category)
    // in the order the filter lists the types
    return TYPES.flatMap((k) => list.filter(k.of))
  }, [])
  // what each template makes from this product: its shape and its length (made once, kept with its poster)
  const facts = useMemo(() => {
    const out = new Map<string, { size: string; seconds: number; scenes: number }>()
    for (const t of all) {
      const c = madeOf(t, p.product, p.accent).c
      out.set(t.id, { size: t.size ?? c?.size ?? "16x9", seconds: c ? total(c) : 0, scenes: c?.scenes.length ?? t.scenes })
    }
    return out
  }, [all, p.product, p.accent])
  const [q, setQ] = useState("")
  const [type, setType] = useState("all")
  const [shape, setShape] = useState("any")
  const [open, setOpen] = useState<Template | null>(null)
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const typeOf = (t: Template) => TYPES.find((k) => k.of(t))
  const matches = (t: Template, ignore?: "type" | "shape") =>
    (ignore === "type" || type === "all" || typeOf(t)?.id === type) &&
    (ignore === "shape" || shape === "any" || facts.get(t.id)?.size === shape) &&
    words.every((w) => `${t.name} ${t.hint} ${typeOf(t)?.name ?? ""}`.toLowerCase().includes(w))
  const shown = all.filter((t) => matches(t))
  const narrowed = words.length > 0 || type !== "all" || shape !== "any"
  const reset = () => (setQ(""), setType("all"), setShape("any"))
  // each menu lists what's there with the other filters as they are, and how many of each
  const types = [{ id: "all", name: "All types", n: all.filter((t) => matches(t, "type")).length }, ...TYPES.map((k) => ({ id: k.id, name: k.name, n: all.filter((t) => k.of(t) && matches(t, "type")).length })).filter((k) => k.n || k.id === type)]
  const sizes = [...new Set(all.map((t) => facts.get(t.id)!.size))].sort((x, y) => ratioOf(y) - ratioOf(x))
  const shapes = [{ id: "any", name: "Any shape", n: all.filter((t) => matches(t, "shape")).length }, ...sizes.map((z) => ({ id: z, name: `${SHAPE_NAME[z] ?? z} · ${ratioName(z)}`, n: all.filter((t) => facts.get(t.id)?.size === z && matches(t, "shape")).length }))]
  // a row for each type; one type picked, its templates alone
  const groups = TYPES.map((k) => ({ ...k, list: shown.filter(k.of) })).filter((g) => g.list.length)
  let n = 0

  return (
    <main aria-label="Home" className="page-ground scroll-thin min-w-0 flex-1 overflow-y-auto">
      <div className="home">
        {p.made && <Resume film={p.film} live={p.live} product={p.name ?? p.product} accent={p.accent} still={p.still} videos={p.videos ?? 1} onContinue={p.onContinue} onCanvas={p.onCanvas} />}

        <header className={p.made ? "home-head home-head-after" : "home-head"}>
          <h1 className="dash-title">Templates</h1>
          <p className="dash-sub">
            Each one is made from <span className="text-fg-2">{p.product}</span>'s screens, words and colours, and lands on your canvas as a video of its own.
          </p>
        </header>

        {/* the search on the left, the type and the shape as menus on the right */}
        <div className="tbar">
          <label className="search tsearch">
            <MagnifyingGlass size={16} aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" aria-label="Search templates" />
            {q && (
              <button type="button" aria-label="Clear the search" onClick={() => setQ("")} className="grid h-5 w-5 place-items-center rounded text-fg-3 hover:text-fg">
                <X size={13} aria-hidden />
              </button>
            )}
          </label>
          <span className="tbar-gap" />
          <Pick id="home-type" label="Type of video" value={type} options={types} onPick={setType} />
          {sizes.length > 1 && <Pick id="home-shape" label="Shape" value={shape} options={shapes} onPick={setShape} align="end" />}
        </div>

        {groups.length ? (
          groups.map((g) => (
            <Row key={g.id} title={g.name} count={g.list.length}>
              {g.list.map((t) => (
                <li key={t.id} style={{ "--ar": ratioOf(facts.get(t.id)!.size) } as CSSProperties}>
                  <TemplateCard t={t} size={facts.get(t.id)!.size} product={p.product} accent={p.accent} offset={(n++ * 2.6) % 11} onOpen={() => setOpen(t)} />
                </li>
              ))}
            </Row>
          ))
        ) : (
          <div className="tempty">
            <p className="text-ui font-medium">No templates match</p>
            <p className="mt-1 text-body text-fg-3">Try fewer words, or another type or shape.</p>
            <button type="button" onClick={reset} className="dash-more mt-3">
              Show every template
            </button>
          </div>
        )}
        {narrowed && groups.length > 0 && (
          <button type="button" onClick={reset} className="dash-more mt-10">
            Show every template
          </button>
        )}
      </div>

      <TemplatePreview t={open} facts={open ? facts.get(open.id)! : null} product={p.product} accent={p.accent} onClose={() => setOpen(null)} onUse={(t) => (setOpen(null), p.onUse(t))} />
    </main>
  )
}

/** A filter as a menu: its pick on a quiet fill and a caret; open, each choice with how many it leaves, the pick
    ticked. */
function Pick({ id, label, value, options, onPick, align = "start" }: { id: string; label: string; value: string; options: { id: string; name: string; n: number }[]; onPick: (v: string) => void; align?: "start" | "end" }) {
  const on = options.find((o) => o.id === value) ?? options[0]
  return (
    <>
      <button type="button" popoverTarget={id} aria-label={`${label}: ${on.name}`} className={`pick ${value !== options[0].id ? "on" : ""}`}>
        <span className="truncate">{on.name}</span>
        <CaretDown size={14} aria-hidden />
      </button>
      <Popover id={id} align={align} label={label}>
        <div role="menu" aria-label={label} className="w-[248px] p-1.5">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="menuitemradio"
              aria-checked={o.id === value}
              onClick={() => {
                onPick(o.id)
                closePopover(document.getElementById(id))
              }}
              className="pick-opt"
            >
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
              <span className="pick-n">{o.n}</span>
              <span className="grid w-4 place-items-center">{o.id === value && <Check size={15} aria-hidden />}</span>
            </button>
          ))}
        </div>
      </Popover>
    </>
  )
}

/** A type of template: its heading and how many, two arrows, and its templates in a row that scrolls sideways (each
    stop at a card's edge), a hairline above it from the row before. */
function Row({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })
  useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const read = () =>
      setEnds((e) => {
        const start = el.scrollLeft <= 2
        const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
        return e.start === start && e.end === end ? e : { start, end }
      })
    read()
    el.addEventListener("scroll", read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => (el.removeEventListener("scroll", read), ro.disconnect())
  }, [count])
  const by = (d: number) => {
    const el = track.current
    if (!el) return
    el.scrollBy({ left: d * Math.max(240, el.clientWidth * 0.8), behavior: reduced() ? "auto" : "smooth" })
  }
  return (
    <section aria-label={title} className="trow">
      <div className="trow-head">
        <h2>
          {title}
          <span className="n">{count}</span>
        </h2>
        {!(ends.start && ends.end) && (
          <div className="trow-nav">
            <button type="button" aria-label={`Back through ${title}`} disabled={ends.start} onClick={() => by(-1)} className="trow-arrow">
              <CaretLeft size={16} aria-hidden />
            </button>
            <button type="button" aria-label={`More ${title}`} disabled={ends.end} onClick={() => by(1)} className="trow-arrow">
              <CaretRight size={16} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <ul ref={track} className="trow-track">
        {children}
      </ul>
    </section>
  )
}

/** Your video, to pick up where you left it: its poster, and pointed at, the video itself playing in the web player
    (the export's own renderer: a whole film drawn live, so it only runs while you look at it), beside its name, its
    length and shape, and the one button that opens it. */
function Resume({ film, live, product, accent, still, videos, onContinue, onCanvas }: { film: Comp; live?: string; product: string; accent?: string; still: string; videos: number; onContinue: () => void; onCanvas?: () => void }) {
  const [ready, setReady] = useState<string | null>(null)
  const [hot, setHot] = useState(false)
  const scenes = film.scenes.length
  const size = film.size
  const play = !!live && hot && !reduced()
  return (
    <section aria-label="Your video" className="resume">
      <button
        type="button"
        onClick={onContinue}
        onPointerEnter={() => setHot(true)}
        onPointerLeave={() => (setHot(false), setReady(null))}
        onFocus={() => setHot(true)}
        onBlur={() => (setHot(false), setReady(null))}
        aria-label={`Open ${product}'s video in the editor`}
        className="resume-shot"
        style={{ "--ar": ratioOf(size) } as CSSProperties}
      >
        <CompPoster bare comp={film} product={product} accent={accent} still={still} />
        {play && <iframe key={live} src={live} title={`${product}'s video, playing`} tabIndex={-1} aria-hidden onLoad={() => setTimeout(() => setReady(live!), 700)} data-ready={ready === live || undefined} />}
        {!(play && ready === live) && (
          <span aria-hidden className="resume-play">
            <Play size={13} weight="fill" />
            {clock(total(film))}
          </span>
        )}
      </button>
      <div className="min-w-0">
        <p className="resume-kicker">Continue editing</p>
        <h2 className="resume-title">{product}</h2>
        <p className="resume-meta">
          {scenes} {scenes === 1 ? "scene" : "scenes"} · {clock(total(film))} · {SHAPE_NAME[size] ?? "Custom"} {ratioName(size)}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onContinue} className="btn-bright h-10 px-4 text-ui">
            Open the editor
            <ArrowRight size={16} aria-hidden />
          </button>
          {onCanvas && (
            <button type="button" onClick={onCanvas} className="resume-canvas">
              {videos > 1 ? `All ${videos} videos on the canvas` : "Open the canvas"}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

/** A template's video, looping: it plays while it's on screen and rests off it, a still first and under reduced
    motion. A template with no preview yet is drawn as its poster. `own`: the box is the video's own shape, so it
    fills it; otherwise a square or upright one stands on a soft copy of itself. */
export function Clip({ id, size, fallback, playing = true, video, onTime, offset = 0, own }: { id: string; size: string; fallback: React.ReactNode; playing?: boolean; video?: React.RefObject<HTMLVideoElement | null>; onTime?: (f: number) => void; /** seconds in to start from: a row of them each at its own moment, never all on the same frame */ offset?: number; own?: boolean }) {
  const mine = useRef<HTMLVideoElement>(null)
  const ref = video ?? mine
  const [failed, setFailed] = useState(false)
  const cover = own || ratioOf(size) >= 1.6
  useEffect(() => {
    const v = ref.current
    if (!v || failed) return
    if (!playing || reduced()) {
      v.pause()
      return
    }
    // all of them play, all the time: the ones you can see (a third of it in view at least); the rest rest, so a page
    // of rows decodes only what's on screen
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
      {!cover && <img src={`/previews/${id}.jpg`} alt="" aria-hidden className="clip-blur" />}
      <video ref={ref} src={`/previews/${id}.mp4`} poster={`/previews/${id}.jpg`} muted loop playsInline preload="metadata" onError={() => setFailed(true)} onLoadedMetadata={(e) => offset && (e.currentTarget.currentTime = offset % Math.max(1, e.currentTarget.duration))} className={cover ? "clip-cover" : "clip-contain"} />
    </span>
  )
}

/** A template on Home: its video in its own shape, and nothing else. Pointed at, its name shows and the pointer says
    it opens. */
function TemplateCard({ t, size, product, accent, offset, onOpen }: { t: Template; size: string; product: string; accent?: string; offset?: number; onOpen: () => void }) {
  const [at, setAt] = useState<number | null>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  return (
    <button type="button" onClick={onOpen} onPointerEnter={() => setAt(0)} onPointerLeave={() => setAt(null)} aria-label={`${t.name}: preview it`} className="tcard">
      <Clip id={t.id} size={size} own video={video} offset={offset} fallback={<FilmPoster bare t={t} product={product} accent={accent} />} onTime={at === null ? undefined : (f) => bar.current?.style.setProperty("--f", String(f))} />
      <span aria-hidden className="tcard-name">
        {t.name}
      </span>
      <span aria-hidden className="tcard-bar">
        <span ref={bar} />
      </span>
    </button>
  )
}

/** A template opened big: its video with its controls, what it is in one line, its shape and length, and the one
    button that makes it yours. */
function TemplatePreview({ t, facts, product, accent, onClose, onUse }: { t: Template | null; facts: { size: string; seconds: number; scenes: number } | null; product: string; accent?: string; onClose: () => void; onUse: (t: Template) => void }) {
  // the last one shown stays drawn while the dialog fades out
  const last = useRef<{ t: Template; facts: NonNullable<typeof facts> } | null>(null)
  if (t && facts) last.current = { t, facts }
  const shown = last.current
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
    <Dialog open={!!t} onClose={onClose} label={shown ? `${shown.t.name}, a template` : "A template"} className="modal preview">
      {shown && (
        <div className="pv">
          <div className="pv-media">
            <div className="pv-frame" style={{ "--ar": ratioOf(shown.facts.size) } as CSSProperties}>
              <Clip key={shown.t.id} id={shown.t.id} size={shown.facts.size} own playing={!!t && !paused} video={video} onTime={setF} fallback={<FilmPoster bare t={shown.t} product={product} accent={accent} />} />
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
              <h2 className="pv-title">{shown.t.name}</h2>
              <button type="button" aria-label="Close" onClick={onClose} className="side-icon -mr-1.5 -mt-0.5">
                <X size={17} />
              </button>
            </div>
            <p className="mt-2 text-body leading-[1.55] text-fg-2">{gist(shown.t.hint)}</p>
            <dl className="pv-facts">
              <div>
                <dt>Shape</dt>
                <dd>
                  {SHAPE_NAME[shown.facts.size] ?? shown.facts.size} · {ratioName(shown.facts.size)}
                </dd>
              </div>
              <div>
                <dt>Length</dt>
                <dd className="tabular-nums">
                  {clock(shown.facts.seconds)} · {shown.facts.scenes} {shown.facts.scenes === 1 ? "scene" : "scenes"}
                </dd>
              </div>
            </dl>
            <p className="mt-auto pt-6 text-caption leading-[1.5] text-fg-3">Made with {product}'s name, screens and colour. Change anything after.</p>
            <button type="button" onClick={() => onUse(shown.t)} className="btn-bright mt-3 h-10 w-full justify-center text-ui">
              Use this template
              <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
