# Next steps

Where the app stands (2026-11-28) and what to do next, in order.

## Branches

| Branch | State |
| --- | --- |
| `app/canvas-desktop` | **Works.** The desktop app (Electron), the one title bar, the first infinite Canvas (videos as frames, effects as nodes wired into titles, combine), the classic timeline editor. Built on `redesign/focus-ui`, which is not in `main` yet. |
| `app/canvas-easey-wip` | **Works** (2026-11-28, not committed when this was written). The canvas is the editor: videos playing on a light grey board; a picked video's scenes unstack from the deck behind it (click again to stack them); a picked scene's parts laid out under it as themselves (titles in their face and look, pictures, shapes, the ground), boxed with handles when picked, typed into in place; a font picker like the reference's (search, recently used, every face in itself, tried live) over a font library the engine and the export draw (`studio/fonts.ts`); Properties on the left in compact rows, only while something is picked; Claude on the right, aimed at what's picked; the foot as the reference makes it (the dock and its timeline as one card, Effects / Media / Videos growing up out of the dock). Home is a file browser with projects and drafts that work like Figma's (each project a canvas of its own, opened as a tab in an app-shell bar whose sidebar toggle never moves). `/Applications/Video Engine.app` opens it with a click. Removals in `removal.md`, rounds 44 to 46. Typechecks, builds, `npm run check` passes; checked in headless Chrome at 1440×900 in both themes. |

## Run it

```bash
cd video-engine && npm install
npm run app          # the desktop app (its server from port 5190)
npm run app:bundle   # release/Video Engine.app (runs the engine from this folder: keep the folder where it is)
npm run dev          # the browser version, http://localhost:5180
```

The first time: your current video lives in your browser's storage. Open the browser version once and it joins the
canvas, which the desktop app shares (`.engine-data/board`).

## 1. The Easey-style canvas: done

What the reference video does and where each part is now:

1. **A canvas of live artboards** on a light grey ground: `BoardView.tsx` (the biggest few in view play; ⟲ in the
   dock holds them).
2. **A picked video shown scene by scene**: its scenes dealt out under it (`SceneRow`, `sceneSlots`), each the
   renderer's still, playing on its own when pointed at or picked.
3. **The dock and its timeline, one card**: `Dock.tsx` (play, play every video | pick, Videos, a title, Media, a shape,
   fit, Effects; Edit with AI (opens Claude) and Generate; the layers), the timeline beside it.
4. **Menus growing out of the dock**: Effects (`EffectsMenu.tsx`), Media, Videos, a switcher on top.
5. **An effect becomes a layer**, its row with switches and a socket: `layers.ts`, `LayerRow`.
6. **Pick whip**: drag a socket onto a title (or a video, or a scene): `BottomPanel`'s wire; chips on both bars.
7. **Timeline bars** beside the layers: `BottomPanel`.
8. **Selecting and changing fonts on the canvas**: a picked title on the board is boxed with handles, its font under
   it (`SceneGraph.tsx`); the font picker (`FontPicker.tsx`) tries each face on it as you point.
9. **The look**: `board.css` (light and dark).

## 2. Then

- **Merge:** review `redesign/focus-ui` → `app/canvas-desktop` and open a PR into `main`.
- **Share the app:** sign with a Developer ID and notarize (the bundle is signed ad hoc, for this Mac only); a Windows
  build if you want one (`npm run app` already runs there).
- **Commit and merge:** commit `app/canvas-easey-wip` (it's working now), then review `redesign/focus-ui` →
  `app/canvas-desktop` → this, and open a PR into `main`.
- **What the canvas can't edit yet that the old editor could:** a device's screen (beyond replacing it with a
  picture), the 3D camera's angle and moves, adding scenes, voice and music. Claude (right panel) can do most of it by
  asking; the old editor's code is still in `App.tsx` if any of it should come back as panels.
- **The templates like Cardboard's:** asked for in round 46, but Cardboard's window couldn't be captured that session
  (macOS returned no picture), so the section is a filtered grid of the templates' videos until it can be matched.
- **Projects:** dragging tabs to reorder them, dragging a video card onto a project, and a project's own Brand kit.
- **The Brand kit page** wasn't redesigned with the rest.
- **A phone-sized window** still gets the old phone layout (the canvas needs a desktop-sized window).
- **The menu's "Soon" effects:** Counter (a title's numbers counting up), Follow Path, Tracker, ASCII, Time
  Displacement, Sharpen, Blend (a title blended into the picture under it: the scene's layers need to share a
  stacking context with its ground). Each is listed in `board/effects.ts` with `soon: true`.
- **Fonts:** the library is 18 Google faces (`studio/fonts.ts`), loaded from Google Fonts, so an export made offline
  falls back to the role's face after 6 s; bundle the files under `public/fonts` to make exports work offline. Only a
  generated film's words scenes take a face (its other words are the film's own type); transitions as effects between
  scenes.
- **A title's look in the editor:** the Studio's Text panel doesn't show `TextLayer.fx` yet (the canvas sets it; the
  editor draws it and keeps it).
- **Tests:** combine (each generated film keeps its own plan: editing one part never re-cuts another), link / unlink
  round trips put a title back exactly, the board merge never drops a window's own video.
- **Canvas:** play every video in view at once (capped, for smoothness), snapping and alignment guides when moving
  videos, a minimap.
