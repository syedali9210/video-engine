// Studio — what every layer is called and how it looks wherever it shows (its glyph, its kind's colour), the template
// gallery and the animation picker. (The layers themselves are picked on the stage and on the timeline's tracks.)
import { DialogHead } from "../Gloss"
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import {
  BookOpen,
  Circle,
  Cursor as CursorIcon,
  CubeTransparent,
  LineSegment,
  DeviceMobile,
  DeviceTablet,
  FilmSlate,
  PaintBrush,
  Image as ImageIcon,
  Laptop,
  MagnifyingGlass,
  Square,
  SquaresFour,
  TextT,
  X,
} from "@phosphor-icons/react"
import { DEVICES, type DeviceId } from "../devices"
import { ANIMS, byId } from "../registry"
import { Dialog, IconButton, type Icon } from "../ui"
import { TEMPLATES, type Layer, type Template } from "./comp"
import { CategoryChips } from "../shell"
import { Card } from "../Galleries"
import { FilmPoster } from "../FilmPoster"
import { CATEGORIES, categoryName } from "../refs"

export const BG = "@bg"
/** What the Add menu and the canvas toolbar put in a scene. */
export type AddKind = "scene" | "device" | "component" | "breakdown" | "image" | "text" | "callout" | "rect" | "ellipse" | "cursor"
const DEVICE_ICON: Record<DeviceId, Icon> = { iphone: DeviceMobile, duo: BookOpen, ipad: DeviceTablet, macbook: Laptop }
export const layerIcon = (l: Layer): Icon =>
  l.kind === "device"
    ? DEVICE_ICON[l.device]
    : l.kind === "component"
      ? SquaresFour
      : l.kind === "image"
        ? ImageIcon
        : l.kind === "breakdown"
          ? CubeTransparent
          : l.kind === "callout"
            ? LineSegment
            : l.kind === "shape"
              ? l.shape === "ellipse"
                ? Circle
                : Square
              : l.kind === "cursor"
                ? CursorIcon
                : TextT
/** Every kind of thing has its own subtle colour, the same wherever it shows (Raylight's way; the tokens are in
    engine.css): a breakdown is a component's. `kStyle` sets it on an element for the .k-* classes. */
export const kindOf = (l: Layer) => (l.kind === "breakdown" ? "component" : l.kind)
export const tone = (k: string) => `var(--k-${k})`
export const kStyle = (k: string) => ({ "--k": tone(k) }) as CSSProperties
export function layerName(l: Layer) {
  if (l.name) return l.name
  if (l.kind === "device") return DEVICES.find((d) => d.id === l.device)!.name
  if (l.kind === "component") return byId(l.anim)?.name ?? "Component"
  if (l.kind === "breakdown") return `${byId(l.anim)?.name ?? "Screen"}, ${BD_NAME[l.view]}`
  if (l.kind === "image") return l.file || "Image"
  if (l.kind === "callout") return l.text || "Callout"
  if (l.kind === "shape") return l.shape === "ellipse" ? "Ellipse" : "Rectangle"
  if (l.kind === "cursor") return `${l.label || "Someone"}'s cursor`
  return l.text.split("\n")[0].replace("|", "") || "Title"
}
const BD_NAME = { table: "on the table", assemble: "assembling", stack: "in layers", focus: "close up" }

/* ---------------- the template gallery ---------------- */


