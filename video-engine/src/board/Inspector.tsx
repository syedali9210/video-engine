// The canvas's right panel: the settings of what's picked. A video: its name, its words (typed here, they change in
// the video), the effects wired into each title, and the way into the film editor. An effect: its own settings (every
// title it's wired into changes as you tune it) and what it's wired into. A wire: what it joins. Several videos:
// combine them into one. Nothing: your videos, to fly to.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowRight, Copy, FilmSlate, LinkBreak, Sparkle, Trash, X, Stack } from "../icons"
import { Section, TitleAnimFields } from "../studio/Motion"
import { FxFields, type SceneFx } from "../studio/fx"
import { SliderField, ColorField, field } from "../controls"
import { Switch } from "../ui"
import { fit } from "../studio/compose"
import { recut } from "../studio/FlowTools"
import { total, type Comp, type Enter } from "../studio/comp"
import { SIZES } from "../studio/config"
import type { TextAnim } from "../studio/textanim"
import { catOf, effectOf, EFFECTS, summary, type MotionParams, type OutParams, type Params, type StyleParams, type WordsParams } from "./effects"
import { EffectPreview } from "./previews"
import { flowAt, sockets, keyOf, type Board, type BoardFrame, type FxNode, type Link, type Socket } from "./model"
import { editFrame, linksInto, remove, setParams, unlink } from "./ops"
import type { BoardStore } from "./store"

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`
const shapeName = (size: string) => SIZES.find((x) => x.id === size)?.name.replace(/ 4K$/, "") ?? size

type Props = {
  store: BoardStore
  sel: Set<string>
  setSel: (s: Set<string>) => void
  active?: string
  onOpen: (id: string) => void
  onCombine: (ids: string[]) => void
  onDuplicate: () => void
  onFly: (ids: Set<string>) => void
  /** wire this node into every title of a video it fits */
  onWireAll: (node: string, frame: string) => void
  say: (s: string) => void
}

export function CanvasInspector(p: Props) {
  const b = p.store.board
  const frames = b.frames.filter((f) => p.sel.has(f.id))
  const nodes = b.nodes.filter((n) => p.sel.has(n.id))
  const links = b.links.filter((l) => p.sel.has(l.id))
  let body: ReactNode
  let title = "Canvas"
  let icon: ReactNode = <FilmSlate size={14} />
  if (frames.length === 1 && !nodes.length && !links.length) {
    title = frames[0].name
    body = <FramePanel key={frames[0].id} f={frames[0]} {...p} />
  } else if (nodes.length === 1 && !frames.length && !links.length) {
    const e = effectOf(nodes[0].fx)
    title = e?.name ?? "Effect"
    icon = <i className="cv-dot !h-2.5 !w-2.5" style={{ background: e ? catOf(e.cat).color : undefined }} aria-hidden />
    body = <NodePanel key={nodes[0].id} n={nodes[0]} {...p} />
  } else if (links.length === 1 && !frames.length && !nodes.length) {
    title = "Wire"
    icon = <LinkBreak size={14} />
    body = <LinkPanel l={links[0]} {...p} />
  } else if (frames.length > 1 && !nodes.length && !links.length) {
    title = `${frames.length} videos`
    icon = <Stack size={14} />
    body = <ManyPanel frames={frames} {...p} />
  } else if (p.sel.size) {
    title = `${p.sel.size} picked`
    body = (
      <Section title="Picked">
        <p className="text-body text-fg-2">{[frames.length && `${frames.length} ${frames.length === 1 ? "video" : "videos"}`, nodes.length && `${nodes.length} ${nodes.length === 1 ? "effect" : "effects"}`, links.length && `${links.length} ${links.length === 1 ? "wire" : "wires"}`].filter(Boolean).join(", ")}</p>
        <button type="button" onClick={() => (p.store.set((x) => remove(x, p.sel)), p.setSel(new Set()))} className="cv-act mt-3">
          <Trash size={15} aria-hidden />
          Delete them
        </button>
      </Section>
    )
  } else body = <EmptyPanel board={b} {...p} />
  return (
    <aside aria-label="Settings" id="inspector" className="ed-panel cv-insp shrink-0">
      <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-[var(--border-1)] pl-4 pr-2">
        <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-subtle text-fg-2">
          {icon}
        </span>
        <h2 className="min-w-0 flex-1 truncate text-body font-semibold">{title}</h2>
        {p.sel.size > 0 && (
          <button type="button" aria-label="Unpick" onClick={() => p.setSel(new Set())} className="grid h-7 w-7 place-items-center rounded-md text-fg-3 transition-colors duration-100 hover:bg-hover hover:text-fg">
            <X size={14} aria-hidden />
          </button>
        )}
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">{body}</div>
    </aside>
  )
}

/* ---------------- nothing picked: your videos ---------------- */

function EmptyPanel({ board, onFly }: { board: Board } & Props) {
  return (
    <>
      <Section title="Your videos" aside={<span className="text-fg-3">{board.frames.length}</span>}>
        {board.frames.length ? (
          <ul className="-mx-2 flex flex-col">
            {board.frames.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => onFly(new Set([f.id]))} className="cv-list-row">
                  <span className="truncate">{f.name}</span>
                  <span className="cv-list-m">
                    {clock(total(f.comp))} · {shapeName(f.comp.size)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-fg-3">Drag a template onto the canvas to start.</p>
        )}
      </Section>
      <Section title="Getting around">
        <dl className="cv-keys">
          <div>
            <dt>Move around</dt>
            <dd>Two fingers, or Space and drag</dd>
          </div>
          <div>
            <dt>Zoom</dt>
            <dd>Pinch, or ⌘ and scroll</dd>
          </div>
          <div>
            <dt>Another video from one</dt>
            <dd>⌥ drag it, or ⌘D</dd>
          </div>
          <div>
            <dt>Edit a video</dt>
            <dd>Double-click it</dd>
          </div>
          <div>
            <dt>Fit everything</dt>
            <dd>⇧1</dd>
          </div>
        </dl>
      </Section>
    </>
  )
}

/* ---------------- a video ---------------- */

/** a title's words in a generated film, changed: the film fitted again (new words can need longer) and re-cut */
function setFlowWords(c: Comp, sceneId: string, text: string): Comp {
  const s = c.scenes.find((x) => x.id === sceneId)
  const o = s && flowAt(c, s)
  const fs = o?.f.scenes[o.j]
  if (!o || fs?.kind !== "words") return c
  const next = recut(c, fit({ ...o.f, scenes: o.f.scenes.map((x, k) => (k === o.j ? { ...fs, text } : x)) }))
  return { ...next, scenes: next.scenes.map((sc) => (sc.id === sceneId && sc.name.startsWith("words:") ? { ...sc, name: `words: ${text.replace(/\s*\|\s*/g, " ")}` } : sc)) }
}
function setTextWords(c: Comp, sceneId: string, layerId: string, text: string): Comp {
  return { ...c, scenes: c.scenes.map((s) => (s.id !== sceneId ? s : { ...s, layers: s.layers.map((l) => (l.id === layerId && l.kind === "text" ? { ...l, text } : l)) })) }
}
const wordsOf = (c: Comp, s: Socket): string => {
  if (s.target.kind === "text") {
    const t = s.target
    const l = c.scenes.find((x) => x.id === t.scene)?.layers.find((x) => x.id === t.layer)
    return l?.kind === "text" ? l.text : ""
  }
  if (s.target.kind === "words") {
    const t = s.target
    const sc = c.scenes.find((x) => x.id === t.scene)
    const o = sc && flowAt(c, sc)
    const fs = o?.f.scenes[o.j]
    return fs?.kind === "words" ? fs.text : ""
  }
  return ""
}

function Words({ value, onCommit, label }: { value: string; onCommit: (v: string) => void; label: string }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const commit = () => draft.trim() && draft !== value && onCommit(draft)
  return (
    <textarea
      value={draft}
      rows={Math.min(3, Math.max(1, Math.ceil(draft.length / 30)))}
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault()
          commit()
          ;(e.target as HTMLTextAreaElement).blur()
        }
        if (e.key === "Escape") {
          setDraft(value)
          ;(e.target as HTMLTextAreaElement).blur()
        }
      }}
      className={`${field} cv-words`}
    />
  )
}

function Chips({ board, list, onUnwire }: { board: Board; list: Link[]; onUnwire: (l: Link) => void }) {
  if (!list.length) return null
  return (
    <span className="mt-1.5 flex flex-wrap gap-1">
      {list.map((l) => {
        const n = board.nodes.find((x) => x.id === l.node)
        const e = n && effectOf(n.fx)
        if (!e) return null
        return (
          <span key={l.id} className="cv-chip" style={{ "--k": catOf(e.cat).color } as CSSProperties}>
            <i aria-hidden />
            {e.name}
            <button type="button" aria-label={`Take ${e.name} off`} onClick={() => onUnwire(l)}>
              <X size={11} aria-hidden />
            </button>
          </span>
        )
      })}
    </span>
  )
}

function FramePanel({ f, store, active, onOpen, onDuplicate, setSel, say }: { f: BoardFrame } & Props) {
  const b = store.board
  const [name, setName] = useState(f.name)
  useEffect(() => setName(f.name), [f.name])
  const list = sockets(f)
  const texts = list.filter((s) => s.target.kind !== "video")
  const video = list[0]
  const unwire = (l: Link) => store.set((x) => unlink(x, l.id))
  const commitName = () => {
    const n = name.trim()
    if (n && n !== f.name) store.set((x) => editFrame(x, f.id, (y) => ({ ...y, name: n })))
    else setName(f.name)
  }
  return (
    <>
      <div className="px-4 pb-4 pt-3.5">
        <input
          value={name}
          aria-label="The video's name"
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className={`${field} h-9 w-full px-2.5 text-ui font-medium`}
        />
        <p className="mt-2 text-caption tabular-nums text-fg-3">
          {clock(total(f.comp))} · {f.comp.scenes.length} {f.comp.scenes.length === 1 ? "scene" : "scenes"} · {shapeName(f.comp.size)}
          {active === f.id ? " · open in the editor" : ""}
        </p>
        <button type="button" onClick={() => onOpen(f.id)} className="cv-open mt-3">
          Edit on the timeline
          <ArrowRight size={15} aria-hidden />
        </button>
      </div>
      <Section title="Titles" aside={<span className="text-fg-3">{texts.length}</span>}>
        {texts.length ? (
          <ul className="flex flex-col gap-3">
            {texts.map((s) => (
              <li key={s.key}>
                <span className="mb-1 flex items-center gap-1.5 text-caption text-fg-3">
                  {s.target.kind === "words" && <Sparkle size={11} aria-hidden />}
                  {s.sub}
                </span>
                <Words
                  value={wordsOf(f.comp, s)}
                  label={`${s.sub}: its words`}
                  onCommit={(v) => {
                    const t = s.target
                    store.set((x) => editFrame(x, f.id, (y) => ({ ...y, comp: t.kind === "words" ? setFlowWords(y.comp, t.scene, v) : t.kind === "text" ? setTextWords(y.comp, t.scene, t.layer, v) : y.comp })))
                  }}
                />
                <Chips board={b} list={linksInto(b, s.target)} onUnwire={unwire} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-fg-3">This video's words are part of its pictures. Add a title in the editor to wire effects into it.</p>
        )}
      </Section>
      <Section title="Look">
        {linksInto(b, video.target).length ? <Chips board={b} list={linksInto(b, video.target)} onUnwire={unwire} /> : <p className="text-caption text-fg-3">Drag a look from Effects onto the video to grade all of it.</p>}
      </Section>
      <Section title="This video">
        <div className="flex flex-col gap-1">
          <button type="button" onClick={onDuplicate} className="cv-act">
            <Copy size={15} aria-hidden />
            Make another from it
            <kbd>⌘D</kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              store.set((x) => remove(x, new Set([f.id])))
              setSel(new Set())
              say(`“${f.name}” is off the canvas (⌘Z brings it back)`)
            }}
            className="cv-act"
          >
            <Trash size={15} aria-hidden />
            Delete
            <kbd>⌫</kbd>
          </button>
        </div>
      </Section>
    </>
  )
}

/* ---------------- several videos ---------------- */

function ManyPanel({ frames, onCombine, onDuplicate, store, setSel }: { frames: BoardFrame[] } & Props) {
  const order = [...frames].sort((a, b) => a.x - b.x || a.y - b.y)
  const len = order.reduce((a, f) => a + total(f.comp), 0)
  return (
    <>
      <Section title="Combine">
        <p className="text-caption leading-[1.5] text-fg-3">One video of all of them, left to right, in the first one's shape, with a dissolve where each meets the next.</p>
        <ol className="cv-order">
          {order.map((f, i) => (
            <li key={f.id}>
              <span className="cv-order-i">{i + 1}</span>
              <span className="truncate">{f.name}</span>
              <span className="cv-list-m">{clock(total(f.comp))}</span>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => onCombine(order.map((f) => f.id))} className="cv-open mt-3">
          Combine into one video · {clock(len)}
          <kbd>⌘J</kbd>
        </button>
      </Section>
      <Section title="These videos">
        <div className="flex flex-col gap-1">
          <button type="button" onClick={onDuplicate} className="cv-act">
            <Copy size={15} aria-hidden />
            Make copies
            <kbd>⌘D</kbd>
          </button>
          <button type="button" onClick={() => (store.set((x) => remove(x, new Set(frames.map((f) => f.id)))), setSel(new Set()))} className="cv-act">
            <Trash size={15} aria-hidden />
            Delete them
          </button>
        </div>
      </Section>
    </>
  )
}

/* ---------------- a wire ---------------- */

function LinkPanel({ l, store, setSel }: { l: Link } & Props) {
  const b = store.board
  const n = b.nodes.find((x) => x.id === l.node)
  const e = n && effectOf(n.fx)
  const f = b.frames.find((x) => x.id === l.to.frame)
  const s = f && sockets(f).find((x) => x.key === keyOf(l.to))
  return (
    <Section title="Joins">
      <p className="text-body text-fg-2">
        <b className="font-medium text-fg">{e?.name ?? "An effect"}</b> into <b className="font-medium text-fg">{s?.label ?? "a title"}</b>
        {f ? ` in ${f.name}` : ""}.
      </p>
      <button type="button" onClick={() => (store.set((x) => unlink(x, l.id)), setSel(new Set()))} className="cv-act mt-3">
        <LinkBreak size={15} aria-hidden />
        Pull the wire
      </button>
    </Section>
  )
}

/* ---------------- an effect ---------------- */

const FACES: { id: NonNullable<StyleParams["font"]>; name: string }[] = [
  { id: "text", name: "Sans" },
  { id: "display", name: "Display" },
  { id: "serif", name: "Serif" },
  { id: "mono", name: "Mono" },
]
const OUTS: { id: Enter; name: string }[] = [
  { id: "fade", name: "Fade" },
  { id: "rise", name: "Rise" },
  { id: "scale", name: "Shrink" },
  { id: "blur", name: "Blur" },
]

function Words2<T extends string>({ value, options, onPick, label }: { value: T; options: { id: T; name: string }[]; onPick: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="cv-words-row">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => onPick(o.id)} className="cv-opt">
          {o.name}
        </button>
      ))}
    </div>
  )
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="flex h-8 items-center justify-between pl-0.5">
      <span className="text-body text-fg-2">{label}</span>
      <Switch on={on} onChange={set} label={label} />
    </div>
  )
}

function NodePanel({ n, store, setSel, active, onWireAll, say }: { n: FxNode } & Props) {
  const b = store.board
  const e = effectOf(n.fx)!
  const cat = catOf(e.cat)
  const params = n.params as Params
  const put = (next: Params) => store.set((x) => setParams(x, n.id, next))
  const wires = b.links.filter((l) => l.node === n.id)
  const siblings = EFFECTS.filter((x) => x.cat === e.cat)
  const host = b.frames.find((f) => f.id === active)
  const fits = host ? sockets(host).filter((s) => s.target.kind === cat.accepts) : []
  let fields: ReactNode = null
  if (e.cat === "in") fields = <TitleAnimFields id={n.id} a={params as TextAnim} put={(x) => put({ ...(params as TextAnim), ...x })} />
  else if (e.cat === "style") {
    const s = params as StyleParams
    const set = (x: Partial<StyleParams>) => put({ ...s, ...x })
    fields = (
      <div className="flex flex-col gap-2">
        <Words2 label="Face" value={s.font ?? "text"} options={FACES} onPick={(font) => set({ font })} />
        <SliderField id={`${n.id}-size`} label="Size" value={s.size ?? 5} min={1} max={14} step={0.1} set={(size) => set({ size })} />
        <SliderField id={`${n.id}-weight`} label="Weight" value={s.weight ?? 600} min={300} max={900} step={50} set={(weight) => set({ weight })} />
        <SliderField id={`${n.id}-tracking`} label="Spacing" value={Math.round((s.tracking ?? 0) * 100)} min={-8} max={40} step={1} unit="%" set={(t) => set({ tracking: t ? t / 100 : undefined })} />
        <div className="flex h-8 items-center justify-between pl-0.5">
          <span className="text-body text-fg-2">Colour</span>
          <ColorField id={`${n.id}-color`} label="Colour" value={s.color ?? ""} def="" set={(color) => set({ color })} />
        </div>
        <Toggle label="Italic" on={!!s.italic} set={(italic) => set({ italic })} />
        <Toggle label="Outline" on={!!s.outline} set={(outline) => set({ outline })} />
        <Toggle label="Capitals" on={!!s.caps} set={(caps) => set({ caps })} />
        <Toggle label="Framed" on={!!s.boxed} set={(boxed) => set({ boxed })} />
        <Toggle label="On a plate" on={!!s.plate} set={(plate) => set({ plate })} />
      </div>
    )
  } else if (e.cat === "motion") {
    const m = params as MotionParams
    const rest = m.prop === "scale" ? 1 : 0
    const amount = Math.max(...m.from.map((v) => Math.abs(v - rest)), ...m.to.map((v) => Math.abs(v - rest)))
    const base = (e.params as MotionParams)
    const baseAmount = Math.max(...base.from.map((v) => Math.abs(v - rest)), ...base.to.map((v) => Math.abs(v - rest))) || 1
    const scaleTo = (k: number) => put({ ...m, from: base.from.map((v) => rest + (v - rest) * k), to: base.to.map((v) => rest + (v - rest) * k) })
    fields = (
      <div className="flex flex-col gap-2">
        <SliderField id={`${n.id}-amt`} label="How much" value={Math.round((amount / baseAmount) * 100)} min={0} max={300} step={5} unit="%" def={100} set={(k) => scaleTo(k / 100)} />
        <Toggle label="The whole scene" on={m.dur === 0} set={(all) => put({ ...m, dur: all ? 0 : 1.2 })} />
        {m.dur > 0 && <SliderField id={`${n.id}-dur`} label="Length" value={m.dur} min={0.2} max={6} step={0.1} unit="s" set={(dur) => put({ ...m, dur })} />}
        <SliderField id={`${n.id}-at`} label="Starts" value={m.at} min={0} max={4} step={0.1} unit="s" set={(at) => put({ ...m, at })} />
      </div>
    )
  } else if (e.cat === "out") {
    const o = params as OutParams
    fields = (
      <div className="flex flex-col gap-2">
        <Words2 label="How it leaves" value={o.kind} options={OUTS} onPick={(kind) => put({ ...o, kind })} />
        <SliderField id={`${n.id}-odur`} label="Length" value={o.dur} min={0.2} max={1.6} step={0.05} unit="s" set={(dur) => put({ ...o, dur })} />
      </div>
    )
  } else if (e.cat === "words") {
    const w = params as WordsParams
    fields = (
      <>
        <Words2 label="How the words come in" value={w.variant} options={siblings.map((x) => ({ id: (x.params as WordsParams).variant, name: x.name }))} onPick={(variant) => put({ variant })} />
        <p className="mt-2 text-caption leading-[1.45] text-fg-3">The generator's own ways in: the film is fitted again, so every scene still plays all of itself.</p>
      </>
    )
  } else fields = <FxFields fx={params as SceneFx} set={(fx) => put(fx)} idp={n.id} />
  return (
    <>
      <div className="px-4 pb-4 pt-3.5">
        <div className="cv-node-shot" style={{ "--k": cat.color } as CSSProperties}>
          <EffectPreview e={e} params={params} big />
        </div>
        <p className="mt-2.5 text-caption leading-[1.45] text-fg-3">
          <span style={{ color: cat.color }}>{cat.name}</span> · {summary(e.cat, params)}
        </p>
      </div>
      {siblings.length > 1 && e.cat !== "words" && (
        <Section title="Start from">
          <select
            aria-label="Start from another of its kind"
            value={n.fx}
            onChange={(ev) => {
              const next = EFFECTS.find((x) => x.id === ev.target.value)
              if (!next) return
              store.set((x) => setParams({ ...x, nodes: x.nodes.map((y) => (y.id === n.id ? { ...y, fx: next.id } : y)) }, n.id, structuredClone(next.params)))
            }}
            className={`${field} h-8 w-full px-2 text-body`}
          >
            {siblings.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Section>
      )}
      <Section title="Settings">{fields}</Section>
      <Section title="Wired into" aside={<span className="text-fg-3">{wires.length}</span>}>
        {wires.length ? (
          <ul className="-mx-2 flex flex-col">
            {wires.map((l) => {
              const f = b.frames.find((x) => x.id === l.to.frame)
              const s = f && sockets(f).find((x) => x.key === keyOf(l.to))
              return (
                <li key={l.id} className="cv-list-row !pr-1">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{s?.label ?? "A title"}</span>
                    <span className="block truncate text-caption text-fg-3">
                      {f?.name} · {s?.sub}
                    </span>
                  </span>
                  <button type="button" aria-label="Pull this wire" onClick={() => store.set((x) => unlink(x, l.id))} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-fg-3 hover:bg-hover hover:text-fg">
                    <LinkBreak size={14} aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-caption leading-[1.45] text-fg-3">Drag from the dot on its left onto {cat.accepts === "video" ? "a video's “Whole video” row" : cat.accepts === "words" ? "a generated film's words" : "a title beside a video"}.</p>
        )}
        {host && fits.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onWireAll(n.id, host.id)
              say(`${e.name} is on ${fits.length === 1 ? "it" : `all ${fits.length}`} in ${host.name}`)
            }}
            className="cv-act mt-2"
          >
            <Sparkle size={15} aria-hidden />
            {cat.accepts === "video" ? `Put it on ${host.name}` : `Every ${cat.accepts === "words" ? "generated line" : "title"} in ${host.name}`}
          </button>
        )}
      </Section>
      <Section title="This effect">
        <button type="button" onClick={() => (store.set((x) => remove(x, new Set([n.id]))), setSel(new Set()))} className="cv-act">
          <Trash size={15} aria-hidden />
          Delete (its titles go back)
        </button>
      </Section>
    </>
  )
}
