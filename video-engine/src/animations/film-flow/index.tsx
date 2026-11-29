// Flow film: a launch film with no cuts. The flow (src/studio/flow.ts: which scenes, how long, what's in them) is
// composed into a motion graph (src/studio/compose.ts: every element's keyframes, the camera, the grounds, chosen by
// rule for the product), and this draws the graph, generically: grounds blending, one camera over the world (smoothed,
// following a panel's growing edge where the graph says), every element at its state, blurred a little by its own
// speed (motion blur), the frame's edges softened where the graph asks for depth. One clock over the whole film.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { compose } from "../../studio/compose";
import { alive, camAt, dofAt, followed, groundsAt, sample, tracks, type El, type Tracks, type View } from "../../studio/graph";
import type { Flow } from "../../studio/flow";
import { Stage, useClock, useFonts } from "../_film/kit";
import { Bands, target, usePanel, zooms, type PanelState } from "../film-unfold/view";
import { params as unfoldDefaults } from "../film-unfold/params";
import { DEMO } from "./demo";
import { ElView, GroundView, H0, W0, buildClock, panelParams } from "./elements";
import { params as defaults, type Params } from "./params";
import { steppedTime, type TextFx } from "../../studio/textfx";
import { TextFxDefs } from "../../studio/TextFxDefs";
import { ensureFont } from "../../studio/fonts";

/** the library faces the film's words are set in (fonts.ts), loaded once each; drawn again when they're in, so a
    title's width is measured in its own face */
function useFaces(families: string[]) {
  const [, set] = useState(0);
  const key = families.join("|");
  useEffect(() => {
    if (!key) return;
    let live = true;
    Promise.all(key.split("|").map((f) => ensureFont(f))).then(() => live && set((n) => n + 1));
    return () => {
      live = false;
    };
  }, [key]);
}

/** a panel's measuring (the product's own panel is fetched and laid out off the frame), told to the film */
function PanelProbe({ e, accent, onState }: { e: El; accent: string; onState: (id: string, s: PanelState) => void }) {
  const p = useMemo(() => panelParams(e.c, accent, unfoldDefaults), [e.c, accent]);
  const P = usePanel(p);
  useEffect(() => onState(e.id, P), [P.G, P.html, P.captured]); // eslint-disable-line react-hooks/exhaustive-deps
  return P.probe;
}

/** The world the film is drawn in, in the frame's shape: 1920×1080 in a 16:9 frame, taller in a narrower one (1920 wide)
    and wider in a wider one (1080 tall). The scenes are laid out round its middle, so another shape shows the same film
    edge to edge (its grounds fill the frame) instead of a 16:9 box in it. */
function useWorld(box: RefObject<HTMLDivElement | null>) {
  const [a, setA] = useState(W0 / H0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => el.clientWidth > 0 && el.clientHeight > 0 && setA(el.clientWidth / el.clientHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box]);
  const r = W0 / H0;
  return Math.abs(a - r) < 0.01 ? { w: W0, h: H0 } : a < r ? { w: W0, h: Math.round(W0 / a) } : { w: Math.round(H0 * a), h: H0 };
}

