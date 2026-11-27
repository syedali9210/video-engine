# Next steps

Where the app stands (2026-11-27) and what to do next, in order.

## Branches

| Branch | State |
| --- | --- |
| `app/canvas-desktop` | **Works.** The desktop app (Electron), the one title bar, the infinite Canvas (videos as frames, effects as nodes wired into titles, combine), the classic timeline editor. Typechecks, builds, `npm run check` passes; tested in the browser, in the app and as `Video Engine.app`. Built on `redesign/focus-ui`, which is not in `main` yet. |
| `app/canvas-easey-wip` | **In progress, does not compile yet.** The redesign after the Easey reference video (below): effects as layers with a drag-to-link, a bottom dock. Four files are rewritten (`src/board/effects.ts`, `previews.tsx`, `ops.ts`, `model.ts`) and `src/icons.tsx` has the effect icons; the views that use them are not. |

## Run it

```bash
cd video-engine && npm install
npm run app          # the desktop app (its server from port 5190)
npm run app:bundle   # release/Video Engine.app (runs the engine from this folder: keep the folder where it is)
npm run dev          # the browser version, http://localhost:5180
```

The first time: your current video lives in your browser's storage. Open the browser version once and it joins the
canvas, which the desktop app shares (`.engine-data/board`).

## 1. Finish the Easey-style canvas (`app/canvas-easey-wip`)

What the reference video ("Easey", by ab.works and novra.design) does, and what to copy:

1. **A canvas of live artboards** on a light grey ground; nothing else on it.
2. **Direct editing at the object:** click a title, a selection box with handles, and a font picker opens beside it
   (Search fonts, Recently used, each name in its own face). It changes live.
3. **A floating dock** at the bottom centre: play, loop | select, frame, text, image, shape, crop, pen | effects (a
   wand), with a second row of two AI buttons, **Edit with AI** and **Generate** (soft pink).
4. **One effects menu** over the dock: a two-column grid of icon pills in sections that fold (Shadow, Blur, Fill,
   Stroke · Motion · Color Correction · Stylize), ending in **Generate effect** (AI).
5. **An effect becomes a layer** in the layer list (its row: name, 3D, mask, lock, eye, and a socket).
6. **Pick whip:** drag from the effect layer's socket onto a text layer: a wire follows the pointer; dropped, both rows
   get a chip on their timeline bar ("Title copy ✕" on the effect, "Halftone ✕" on the title). ✕ takes it off.
7. **Timeline bars** to the right of every layer row.
8. **Look:** light grey canvas, white floating cards with big radii and soft shadows, light grey pill buttons, blue for
   the active tool and the selection, pink for AI and the active layer.

Done on the branch: the effect catalog in Easey's sections (Appearance: Fill, Stroke, Plate, Blur, Fade · Motion: Text
Animator, Type On, Stagger, Light Sweep, Drift, Scale, Focus Pull, Exit · Color correction: Brightness & Contrast, Hue
& Saturation, Vignette, Look · Stylize: Glow, Noise, Chromatic Aberration, Depth of Field · Generated words: Word
Entrance), each owning what it changes (`group`; a Look owns the whole grade), presets inside each, previews; effects
remember the video they belong to (`FxNode.home`, `effectsIn`); videos only on the board (`bounds`, `placeFor`);
`rowId` / `parseRow` for picking a title row.

Still to do, in this order:

1. **`src/board/BoardView.tsx`:** videos only on the board: drop the strips, nodes and wires; frames, camera, box
   select, ⌥-drag copies, double-click to the timeline, hover/pinned play (lift `pinned` to the workspace for the dock's
   play), drops (an effect onto a video: every title it fits), a `room()` that leaves the floating dock and settings
   out of fit (CSS vars `--insp`, `--dock` on the host).
2. **`src/board/Dock.tsx` (new):** the floating dock: play the picked video, select / hand, new video, add a title,
   media and templates (popovers above the dock, draggable onto the board), the effects menu (folding sections, a
   two-column grid of icon pills, the pointed-at effect's preview and line at its top, Generate effect), Edit with AI
   (the Claude chat, `ChatPanel`, on the picked video) and Generate (the Artist). Under them, the picked video's
   **layers**: its effects, then Whole video, then its titles, each row with an icon in its section's colour, a name,
   an eye (a title's `hidden`), a socket, and a timeline bar (its scene's span) holding chips of what's linked (✕
   unlinks). The pick whip: press a socket, a curve follows the pointer, rows that fit light up, release on one to link.
3. **`src/board/Inspector.tsx`:** a floating card on the right: a title (its words; a font picker like the video's:
   search, the four faces named and set in their own faces; size, weight; the Text panel's style presets; its effects
   as chips, Add effect); an effect (its preview, its presets, its settings per effect, what it's linked to, delete); a
   video, several videos (Combine), nothing (your videos, how to move around), or the Claude chat.
4. **`src/board/Workspace.tsx`:** a full-bleed board with the dock, the settings and a zoom pill (bottom left) floating
   over it; the left library goes (its three tabs are the dock's popovers); keys as now; title rows in the selection.
5. **`src/board/board.css`:** the dock, pills, layer rows, chips, the pick-whip curve, floating cards; the AI pink
   (a tint of `--brand-3`); check both themes (light is the video's look).
6. **Docs:** `DESIGN-SYSTEM.md` (a floating dock over the canvas is now the rule there: the user asked for it),
   `removal.md` (the left library and the board's strips and nodes).
7. **Check:** `npx tsc --noEmit`, `npx vite build`, the browser at 1440×900 in both themes, the app
   (`VIDEO_ENGINE_SHOT=<png> npm run app` takes a picture and quits). Remove any test board written to
   `.engine-data/board` afterwards: it's your real canvas.

## 2. Then

- **Merge:** review `redesign/focus-ui` → `app/canvas-desktop` and open a PR into `main`.
- **Share the app:** sign with a Developer ID and notarize (the bundle is signed ad hoc, for this Mac only); a Windows
  build if you want one (`npm run app` already runs there).
- **Effects the engine can't draw yet:** Halftone and Dither on titles, Shadow, and any font beyond the four faces
  (needs the renderer and the export to load the face); transitions as effects between scenes.
- **Tests:** combine (each generated film keeps its own plan: editing one part never re-cuts another), link / unlink
  round trips put a title back exactly, the board merge never drops a window's own video.
- **Canvas:** play every video in view at once (capped, for smoothness), snapping and alignment guides when moving
  videos, a minimap.
