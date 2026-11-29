// What a scene is made of, as the canvas shows it (each one a node joined to its scene, and its properties): a Studio
// scene's layers (its titles, pictures, shapes, devices, components, labels) and its background; a generated film's
// scene's own parts from its plan (its words, the name and logo, the typed prompt, the screen it tours, its engine and
// subject, its cards, its lists) and its ground. Each can be changed here: a Studio layer in place, a generated scene
// through its plan (the film fitted again, so every scene still plays all of itself, and re-cut).
import { fit } from "../studio/compose"
import { recut } from "../studio/FlowTools"
import { newPaint } from "../studio/paint"
import { DEVICES, type DeviceId } from "../devices"
import { byId } from "../registry"
import type { Comp, Layer, Scene } from "../studio/comp"
import type { Flow, FlowScene } from "../studio/flow"
import type { Composition } from "../studio/field"
import { flowAt } from "./model"
import { setWords } from "./titles"

export type AssetKind = "title" | "words" | "text" | "picture" | "screen" | "logo" | "shape" | "device" | "component" | "label" | "cursor" | "breakdown" | "ground" | "engine" | "list" | "cards"

export type Asset = {
  /** its key in the scene: `L:<layer>` (a Studio layer), `F:<field>` (a generated scene's part), `ground` */
  key: string
  kind: AssetKind
  /** what it is, in a word or two */
  name: string
  /** what's in it now, short: its words, its file, its colour */
  value: string
  /** a title: the layer row it is in the dock (one selection for both) */
  row?: string
  layer?: string
  field?: string
  src?: string
  color?: string
  /** a list's items (a generated scene's words, numbers, rows, buttons, orbiting names, cards' first lines) */
  items?: string[]
  /** choices it can take (an engine's subjects, a ground's tones, a device's kinds) */
  options?: { id: string; name: string }[]
  /** the one picked of them */
  pick?: string
}

/** an asset picked: its id in a selection */
export const assetSel = (frame: string, scene: string, key: string) => `asset:${frame}|${scene}|${key}`
export const parseAsset = (id: string): { frame: string; scene: string; key: string } | null => {
  if (!id.startsWith("asset:")) return null
  const [frame, scene, ...rest] = id.slice(6).split("|")
  const key = rest.join("|")
  return frame && scene && key ? { frame, scene, key } : null
}

const SUBJECTS: Record<string, string[]> = { dither: ["butterfly", "flower", "orb", "ripple"], cartoon: ["flower", "blob", "doodles"] }
const TONES = [
  { id: "field", name: "Colour field" },
  { id: "dark", name: "Dark" },
  { id: "light", name: "Light" },
  { id: "white", name: "White" },
]
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const fileOf = (src = "") => decodeURIComponent((src.split("#")[0].split("/").pop() ?? src).replace(/^(image|video):/, "")) || "a picture"
/** a slot's address as a picture can show it ("image:/x.png#…" → "/x.png"), or nothing for a video */
const pictureOf = (src = "") => {
  const s = src.replace(/^image:/, "").split("#")[0]
  return /^(video:)|\.(mp4|mov|webm)(\?|$)/i.test(src) ? undefined : s || undefined
}

