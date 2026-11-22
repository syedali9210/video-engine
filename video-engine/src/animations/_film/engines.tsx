// The engines drawn (src/studio/engines.ts says what): dither, cartoon, motion graphics in panels, and embeds of any of
// them in styled frames. Each fills the box it's given and is a pure function of the clock (frame-exact for export).
import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { rng, type CartoonSpec, type DitherSpec, type EmbedSpec, type EngineSpec, type GeometrySpec, type MographSpec, type Shape } from "../../studio/engines";
import { SWEEP, along } from "../../studio/decide";
import { MEASURED } from "../../studio/styles";
import { satinField } from "../../studio/field";
import { SatinView } from "./satin";

const ease = (u: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
const inOut = (u: number) => {
  const x = Math.max(0, Math.min(1, u));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const back = (u: number) => {
  const x = Math.max(0, Math.min(1, u));
  return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
};
const rgb = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** a seeded wobble: the same at the same (i, frame), so lines boil on eights, not every frame */
const wob = (i: number, k: number, seed: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233 + seed * 3.7) * 43758.5453;
  return x - Math.floor(x) - 0.5;
};

/* ---------------- dither ---------------- */

const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map((v) => (v + 0.5) / 64);

/** how light the subject is at (u, v) (−1…1 down the height, wider across), t seconds in */
function lightAt(d: DitherSpec, u: number, v: number, t: number): number {
  const s = d.subject;
  const open = ease(t / 1.6);
  if (s === "butterfly") {
    // its wings: the butterfly curve, folded shut at first, opening, then flapping; eyespots, a dark body
    const flap = open < 1 ? 0.12 + 0.88 * open : 0.74 + 0.26 * Math.cos((t - 1.6) * 4.6);
    const x = u / Math.max(0.06, flap);
    const y = -v + 0.15;
    const r = Math.hypot(x, y);
    const th = Math.atan2(y, Math.abs(x));
    const R = 0.21 * d.wing * (Math.exp(Math.sin(th)) - 2 * Math.cos(4 * th) + Math.sin((2 * th - Math.PI) / 24) ** 5);
    if (Math.abs(u) < 0.025 && Math.abs(v) < 0.42) return 0.06;
    if (r > R) return 0;
    const spot = Math.hypot(Math.abs(x) - 0.33, y - 0.18) < 0.09 || Math.hypot(Math.abs(x) - 0.22, y + 0.28) < 0.06 ? 0.1 : 0;
    return Math.max(0, Math.min(1, 1.1 - 0.5 * (r / R) + 0.2 * Math.sin(th * 6) * (r / R) - spot * 6));
  }
  if (s === "flower") {
    // petals unfolding from a bud, an inner ring after the outer, the centre a dotted disc
    const r = Math.hypot(u, v);
    const th = Math.atan2(v, u) + t * d.spin;
    const disc = 0.1 + 0.03 * open;
    if (r < disc) return 0.25 + 0.5 * ((Math.floor((u + 1) * 40) + Math.floor((v + 1) * 40)) % 2);
    let best = 0;
    const rings: [number, number, number, number][] = [[d.petals, 0.82, 0, 0], ...(d.layers > 1 ? [[d.petals, 0.5, 0.35, Math.PI / d.petals] as [number, number, number, number]] : [])];
    for (const [n, len, lag, rot] of rings) {
      const o = ease((t - lag) / 1.7);
      const L = disc + (len - disc) * o;
      const a = (((th + rot) % ((2 * Math.PI) / n)) + (2 * Math.PI) / n) % ((2 * Math.PI) / n) - Math.PI / n;
      const w = (0.12 + 0.26 * o) * Math.sin(Math.PI * Math.min(1, (r - disc * 0.6) / Math.max(0.01, L - disc * 0.6))) ** 0.8;
      if (r < L && Math.abs(a) < w) best = Math.max(best, 0.35 + 0.55 * (r / L) - 0.4 * (Math.abs(a) / Math.max(0.01, w)) ** 2 + (len < 0.6 ? 0.1 : 0));
    }
    return Math.max(0, Math.min(1, best));
  }
  if (s === "orb") {
    // a lit sphere turning, bands across it, the light coming round
    const R = 0.15 + 0.65 * open;
    const x = u / R;
    const y = v / R;
    const d = x * x + y * y;
    if (d > 1) return 0.04 * Math.exp(-(Math.sqrt(d) - 1) * 6);
    const z = Math.sqrt(1 - d);
    const lx = Math.cos(t * 0.6) * 0.6;
    const ly = -0.45;
    const lz = 0.66;
    const dif = Math.max(0, x * lx + y * ly + z * lz);
    const bands = 0.12 * Math.sin(Math.asin(y) * 9 + t * 1.4);
    return Math.max(0, Math.min(1, 0.08 + 0.9 * dif + bands * dif));
  }
  // ripple: rings opening from the middle, fading out
  const r = Math.hypot(u, v);
  return Math.max(0, (0.5 + 0.5 * Math.sin(r * 22 - t * 5)) * Math.exp(-r * 1.6) * Math.min(1, t * 1.2));
}

export function DitherView({ s, t, w, h }: { s: DitherSpec; t: number; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const gw = Math.max(16, Math.round(w / s.cell));
  const gh = Math.max(9, Math.round(h / s.cell));
  useLayoutEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext("2d");
    if (!cv || !g) return;
    const img = g.createImageData(gw, gh);
    const ink = rgb(s.ink);
    const paper = rgb(s.paper);
    const tt = Math.max(0, t - s.t0);
    const asp = gw / gh;
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const u = ((x + 0.5) / gw - 0.5) * 2 * asp;
        const v = ((y + 0.5) / gh - 0.5) * 2;
        const L = lightAt(s, u * 1.05, v * 1.05, tt);
        const on = L > BAYER[(y % 8) * 8 + (x % 8)];
        const c = on ? ink : paper;
        const i = (y * gw + x) * 4;
        img.data[i] = c[0];
        img.data[i + 1] = c[1];
        img.data[i + 2] = c[2];
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  });
  return <canvas ref={ref} width={gw} height={gh} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", imageRendering: "pixelated" }} />;
}

