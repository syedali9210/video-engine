// The SVG filters a title's look can call on (textfx.ts): roughened edges and blobby letters, each at three
// strengths. Sized to whatever they're on (objectBoundingBox), so a title looks the same small on the canvas and full
// size in the export. Drawn once in each renderer that draws titles (view.tsx, film-flow).
import "./textfx.css"

const LEVELS = [1, 2, 3] as const

export function TextFxDefs() {
  return (
    <svg width="0" height="0" aria-hidden style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
      <defs>
        {LEVELS.map((n) => (
          <filter key={`r${n}`} id={`tfx-rough-${n}`} x="-6%" y="-20%" width="112%" height="140%" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency={`${34 + n * 10} ${6 + n * 2}`} numOctaves={2} seed={7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={0.012 + n * 0.012} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        ))}
        {LEVELS.map((n) => (
          <filter key={`b${n}`} id={`tfx-blob-${n}`} x="-8%" y="-30%" width="116%" height="160%" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation={`${0.003 + n * 0.0035} ${0.022 + n * 0.024}`} result="b" />
            <feColorMatrix in="b" type="matrix" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${18 + n * 4} -${8 + n}`} />
          </filter>
        ))}
      </defs>
    </svg>
  )
}