export default function FlowFilm({ p = defaults }: { p?: Params }) {
  useFonts();
  const box = useRef<HTMLDivElement>(null);
  const world = useWorld(box);
  const flow = useMemo<Flow>(() => {
    try {
      return p.spec ? (JSON.parse(p.spec) as Flow) : DEMO;
    } catch {
      return DEMO;
    }
  }, [p.spec]);
  const g = useMemo(() => compose(flow), [flow]);
  useFaces(useMemo(() => [...new Set(g.els.map((e) => e.c?.family).filter((x): x is string => typeof x === "string"))], [g]));
  const t = useClock(g.dur);
  const tr = useMemo(() => new Map<string, Tracks>(g.els.map((e) => [e.id, tracks(e)])), [g]);
  const [panels, setPanels] = useState<Record<string, PanelState>>({});
  const onState = useCallback((id: string, s: PanelState) => setPanels((x) => ({ ...x, [id]: s })), []);
  const panelEls = useMemo(() => g.els.filter((e) => e.kind === "panel"), [g]);
  const pp = useMemo(() => Object.fromEntries(panelEls.map((e) => [e.id, panelParams(e.c, g.accent, unfoldDefaults)])), [panelEls, g.accent]);

  // where the camera looks while it follows a panel: the unfold's own framing of it (its growing edge), placed where
  // the panel is in the world
  const panelsRef = useRef(panels);
  panelsRef.current = panels;
  const focus = useCallback(
    (id: string, at: number): View | null => {
      const P = panelsRef.current[id];
      const k0 = tr.get(id);
      if (!P || !k0) return null;
      const s = sample(k0, at);
      const G = P.G;
      const [x, y, z] = target(G, zooms(G), buildClock(s.build));
      const k = s.w / G.pill.h;
      return { x: s.x + (x - (G.pill.left + G.pill.h / 2)) * k, y: s.y + (y - (G.pill.top + G.pill.h / 2)) * k, z: z / k, rx: 0, ry: 0, rz: 0 };
    },
    [tr],
  );
  const v = camAt(g.cam, t, focus, g.lag, g.square);
  const v0 = camAt(g.cam, Math.max(0, t - 1 / 60), focus, g.lag, g.square);
  const view = `translate(${world.w / 2}px, ${world.h / 2}px) rotateZ(${v.rz}deg) rotateX(${v.rx}deg) rotateY(${v.ry}deg) scale(${v.z}) translate(${-v.x}px, ${-v.y}px)`;
  const shift = { x: -(v.x - W0 / 2) * 0.06 * v.z, y: -(v.y - H0 / 2) * 0.06 * v.z };
  const live = alive(g, t);
  // the effects alive now and how strong (their element's opacity: 0 → 1 at the cut → 0)
  const fx = { burn: 0, glitch: 0, chroma: 0, flash: 0 } as Record<string, number>;
  for (const e of live) if (e.kind === "fx") fx[String(e.c?.fx)] = sample(tr.get(e.id)!, t).o;
  const fxSeed = Math.floor(t * 24);
  // motion blur: how far an element moved on screen since the frame before (a little, only when it's fast). What the
  // camera follows is what the eye tracks: only its own moves blur it, never the camera's (a pan keeps its subject sharp)
  const tracked = followed(g.cam, t);
  const mbOf = (e: El) => {
    const k = tr.get(e.id)!;
    const a = sample(k, t);
    const b = sample(k, Math.max(0, t - 1 / 60));
    // (a component being built is what the camera is on all through its scene: tracked too)
    const own = e.id === tracked || e.kind === "assembly";
    // (what's the camera's own move counts for a third: a camera easing between framings shouldn't smear what it
    // shows; a thing that moves itself blurs by its whole speed)
    const ox = (a.x - b.x) * v.z;
    const oy = (a.y - b.y) * v.z;
    const sx = own ? ox : ox + ((a.x - v.x) * v.z - (b.x - v0.x) * v0.z - ox) * 0.35;
    const sy = own ? oy : oy + ((a.y - v.y) * v.z - (b.y - v0.y) * v0.z - oy) * 0.35;
    const ds = own ? Math.abs(a.w - b.w) * v.z : Math.abs(a.w - b.w) * v.z + Math.abs(a.w * v.z - b.w * v0.z - (a.w - b.w) * v.z) * 0.35;
    return Math.min(5, Math.max(0, (Math.hypot(sx, sy) + ds * 0.5 - 6) * 0.12));
  };
  return (
    <div ref={box} style={{ position: "absolute", inset: 0 }}>
    <Stage background="#000" w={world.w} h={world.h}>
      <TextFxDefs />
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
        <defs>
          {/* an ink bleed's edge: the disc's rim pushed about by turbulence */}
          <filter id="flow-ink" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="4" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="140" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          {/* a glitch: bands torn sideways (a new tear every frame on the 24s), the channels pulled apart */}
          <filter id="flow-glitch" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0 0.045" numOctaves="1" seed={fxSeed} result="bands" />
            <feDisplacementMap in="SourceGraphic" in2="bands" scale={(140 * fx.glitch).toFixed(1)} xChannelSelector="R" yChannelSelector="B" result="torn" />
            <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feOffset in="r" dx={(18 * fx.glitch).toFixed(1)} result="r2" />
            <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="gb" />
            <feBlend in="r2" in2="gb" mode="screen" />
          </filter>
          {/* chromatic aberration: red and blue pulled apart round the cut */}
          <filter id="flow-chroma" x="-5%" y="-5%" width="110%" height="110%">
            <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feOffset in="r" dx={(-26 * fx.chroma).toFixed(1)} result="r2" />
            <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
            <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
            <feOffset in="b" dx={(26 * fx.chroma).toFixed(1)} result="b2" />
            <feBlend in="r2" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="b2" mode="screen" />
          </filter>
        </defs>
      </svg>
      {groundsAt(g.grounds, t).map(({ g: gr, k }, i) => (
        <div key={`g${i}-${JSON.stringify(gr)}`} style={{ position: "absolute", inset: 0, opacity: k }}>
          <GroundView g={gr} t={t} accent={g.accent} shift={shift} cam={v} />
        </div>
      ))}
      {panelEls.map((e) => (
        <PanelProbe key={e.id} e={e} accent={g.accent} onState={onState} />
      ))}
      <div style={{ position: "absolute", inset: 0, perspective: 2200, perspectiveOrigin: "50% 50%" }}>
        <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: view, filter: fx.glitch > 0.01 ? "url(#flow-glitch)" : fx.chroma > 0.01 ? "url(#flow-chroma)" : undefined }}>
          {live
            .filter((e) => !e.screen)
            .map((e) => (
              <ElView key={e.id} e={e} p={sample(tr.get(e.id)!, steppedTime(t, e.c?.fx as TextFx | undefined))} t={t} mb={mbOf(e)} accent={g.accent} panel={panels[e.id]} panelP={pp[e.id]} zHand={v.z} />
            ))}
        </div>
      </div>
      <Bands k={dofAt(g.dof, t)} />
      {/* the transition engine's effects over the frame, peaking at their cut */}
      {fx.burn > 0.01 && <div style={{ position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "screen", opacity: fx.burn, background: `radial-gradient(60% 80% at ${30 + 40 * fx.burn}% 60%, rgba(255,214,140,1), rgba(255,120,40,0.75) 35%, rgba(170,40,10,0.35) 60%, transparent 80%), radial-gradient(40% 50% at 80% 20%, rgba(255,240,200,0.9), transparent 70%)` }} />}
      {fx.flash > 0.01 && <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "#fff", opacity: Math.min(1, fx.flash * 1.15) }} />}
    </Stage>
    </div>
  );
}