function layerAsset(l: Layer, sceneId: string): Asset | null {
  const key = `L:${l.id}`
  switch (l.kind) {
    case "text":
      return { key, kind: "title", name: "Title", value: l.text.replace(/\s*\|\s*/g, " "), row: `t:${sceneId}:${l.id}`, layer: l.id, color: l.color || undefined }
    case "image":
      return { key, kind: "picture", name: /\.(mp4|mov|webm)(\?|$)/i.test(l.src) ? "Video" : "Picture", value: l.file || fileOf(l.src), layer: l.id, src: pictureOf(l.src) }
    case "shape": {
      const c = l.paint.find((p) => !p.hidden)?.stops[0]?.color ?? "#888888"
      return { key, kind: "shape", name: l.shape === "ellipse" ? "Circle" : "Card", value: c, layer: l.id, color: c }
    }
    case "device": {
      const d = DEVICES.find((x) => x.id === l.device)
      const screen = l.content.kind === "anim" ? (byId(l.content.id)?.name ?? l.content.id) : l.content.kind === "image" ? l.content.name : "your product's screen"
      return { key, kind: "device", name: d?.short ?? "Device", value: screen, layer: l.id, options: DEVICES.map((x) => ({ id: x.id, name: x.short ?? x.name })), pick: l.device, src: l.content.kind === "image" ? l.content.src : undefined }
    }
    case "component": {
      if (l.anim === "film-flow") return null
      const strings = Object.entries((l.values ?? {}) as Record<string, unknown>).filter(([, v]) => typeof v === "string" && v.length < 140 && !/^(#|rgb|hsl|image:|video:|\/)/.test(v as string))
      return { key, kind: "component", name: byId(l.anim)?.name ?? "Component", value: strings.map(([, v]) => v).join(" · ") || "its own parts", layer: l.id, items: strings.slice(0, 4).map(([k, v]) => `${k}=${v}`) }
    }
    case "callout":
      return { key, kind: "label", name: "Label", value: l.sub ? `${l.text} · ${l.sub}` : l.text, layer: l.id }
    case "cursor":
      return { key, kind: "cursor", name: "Cursor", value: l.label, layer: l.id, color: l.color }
    case "breakdown":
      return { key, kind: "breakdown", name: "Screen, taken apart", value: byId(l.anim)?.name ?? l.anim, layer: l.id }
  }
  return null
}

function flowAssets(fs: FlowScene, sceneId: string): Asset[] {
  const out: Asset[] = []
  const text = (field: string, name: string, value: string, kind: AssetKind = "text") => out.push({ key: `F:${field}`, kind, name, value, field })
  const list = (field: string, name: string, items: string[]) => out.push({ key: `F:${field}`, kind: "list", name, value: items.join(" · "), field, items })
  switch (fs.kind) {
    case "words":
      out.push({ key: "F:text", kind: "words", name: "Words", value: fs.text.replace(/\s*\|\s*/g, " "), field: "text", row: `w:${sceneId}` })
      break
    case "prompt":
      text("lead", "Before the box", fs.lead)
      text("typed", "Typed in the box", fs.typed)
      text("tail", "After the box", fs.tail)
      break
    case "brand":
      text("name", "Name", fs.name)
      if (fs.logo) out.push({ key: "F:logo", kind: "logo", name: "Logo", value: fileOf(fs.logo), field: "logo", src: pictureOf(fs.logo) })
      break
    case "end":
      text("lead", "First words", fs.lead)
      text("tail", "Last words", fs.tail)
      text("name", "Name", fs.name)
      break
    case "panel":
      text("panel.title", "Panel title", fs.panel.title ?? "")
      if (fs.panel.rows?.length) list("panel.rows", "Rows", fs.panel.rows)
      if (fs.panel.ctas?.length) list("panel.ctas", "Buttons", fs.panel.ctas)
      break
    case "component":
      out.push({ key: "F:src", kind: "component", name: "Your component", value: fileOf(fs.src), field: "src", src: pictureOf(fs.src) })
      break
    case "engine":
      out.push({ key: "F:subject", kind: "engine", name: cap(fs.engine), value: fs.subject ? cap(fs.subject) : "its own picture", field: "subject", options: (SUBJECTS[fs.engine] ?? []).map((x) => ({ id: x, name: cap(x) })), pick: fs.subject })
      if (fs.words?.length) list("words", "Words", fs.words)
      if (fs.numbers?.length) list("numbers", "Numbers", fs.numbers)
      break
    case "app":
    case "tour":
      out.push({ key: "F:media", kind: "screen", name: fs.kind === "tour" ? "Screen it tours" : "App screen", value: fileOf(fs.media), field: "media", src: pictureOf(fs.media) })
      break
    case "orbit":
      text("name", "Name", fs.name)
      list("items", "Around it", fs.items)
      break
    case "cards":
    case "stack":
      out.push({ key: "F:cards", kind: "cards", name: fs.kind === "stack" ? "Stacked cards" : "Cards", value: `${fs.cards.length} ${fs.cards.length === 1 ? "card" : "cards"}`, field: "cards", items: fs.cards.map((c) => c.lines[0] ?? "") })
      break
  }
  const g = fs.ground as { tone: string; src?: string }
  out.push({ key: "ground", kind: "ground", name: "Ground", value: g.tone === "image" ? fileOf(g.src) : (TONES.find((t) => t.id === g.tone)?.name ?? cap(g.tone)), options: TONES, pick: g.tone, src: g.tone === "image" ? pictureOf(g.src) : undefined })
  return out
}

/** Everything a scene is made of, in the order it's drawn (its background last). */
export function assetsOf(c: Comp, sceneId: string): Asset[] {
  const s = c.scenes.find((x) => x.id === sceneId)
  if (!s) return []
  const o = flowAt(c, s)
  const own = s.layers.map((l) => layerAsset(l, s.id)).filter((x): x is Asset => !!x)
  if (o) return [...flowAssets(o.f.scenes[o.j], s.id), ...own]
  const fill = s.look?.fill
  return [...own, { key: "ground", kind: "ground", name: "Background", value: fill && /^#/.test(fill) ? fill : "the film's own", color: fill && /^#/.test(fill) ? fill : undefined }]
}
export const assetOf = (c: Comp, sceneId: string, key: string) => assetsOf(c, sceneId).find((a) => a.key === key) ?? null

/* ---------------- changing one ---------------- */

export type AssetChange = { text?: string; src?: string; file?: string; aspect?: number; color?: string; pick?: string; items?: string[] }

const editLayer = (c: Comp, sceneId: string, layerId: string, fn: (l: Layer) => Layer): Comp => ({ ...c, scenes: c.scenes.map((s) => (s.id !== sceneId ? s : { ...s, layers: s.layers.map((l) => (l.id === layerId ? fn(l) : l)) })) })
const editScene = (c: Comp, sceneId: string, fn: (s: Scene) => Scene): Comp => ({ ...c, scenes: c.scenes.map((s) => (s.id === sceneId ? fn(s) : s)) })

/** a generated scene's part changed: its plan's scene, the film fitted again and re-cut */
function editFlow(c: Comp, sceneId: string, fn: (fs: FlowScene) => FlowScene): Comp {
  const s = c.scenes.find((x) => x.id === sceneId)
  const o = s && flowAt(c, s)
  if (!o) return c
  const f: Flow = o.f
  return recut(c, fit({ ...f, scenes: f.scenes.map((x, k) => (k === o.j ? fn(x) : x)) }))
}

/** One of a scene's parts given a new value. */
export function setAsset(c: Comp, sceneId: string, key: string, ch: AssetChange): Comp {
  if (key === "ground") {
    const s = c.scenes.find((x) => x.id === sceneId)
    if (s && flowAt(c, s)) {
      if (!ch.pick) return c
      // a colour field keeps the composition it had (else the first), the other tones are plain
      return editFlow(c, sceneId, (fs) => ({ ...fs, ground: ch.pick === "field" ? { tone: "field", variant: (fs.ground as { variant?: Composition }).variant ?? "diagonal" } : ({ tone: ch.pick } as FlowScene["ground"]) }))
    }
    return ch.color ? editScene(c, sceneId, (x) => ({ ...x, look: { ...x.look, fill: ch.color! } })) : c
  }
  if (key.startsWith("L:")) {
    const id = key.slice(2)
    return editLayer(c, sceneId, id, (l) => {
      if (l.kind === "text" && ch.text !== undefined) return { ...l, text: ch.text }
      if (l.kind === "image" && ch.src) return { ...l, src: ch.src, file: ch.file ?? l.file, aspect: ch.aspect ?? l.aspect }
      if (l.kind === "shape" && ch.color) return { ...l, paint: [{ ...newPaint("solid", ch.color), id: l.paint[0]?.id ?? "p0" }] }
      if (l.kind === "device" && ch.pick) return { ...l, device: ch.pick as DeviceId }
      if (l.kind === "device" && ch.src) return { ...l, content: { kind: "image", src: ch.src, name: ch.file ?? "Your picture" } }
      if (l.kind === "callout" && ch.text !== undefined) return { ...l, text: ch.text }
      if (l.kind === "cursor" && ch.text !== undefined) return { ...l, label: ch.text }
      if (l.kind === "cursor" && ch.color) return { ...l, color: ch.color }
      if (l.kind === "component" && ch.items) {
        const values = { ...((l.values ?? {}) as Record<string, unknown>) }
        for (const it of ch.items) {
          const i = it.indexOf("=")
          if (i > 0) values[it.slice(0, i)] = it.slice(i + 1)
        }
        return { ...l, values } as Layer
      }
      return l
    })
  }
  const field = key.slice(2)
  if (field === "text" && ch.text !== undefined) return setWords(c, { kind: "words", frame: "", scene: sceneId }, ch.text)
  return editFlow(c, sceneId, (fs) => {
    const x = fs as Record<string, unknown>
    if (field.startsWith("panel.") && fs.kind === "panel") {
      const k = field.slice(6)
      return { ...fs, panel: { ...fs.panel, [k]: ch.items ?? ch.text } }
    }
    if (ch.items) {
      if (field === "cards" && (fs.kind === "cards" || fs.kind === "stack")) return { ...fs, cards: fs.cards.map((card, i) => ({ ...card, lines: [ch.items![i] ?? card.lines[0], ...card.lines.slice(1)] })) }
      return { ...fs, [field]: ch.items } as FlowScene
    }
    if (ch.text !== undefined) return { ...fs, [field]: ch.text } as FlowScene
    if (ch.pick !== undefined) return { ...fs, [field]: ch.pick } as FlowScene
    if (ch.src) return { ...fs, [field]: `${/\.(mp4|mov|webm)(\?|$)/i.test(ch.src) ? "video" : "image"}:${ch.src}` } as FlowScene
    return { ...x } as FlowScene
  })
}