export function TemplateDialog({ open, onClose, onPick, scripts = [], accent, product = "Your product", onArtist }: { open: boolean; onClose: () => void; onPick: (t: Template) => void; scripts?: Template[]; accent?: string; /** whose name the posters wear */ product?: string; /** the Artist directs a whole film instead */ onArtist?: () => void }) {
  // the kind of film wanted: every list narrows to it
  const [cat, setCat] = useState("all")
  const fits = (t: Template) => cat === "all" || t.category === cat
  const studied = scripts.filter(fits)
  const built = TEMPLATES.filter(fits)
  const all = [...scripts, ...TEMPLATES]
  const chips = [
    { id: "all", name: "All", count: all.length },
    // a kind with nothing in it isn't offered
    ...CATEGORIES.film.map((c) => ({ id: c.id, name: c.name, count: all.filter((t) => t.category === c.id).length })).filter((c) => c.count > 0),
  ]
  const hint = CATEGORIES.film.find((c) => c.id === cat)?.hint
  // each film as its poster, the way the Films gallery shows it: the work big, its name and one line under it
  const card = (t: Template, i = 0) => (
    <Card
      key={t.id}
      i={i}
      onClick={() => onPick(t)}
      title={t.name}
      meta={`${cat === "all" && t.category ? `${categoryName("film", t.category)} · ` : ""}${t.scenes === 1 ? "1 scene" : `${t.scenes} scenes`}`}
      shot={<FilmPoster bare t={t} product={product} accent={accent} />}
    />
  )
  return (
    <Dialog open={open} onClose={onClose} label="Templates" className="modal medium">
      <div className="flex max-h-[inherit] flex-col">
        <DialogHead icon={FilmSlate} tone="var(--k-scene)" title="Start from a template" sub="Made from what's open: its device, its screen, its words, your brand." onClose={onClose} />
        <div className="px-5 pb-1 pt-1">
          <CategoryChips label="Kind of film" value={cat} onChange={setCat} options={chips} />
          {hint && <p className="pt-1 text-caption text-fg-3">{hint}</p>}
        </div>
        <div className="scroll-thin min-h-0 overflow-y-auto px-5 pb-5 pt-3">
          {onArtist && (
            <button type="button" onClick={onArtist} className="-mx-2 mb-5 flex w-[calc(100%+16px)] items-center gap-3 rounded-xl p-2 text-left transition-colors duration-150 hover:bg-hover">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-k-motion/15 text-k-motion">
                <PaintBrush size={18} />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-medium">The Artist directs a whole launch film</span>
                <span className="block text-caption text-fg-3">A story for its kind of film, an art direction (gradients, type, tempo), titles on the beat, the product in its interface: three takes to pick from.</span>
              </span>
            </button>
          )}
          {/* everything else, by kind of film: what it is decides where it goes */}
          {cat === "all"
            ? CATEGORIES.film.map((k) => {
                const of = [...studied, ...built].filter((t) => t.category === k.id)
                return of.length ? (
                  <section key={k.id} aria-label={k.name}>
                    <h3 className="pb-3 text-body font-medium text-fg-2">
                      {k.name} <span className="font-normal text-fg-3">· {k.hint}</span>
                    </h3>
                    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 pb-8 md:grid-cols-3">{of.map((t, i) => card(t, i))}</ul>
                  </section>
                ) : null
              })
            : studied.length > 0 && (
                <>
                  <h3 className="pb-3 text-body font-medium text-fg-2">Scripts <span className="font-normal text-fg-3">· rebuilt from reference films, improved by the template lab</span></h3>
                  <ul className="grid grid-cols-2 gap-x-4 gap-y-6 pb-8 md:grid-cols-3">{studied.map((t, i) => card(t, i))}</ul>
                </>
              )}
          {cat === "all" && [...studied, ...built].some((t) => !t.category) && (
            <>
              <h3 className="pb-3 text-body font-medium text-fg-2">Other</h3>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 pb-8 md:grid-cols-3">{[...studied, ...built].filter((t) => !t.category).map((t, i) => card(t, i))}</ul>
            </>
          )}
          {cat !== "all" && built.length > 0 && (
            <>
              <h3 className="pb-3 text-body font-medium text-fg-2">Built in</h3>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3">{built.map((t, i) => card(t, i))}</ul>
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}

/* ---------------- the animation picker ---------------- */

export function AnimPicker({ open, onClose, onPick, dark, title = "Pick an animation" }: { open: boolean; onClose: () => void; onPick: (id: string) => void; dark: boolean; title?: string }) {
  const [q, setQ] = useState("")
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus())
  }, [open])
  const list = ANIMS.filter((a) => !q || `${a.name} ${a.category}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <Dialog open={open} onClose={onClose} label={title} className="modal">
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-center gap-2 border-b py-2.5 pl-4 pr-3">
          <MagnifyingGlass size={15} aria-hidden className="shrink-0 text-fg-3" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={title} aria-label="Search animations" className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-fg-3" />
          <IconButton label="Close" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        <ul className="scroll-thin grid min-h-0 grid-cols-3 gap-x-2 gap-y-3 overflow-y-auto p-3">
          {list.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(a.id)
                  onClose()
                }}
                className="block w-full rounded-lg text-left"
              >
                <span className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-canvas shadow-[0_0_0_1px_var(--line)] hover:shadow-[0_0_0_1px_var(--line-strong)]">
                  <img src={`/thumbs/${a.id}-${dark ? "dark" : "light"}.webp`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                </span>
                <span className="mt-1 block truncate px-0.5 text-caption font-medium text-fg-2">{a.name}</span>
              </button>
            </li>
          ))}
          {!list.length && <li className="col-span-3 py-8 text-center text-body text-fg-3">Nothing matches “{q}”.</li>}
        </ul>
      </div>
    </Dialog>
  )
}

/** How a control works, in a sentence: shown only with Tips on (the rail's ?), unless it holds an action (`keep`). */
export const Hint = ({ children, keep }: { children: ReactNode; keep?: boolean }) => <p className={`${keep ? "" : "hint "}mt-1.5 text-caption text-fg-3`}>{children}</p>