/* ---------------- cartoon ---------------- */

/** a closed wobbly loop round (cx, cy): a hand-drawn ring, boiling on eights */
function loop(cx: number, cy: number, rx: number, ry: number, k: number, seed: number, amp = 6) {
  const pts: string[] = [];
  for (let j = 0; j <= 48; j++) {
    const a = (j / 48) * Math.PI * 2;
    const r = 1 + (wob(j % 48, k, seed) * amp) / Math.max(rx, 40);
    pts.push(`${(cx + Math.cos(a) * rx * r).toFixed(1)},${(cy + Math.sin(a) * ry * r).toFixed(1)}`);
  }
  return `M${pts.join(" L")}Z`;
}
/** a flower's outline as one line (petals round a middle), for drawing on */
function flowerPath(cx: number, cy: number, R: number, n: number, k: number, seed: number) {
  let d = "";
  for (let i = 0; i <= n * 24; i++) {
    const a = (i / (n * 24)) * Math.PI * 2;
    const r = R * (0.55 + 0.45 * Math.abs(Math.sin((a * n) / 2))) * (1 + wob(i % (n * 24), k, seed) * 0.03);
    d += `${i ? "L" : "M"}${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }
  return d + "Z";
}
/** squash and stretch as a thing pops in */
const pop = (u: number): string => {
  const x = Math.max(0, Math.min(1, u));
  const s = back(x);
  const st = 1 + 0.18 * Math.sin(x * Math.PI) * (1 - x);
  return `scale(${(s * st).toFixed(3)}, ${(s / st).toFixed(3)})`;
};

export function CartoonView({ s, t }: { s: CartoonSpec; t: number }) {
  const tt = Math.max(0, t - s.t0);
  const k = Math.floor(tt * 8);
  const W = 1920;
  const H = 1080;
  const cx = W / 2;
  const cy = H / 2;
  const lines: ReactNode[] = [];
  if (s.pattern === "rings")
    for (let i = 0; i < 14; i++) lines.push(<path key={i} d={loop(s.ring[0] * W, s.ring[1] * H, 90 + i * 120 + ((tt * 30) % 120), 55 + i * 78 + ((tt * 20) % 78), k, s.seed + i, s.wobble)} fill="none" stroke={s.lines} strokeWidth={9} />);
  else
    for (let i = -10; i < 22; i++) {
      let d = "";
      for (let j = 0; j <= 40; j++) {
        const x = -200 + j * 60;
        const y = i * 70 + x * s.slope + Math.sin(j * 0.6 + i) * 14 + wob(j, k, s.seed + i) * s.wobble - ((tt * 40) % 70);
        d += `${j ? "L" : "M"}${x},${y.toFixed(1)}`;
      }
      lines.push(<path key={i} d={d} fill="none" stroke={s.lines} strokeWidth={9} strokeLinecap="round" />);
    }
  let subject: ReactNode = null;
  if (s.subject === "flower") {
    // one white line drawing itself into a flower, then breathing
    const d = flowerPath(cx, cy, 150, s.petals, k, s.seed);
    const len = 2600;
    const on = ease(tt / 1.8);
    subject = <path d={d} fill="none" stroke={s.ink} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={len * (1 - on)} transform={`rotate(${(-20 * (1 - on)).toFixed(1)} ${cx} ${cy})`} />;
  } else if (s.subject === "blob") {
    // a blob icon popping in, a flower in it, then its arrow bumping on
    const a = Math.min(1, tt / 0.55);
    const b = Math.min(1, Math.max(0, (tt - 1.1) / 0.45));
    subject = (
      <g>
        <g style={{ transformOrigin: `${cx}px ${cy}px`, transform: pop(a) }}>
          <path d={loop(cx, cy, 190, 175, k, s.seed, 18)} fill={s.fills[1]} />
          <path d={flowerPath(cx, cy, 105, s.petals, k, s.seed + 3)} fill={s.fills[4]} />
          <circle cx={cx} cy={cy} r={34} fill={s.fills[3]} />
        </g>
        {b > 0 && (
          <g style={{ transformOrigin: `${cx - 20}px ${cy + 70}px`, transform: `${pop(b)} rotate(${(-22 * (1 - b)).toFixed(1)}deg)` }}>
            <path d={loop(cx - 20, cy + 70, 115, 80, k, s.seed + 9, 14)} fill="#e0402f" transform={`rotate(-28 ${cx - 20} ${cy + 70})`} />
            <path d={`M${cx - 60},${cy + 74} L${cx + 20},${cy + 70} M${cx - 8},${cy + 44} L${cx + 22},${cy + 70} L${cx - 6},${cy + 98}`} fill="none" stroke="#fff" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
      </g>
    );
  }
  // the generated pieces round the middle: cards popping in, flowers drawing themselves in outline, blobs wobbling in
  const items = s.items.map((it, i) => {
    const x = it.x * W;
    const y = it.y * H;
    const w = it.w * W;
    const h = it.h * H;
    const u = Math.min(1, Math.max(0, (tt - it.at) / 0.5));
    if (u <= 0) return null;
    if (it.kind === "card")
      return (
        <g key={i} style={{ transformOrigin: `${x}px ${y}px`, transform: `${pop(u)} rotate(${(it.turn + wob(i, Math.floor(k / 4), s.seed) * 4).toFixed(1)}deg)` }}>
          <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={10} fill={s.fills[it.fill]} />
          <path d={loop(x, y, w * 0.28, h * 0.24, k, s.seed + i, 8)} fill="none" stroke={s.fills[4]} strokeWidth={8} />
        </g>
      );
    if (it.kind === "blob")
      return (
        <g key={i} style={{ transformOrigin: `${x}px ${y}px`, transform: pop(u) }}>
          <path d={loop(x, y, w * 0.6, w * 0.55, k, s.seed + 40 + i, 10)} fill={s.fills[1]} />
          <circle cx={x} cy={y} r={w * 0.16} fill={s.fills[3]} />
        </g>
      );
    const on = ease((tt - it.at) / 0.9);
    return <path key={i} d={flowerPath(x, y, w * 0.8, it.petals, k, s.seed + 20 + i)} fill="none" stroke={s.fills[2]} strokeWidth={6} strokeDasharray={1400} strokeDashoffset={1400 * (1 - on)} />;
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
      <rect width={W} height={H} fill={s.ground} />
      {lines}
      {items}
      {subject}
    </svg>
  );
}

/* ---------------- motion graphics in panels ---------------- */

/** a shape in a panel, popping in, filled with a moving gradient (the light end of the brand's ramp on a dark panel, the
    deep end on a light one): never a flat shape */
function ShapeIn({ shape, ramp, u, t, phase, id }: { shape: Shape; ramp: string[]; u: number; t: number; phase: number; id: string }) {
  const s = back(u);
  const box: CSSProperties = { position: "absolute", left: "50%", top: "50%", transform: `translate(-50%, -50%) scale(${s.toFixed(3)})`, opacity: Math.min(1, u * 2) };
  const ang = 40 + 16 * Math.sin(0.45 * t + phase);
  const css = (a: number, b: number) => `linear-gradient(${ang.toFixed(1)}deg, ${along(ramp, a)}, ${along(ramp, b)})`;
  const k = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.32 * t - phase);
  const grad = (
    <defs>
      <MovingGradient id={id} ramp={ramp} t={t} phase={phase} span={0.75} />
    </defs>
  );
  if (shape === "flower")
    return (
      <svg viewBox="-100 -100 200 200" style={{ ...box, width: "62%", maxWidth: 200 }}>
        {grad}
        <path d={flowerPath(0, 0, 90, 8, 0, 1)} fill={`url(#${id})`} transform={`rotate(${(u * 40).toFixed(1)})`} />
      </svg>
    );
  if (shape === "moons")
    return (
      <svg viewBox="0 0 200 120" style={{ ...box, width: "70%", maxWidth: 240 }}>
        {grad}
        <path d="M60 0 A60 60 0 0 0 60 120 Z M120 0 A60 60 0 0 0 120 120 Z M180 0 A60 60 0 0 0 180 120 Z" fill={`url(#${id})`} />
      </svg>
    );
  if (shape === "question")
    return (
      <div style={{ ...box, width: 150, height: 150, background: css(0.1 + k * 0.3, 0.5 + k * 0.3), color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: '"Geist", system-ui, sans-serif', fontWeight: 700, fontSize: 96, boxShadow: "0 10px 30px rgba(0,0,0,0.18)" }}>?</div>
    );
  if (shape === "circle") return <div style={{ ...box, width: 220, height: 220, borderRadius: "50%", background: css(k * 0.35, 0.55 + k * 0.45) }} />;
  return null;
}

/** a panel dark enough that its shape should lead with the ramp's light end */
const darkOf = (c: string) => {
  const [r, g, b] = rgb(c);
  return (r * 299 + g * 587 + b * 114) / 1000 < 115;
};

export function MographView({ s, t, w, h }: { s: MographSpec; t: number; w: number; h: number }) {
  // the beat we're in, and how far the change into it has gone (0.6 s, strong at both ends)
  const i = Math.max(0, s.beats.findLastIndex((b) => b.at <= t));
  const cur = s.beats[i];
  const prev = s.beats[Math.max(0, i - 1)];
  const u = i === 0 ? ease((t - cur.at) / 0.6) : inOut((t - cur.at) / 0.6);
  const n = Math.max(cur.widths.length, prev.widths.length);
  const wOf = (b: typeof cur, j: number) => b.widths[j] ?? 0;
  const widths = Array.from({ length: n }, (_, j) => (i === 0 ? wOf(cur, j) : wOf(prev, j) + (wOf(cur, j) - wOf(prev, j)) * u));
  let x = i === 0 ? (1 - u) * w * 0.3 : 0;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: (cur.panels[0] ?? prev.panels[0]).fill }}>
      {widths.map((f, j) => {
        const p = cur.panels[j] ?? prev.panels[j];
        const pw = f * w;
        const left = x;
        x += pw;
        if (!p || pw < 1) return null;
        const into = Math.max(0, Math.min(1, (t - cur.at - 0.25 - j * 0.08) / 0.5));
        const bg = p.src ? `center / cover no-repeat url("${p.src}")` : p.to ? `linear-gradient(180deg, ${p.fill}, ${p.to})` : p.fill;
        const pressK = cur.press === j ? Math.max(0, 1 - Math.abs(t - cur.at - 0.95) / 0.12) : 0;
        const sel = cur.select === j ? ease((t - cur.at - 0.6) / 0.35) : 0;
        return (
          <div key={j} style={{ position: "absolute", left, top: 0, width: pw, height: h, background: bg, overflow: "hidden" }}>
            <ShapeIn shape={p.shape} ramp={darkOf(p.fill) || p.src ? [...s.hero].reverse() : s.hero} u={into} t={t} phase={j * 0.8} id={`mg${s.seed}_${i}_${j}`} />
            {p.label && (
              <div style={{ position: "absolute", left: "50%", top: "50%", transform: `translate(-50%, -50%) scale(${(1 - 0.05 * pressK).toFixed(3)})`, background: "#fff", color: "#111", padding: "14px 22px", fontFamily: '"Instrument Serif", Georgia, serif', fontSize: 40, whiteSpace: "nowrap", opacity: Math.min(1, into * 2), boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
                {p.label.slice(0, Math.ceil(p.label.length * Math.min(1, into * 1.6)))} →
              </div>
            )}
            {sel > 0 && <div style={{ position: "absolute", inset: `${(14 + (1 - sel) * 10).toFixed(1)}%`, border: "2px solid #fff", opacity: sel, boxShadow: "0 0 0 1px rgba(0,0,0,0.08)" }} />}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- geometry (the deconstruct film's moves, as measured) ---------------- */

const SANS = '"Geist", "Inter", system-ui, sans-serif';
const c01 = (u: number) => Math.max(0, Math.min(1, u));
/** the measured curves (styles.ts MEASURED says which move took which) */
const EZ = {
  outQuint: (u: number) => 1 - (1 - c01(u)) ** 5,
  outQuad: (u: number) => 1 - (1 - c01(u)) ** 2,
  inCubic: (u: number) => c01(u) ** 3,
  inQuad: (u: number) => c01(u) ** 2,
  inOutCubic: (u: number) => {
    const x = c01(u);
    return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
  },
};

/** A moving gradient: a diagonal through a stretch of a ramp, the stretch sliding with time and with where the shape
    is (`phase`: a wave along a row), the diagonal turning slowly. Every shape is filled with one; none is flat. */
export function MovingGradient({ id, ramp, t, phase = 0, angle = 40, speed = 0.32, span = 0.7 }: { id: string; ramp: string[]; t: number; phase?: number; angle?: number; speed?: number; span?: number }) {
  const u = 0.5 + 0.5 * Math.sin(2 * Math.PI * speed * t - phase);
  const a = (1 - span) * u;
  const ang = angle + 16 * Math.sin(0.45 * t + phase * 0.7);
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="1" gradientTransform={`rotate(${ang.toFixed(2)} 0.5 0.5)`}>
      <stop offset="0" stopColor={along(ramp, a)} />
      <stop offset="0.5" stopColor={along(ramp, a + span / 2)} />
      <stop offset="1" stopColor={along(ramp, a + span)} />
    </linearGradient>
  );
}
/** a squircle (the reference's blob), breathing a little */
function squircle(cx: number, cy: number, R: number, t: number) {
  let d = "";
  for (let j = 0; j <= 72; j++) {
    const th = (j / 72) * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const k = 1 / Math.pow(Math.abs(c) ** 4 + Math.abs(s) ** 4, 0.25);
    const r = R * k * 0.92 * (1 + 0.03 * Math.sin(3 * th + t * 1.6));
    d += `${j ? "L" : "M"}${(cx + c * r).toFixed(1)},${(cy + s * r).toFixed(1)}`;
  }
  return d + "Z";
}

export function GeometryView({ s, t }: { s: GeometrySpec; t: number }) {
  const W = 1920;
  const H = 1080;
  const M = MEASURED;
  const r = rng(s.seed + 3);
  const defs: ReactNode[] = [];
  const parts: ReactNode[] = [];
  const act = s.acts.find((a) => t >= a.at && t < a.at + a.dur) ?? (t >= s.t0 ? s.acts[s.acts.length - 1] : null);
  const gid = `geo${s.seed}`;
  if (act) {
    const tt = t - act.at;
    // the dots: sized and spaced as measured (a diameter of 0.066 of the frame, 0.08 apart), a tight cluster spreading
    // into the row on an ease-out (0.83 s, quint) and drifting on; each its own gradient, the phase travelling along
    if (act.kind === "dots" || act.kind === "bars") {
      const n = Math.max(act.n, 14);
      const R = 0.033 * W;
      const pitch = 0.08 * W;
      const spread = act.kind === "dots" ? EZ.outQuint(tt / M.dotsSpread) : 1;
      const pop = act.kind === "dots" ? EZ.outQuint(tt / 0.18) : 1;
      const drift = act.kind === "dots" ? -tt * 40 : -M.dotsSpread * 40 - tt * 60;
      const xOf = (i: number) => W / 2 + (i - (n - 1) / 2) * pitch * (0.22 + 0.78 * spread) + drift;
      // (a window of the ramp, not all of it, so neighbours sit at different points between its ends: the reference's
      // dots and bars alternate orange and yellow along the row, the alternation travelling)
      for (let i = 0; i < n; i++) defs.push(<MovingGradient key={`d${i}`} id={`${gid}d${i}`} ramp={s.data} t={t} phase={i * 1.1} span={0.6} />);
      if (act.kind === "dots") {
        for (let i = 0; i < n; i++) parts.push(<circle key={i} cx={xOf(i)} cy={H * 0.51} r={R * pop} fill={`url(#${gid}d${i})`} />);
      } else {
        // the bars: each dot stretching into its bar of a diagonal staircase (the first few hanging from the top, the
        // rest stepping down), in 0.27 s accelerating; held, the band drifting; then drawn back up in 0.33 s
        const grow = (i: number) => EZ.inQuad((tt - i * 0.012) / M.barsIn);
        const back = (i: number) => EZ.inOutCubic((tt - M.barsIn - M.barsHold - i * 0.01) / M.barsOut);
        const band = tt * 70;
        for (let i = 0; i < n; i++) {
          const x = xOf(i);
          const top = Math.max(0, (i - 5) * 0.075 * H) + band * 0.4;
          const bottom = 0.18 * H + i * 0.085 * H + band;
          const g = grow(i);
          const y0 = H * 0.51 - R + (top - (H * 0.51 - R)) * g;
          const y1base = H * 0.51 + R + (bottom - (H * 0.51 + R)) * g;
          const y1 = y1base - (y1base - y0) * back(i);
          if (y1 - y0 < 1) continue;
          const rr = Math.max(8, R * (1 - g));
          parts.push(<rect key={i} x={x - R} y={y0} width={R * 2} height={Math.max(2, y1 - y0)} rx={Math.min(rr, (y1 - y0) / 2)} fill={`url(#${gid}d${i})`} />);
        }
      }
    } else if (act.kind === "numbers") {
      // the figures: a tight column, huge, cut by the frame's right edge, rising on an ease-out (1.5 s, quad), held,
      // then leaving upward on an accelerating ease-in (0.77 s, cubic); a star and words typed beside it
      const vals = act.values.length ? act.values : ["-$14.50", "-$23.90", "-$7.97"];
      const rise = (1 - EZ.outQuad(tt / M.figuresIn)) * H * 0.75;
      const leave = EZ.inCubic((tt - M.figuresIn - M.figuresHold) / M.figuresOut) * H * 1.05;
      vals.forEach((v, i) => {
        parts.push(
          <text key={`n${i}`} x={W * 0.57} y={H * 0.33 + i * H * 0.23 + rise - leave} fontFamily={SANS} fontSize={H * 0.215} fontWeight={500} letterSpacing={-H * 0.215 * 0.045} fill={s.ink}>
            {v}
          </text>,
        );
      });
      // the words beside it, one after another, each typed at the reference's ~19 letters a second
      const per = act.dur / Math.max(1, act.words.length);
      const k = Math.min(act.words.length - 1, Math.floor(tt / per));
      const word = act.words[k] ?? "";
      const typed = word.slice(0, Math.max(0, Math.floor((tt - k * per) * M.typeCps)));
      parts.push(
        <g key="star" transform={`translate(${W * 0.09} ${H * 0.5}) scale(${EZ.outQuint(tt / 0.3)})`}>
          <path d="M0,-30 C4,-7 7,-4 30,0 C7,4 4,7 0,30 C-4,7 -7,4 -30,0 C-7,-4 -4,-7 0,-30Z" fill={s.ink} />
        </g>,
        <text key="w" x={W * 0.135} y={H * 0.5 + 13} fontFamily={SANS} fontSize={36} fill={s.ink} opacity={0.62} letterSpacing={-0.6}>
          {typed}
        </text>,
      );
    } else if (act.kind === "dashes") {
      // dashes streaming left to right, each at its own speed and blurred by it, in the brand's gradient
      for (let i = 0; i < act.n; i++) {
        const sp = 900 + r() * 1300;
        const len = 70 + r() * 130;
        const y = H * (0.2 + r() * 0.6);
        const delay = r() * act.dur * 0.55;
        const x = -len + (t - act.at - delay) * sp;
        if (x < -len || x > W + len) continue;
        defs.push(<MovingGradient key={`h${i}`} id={`${gid}h${i}`} ramp={s.hero.slice(0, 3)} t={t} phase={i} angle={0} span={0.8} />);
        parts.push(<rect key={i} x={x} y={y} width={len} height={22} rx={11} fill={`url(#${gid}h${i})`} filter={`url(#${gid}mb${sp > 1500 ? 2 : 1})`} />);
      }
    } else if (act.kind === "glyphs") {
      // glyphs scattered, drifting, then gathering at the phrase's two ends as it's typed; one each side stays its
      // bracket, the rest fade as they arrive
      const g = EZ.outQuint((tt - 0.35) / 0.6);
      const ph = act.phrase;
      for (let i = 0; i < act.n; i++) {
        const sx = W * (0.15 + r() * 0.7);
        const sy = H * (0.15 + r() * 0.7);
        const ch = "/</*>/·\\".charAt(Math.floor(r() * 8));
        const side = i % 2 ? 1 : -1;
        const tx = W / 2 + side * (ph.length * 12 + 44);
        const keep = i < 2;
        // (each pops in on its own beat, then drifts, until they gather)
        const born = EZ.outQuint((tt - i * 0.028) / 0.22);
        const dx = (r() - 0.5) * 90 * tt * (1 - g);
        const dy = (r() - 0.5) * 50 * tt * (1 - g);
        parts.push(
          <text key={i} x={sx + (tx - sx) * g + dx} y={sy + (H / 2 - sy) * g + dy} fontFamily={SANS} fontWeight={500} fontSize={52 * (0.4 + 0.6 * born)} fill={keep ? s.ink : i % 3 ? along(s.hero, 0.4) : along(s.data, 0.2)} opacity={born * (keep ? 0.9 : 0.85 * (1 - g))}>
            {keep && g > 0.6 ? (side < 0 ? "<" : ">") : ch}
          </text>,
        );
      }
      const shown = Math.floor(Math.max(0, tt - 0.6) * M.typeCps);
      parts.push(
        <text key="ph" x={W / 2} y={H / 2 + 14} textAnchor="middle" fontFamily={SANS} fontSize={42} fill={s.ink}>
          {ph.slice(0, shown)}
        </text>,
      );
    } else if (act.kind === "fill") {
      // the blob between two words: growing steadily (0.63 s), held while it's read, then filling the frame on an
      // accelerating ease-in (0.27 s); the frame it leaves is the brand's gradient, still moving
      const grow = c01(tt / M.blobGrow);
      const fill = EZ.inCubic((tt - M.blobGrow - M.blobHold) / M.fill);
      const R = 6 + 0.06 * W * grow + fill * Math.hypot(W, H);
      const off = Math.min(R, 0.06 * W) * 0.95 + 30;
      const fade = 1 - c01(fill * 3);
      defs.push(<MovingGradient key="orb" id={`${gid}orb`} ramp={[...s.hero].reverse()} t={t} angle={SWEEP.angle} span={SWEEP.span} speed={SWEEP.speed} />);
      parts.push(
        <text key="l" x={W / 2 - off} y={H / 2 + 24} textAnchor="end" fontFamily={SANS} fontSize={72} fontWeight={450} letterSpacing={-2} fill={s.ink} opacity={0.72 * fade}>
          {act.lead}
        </text>,
        <text key="r" x={W / 2 + off} y={H / 2 + 24} textAnchor="start" fontFamily={SANS} fontSize={72} fontWeight={450} letterSpacing={-2} fill={s.ink} opacity={0.72 * fade}>
          {act.tail}
        </text>,
        fill > 0.6 ? <rect key="all" width={W} height={H} fill={`url(#${gid}orb)`} /> : <path key="dot" d={squircle(W / 2, H / 2, R, t)} fill={`url(#${gid}orb)`} />,
      );
    }
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
      <defs>
        {defs}
        <filter id={`${gid}mb1`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="6 1.5" />
        </filter>
        <filter id={`${gid}mb2`} x="-30%" y="-50%" width="160%" height="200%">
          <feGaussianBlur stdDeviation="12 2" />
        </filter>
      </defs>
      <rect width={W} height={H} fill={s.paper} />
      {parts}
    </svg>
  );
}

/* ---------------- embeds ---------------- */

const FRAMES: Record<EmbedSpec["style"], (r: number) => CSSProperties> = {
  glass: (r) => ({ borderRadius: r, boxShadow: "0 30px 80px -20px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.35)" }),
  flat: (r) => ({ borderRadius: r * 0.4 }),
  device: (r) => ({ borderRadius: r * 1.2, boxShadow: "0 0 0 14px #111, 0 0 0 16px #2a2a2e, 0 40px 90px -20px rgba(0,0,0,0.5)" }),
  polaroid: () => ({ borderRadius: 4, boxShadow: "0 0 0 18px #fbfaf7, 0 0 0 18px #fbfaf7, 0 34px 70px -20px rgba(0,0,0,0.35)" }),
};

export function EmbedView({ s, t, w, h }: { s: EmbedSpec; t: number; w: number; h: number }) {
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {s.slots.map((sl, i) => {
        const u = ease((t - sl.at) / 0.55);
        const bw = sl.w * w;
        const bh = sl.h * h;
        return (
          <div key={i} style={{ position: "absolute", left: sl.x * w, top: sl.y * h, width: bw, height: bh, overflow: "hidden", opacity: u, transform: `translateY(${((1 - u) * 40).toFixed(1)}px) scale(${(0.94 + 0.06 * u).toFixed(3)}) rotate(${s.style === "polaroid" ? (i % 2 ? 2.5 : -2) : 0}deg)`, ...FRAMES[s.style](Math.min(bw, bh) * 0.06) }}>
            <EngineView s={sl.spec} t={t} w={bw} h={bh} />
          </div>
        );
      })}
    </div>
  );
}

/** any engine, filling a w × h box */
export function EngineView({ s, t, w, h }: { s: EngineSpec; t: number; w: number; h: number }) {
  const satin = useMemo(() => (s.engine === "satin" ? satinField(s.accent, { dark: s.dark, variant: "diagonal" }) : null), [s]);
  switch (s.engine) {
    case "dither":
      return <DitherView s={s} t={t} w={w} h={h} />;
    case "cartoon":
      return <CartoonView s={s} t={t} />;
    case "mograph":
      return <MographView s={s} t={t} w={w} h={h} />;
    case "embed":
      return <EmbedView s={s} t={t} w={w} h={h} />;
    case "geometry":
      return <GeometryView s={s} t={t} />;
    default:
      return satin ? <SatinView s={satin} t={t} /> : null;
  }
}
