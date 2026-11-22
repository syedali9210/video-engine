# Video Engine design system

How every screen, panel and dialog is built. Tokens live in [`src/design/tokens.css`](src/design/tokens.css); the
component classes in [`src/engine.css`](src/engine.css); the React primitives in `src/ui.tsx`, `src/shell.tsx`,
`src/States.tsx`, `src/Thinking.tsx` and `src/RenderCard.tsx`. Earlier design rounds are in git history.

## 1. Principles

- **The work is the loudest thing.** The chrome is near-black greys and ink (dark is the home theme; light is the same
  system on paper). A colour always means something: what's picked (blue), a kind of thing in a film (its kind colour),
  good / warning / problem, or the engine's own art (the brand gradient).
- **Regions are tones, not boxes.** The ground, a panel and the stage are three greys. In an editor the panels (the
  drawer, the stage, the timeline, the inspector) are rounded and sit on the ground with 8 px of ground between them.
  A hairline only where tone can't separate (a white poster on a white page). No outlined containers, no bevels.
- **Choices are words, not buttons.** A choice of a few is a row of words with the pick in ink and a short line under
  it. Many choices go in a menu or a grid of the same words. Where you are is a soft fill behind the row.
- **One bright button per view.** The thing to do next (Export, Use this template). Everything else is a quiet fill or
  a bare word.
- **Show the thing itself.** A template is its poster, a transition its swatch, a way to start a picture of what it
  makes. Under the picture: a name and one line.
- **Breathe.** Pages are one column (max 1320 px) with 40 px sides; sections 40 px apart; a panel's content 16 px in.
  Remove before adding: no greeting, no hero, no guide, no floating toolbar over the work.
- **Nothing on a control moves.** A hover changes tone; a press doesn't give; a mark is placed, never slid; nothing
  lifts, nudges, spins, springs or rises in. Motion belongs to the work (a film playing, the playhead) and to status
  (a ring filling). Under `prefers-reduced-motion` every duration token is 0.

## 2. Tokens

Three tiers. Components use only the semantic and component tiers, so a theme is a different set of primitives.

### 2.1 Primitives

| Group | Tokens | Notes |
|---|---|---|
| Gray | `--gray-1` … `--gray-12` | One meaning per step in both themes: 1 ground · 2 panel · 3 field · 4 hover · 5 selected · 6–8 lines (alpha) · 9 solid mark · 10 tertiary text · 11 secondary text · 12 primary text. Dark is near black (#0d0d0e ground, #151516 panel, #09090a stage), neutral; light is neutral paper. |
| Blue | `--blue-9`, `--blue-11`, `--blue-a3` | Selection, focus, the playhead. |
| Brand | `--brand-1/2/3` | Blue → violet → pink. The mark, the making ring, the Artist, posters. Never a control. |
| Status | `--green-9/11`, `--amber-9/11`, `--red-9/11` | Always with a word or a shape. |
| Space | `--space-0` … `--space-16` | A 4 px grid (0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64). Tailwind's spacing scale is the same grid. |
| Radius | `--radius-xs` 4 · `sm` 6 · `md` 8 · `lg` 10 · `xl` 12 · `2xl` 16 · `full` | Controls 8, posters and panels 12, dialogs 16. Nothing bubbly. |
| Type | `--font-ui` (Geist), `--font-code` (Geist Mono), `--font-display` (Instrument Serif), weights, tracking | The serif is for one word in a hero title, nothing else. |
| Motion | `--dur-0` … `--dur-4` (0, 90, 160, 240, 400 ms), `--ease-out`, `--ease-in-out`, `--ease-drawer` | 90 ms is a tone change under the pointer; 160 a menu or tooltip fading in. `--ease-spring` is kept as a name and is the plain ease-out: no springs. |
| Elevation | `--shadow-1` … `--shadow-4` | Only floating things cast a shadow: menus (3), dialogs (4), the dock (3). |
| Layers | `--z-sticky` 10 · `panel` 30 · `dock` 40 · `popover` 60 · `tooltip` 70 · `toast` 80 · `card` 85 | |

### 2.2 Semantic

| Role | Token | Tailwind | Use |
|---|---|---|---|
| Ground | `--bg-app` | `bg-app` | The window: sidebar, rails, editor bars. |
| Panel | `--bg-panel` | `bg-panel` | Side panels, the page sheet, the timeline. |
| Stage | `--bg-stage` | `bg-stage` | Where the work sits in an editor. |
| Subtle | `--bg-subtle` | `bg-subtle` | Fields, a quiet group, a secondary button. |
| Hover / selected | `--bg-hover`, `--bg-selected` | `bg-hover`, `bg-selected` | Rows and tiles under the pointer / picked. |
| Raised | `--bg-raised` | `bg-raised` | Menus, popovers, dialogs, the dock. |
| Inverse | `--bg-inverse`, `--text-inverse` | `bg-inverse` | The one primary button, a toast. |
| Text | `--text-1`, `--text-2`, `--text-3`, `--text-disabled` | `text-fg`, `text-fg-2`, `text-fg-3` | Every pair is AA (4.5:1) on the surfaces it sits on. |
| Lines | `--border-1`, `--border-2`, `--border-3` | `border-line`, `border-line-strong` | Hairline, divider, strong (dashed drop zones). |
| Meaning | `--selection(-text, -soft)`, `--focus`, `--success`, `--warning`, `--danger` (+ `-text`) | `bg-selection`, `text-sel-ink`, `text-good`… | |

The names the app grew up with (`--canvas`, `--surface`, `--surface-2`, `--fg-2`, `--line`, `--sel`…) are aliases of
these at the foot of `tokens.css`; new code uses the semantic names.

### 2.3 Component

`--control-h-sm` 28 · `--control-h` 32 · `--control-h-lg` 40 · `--control-radius` · `--card-radius` 12 ·
`--sidebar-w` 232 (`--sidebar-w-folded` 60) · `--rail-w` 56 · `--panel-w` 296 · `--inspector-w` 300 · `--bar-h` 48 ·
`--transport-h` 44 · `--track-h` 34 · `--ruler-h` 22 · `--option-mark-h` 2.

## 3. Layout

- **Pages** (Home, Product, Creatives, Shaders, Lab): the sidebar on the ground, the page on one rounded panel beside
  it (`.app-frame`, `.app-sheet`), its content in `.dash` (one column, 1320 px at most).
- **Home** (`Home.tsx`) is two places named as words at its top: **Templates** ("Pick a template to remix": a search,
  the kind as words — All · Generated · From real ads —, the size as words, then shelves by kind, each a row of
  posters that scrolls sideways, "See all" opening it into a grid) and **Your projects** (your film, your canvas, your
  product, what waits for your verdict, links you shared). Nothing else.
- **Sidebar** (`Sidebar`): the mark and the name, Search (⌘K), New, Inbox, the places (the one you're in on a soft
  fill), Settings at its foot. Ctrl \ folds it to glyphs (each names itself on hover).
- **The film editor** (Studio): a bar on the ground (`.editor-bar.two`) with tabs on the left — Home, the film that's
  open (its product; a click switches the screen on the devices), + for a new film from a template — and on the right
  the film's size (a word that opens a menu), History, Settings (check, voice, focus, theme, shortcuts) and **Export**
  (⌘E), the one bright button. Under it: the rail on the ground (`EditorRail`: Layers, Add, Templates, Cuts, Kit, then
  Direct), the open drawer as a panel (over the stage on a window under 1280 px), the stage (dark, rounded, the film
  alone on it), the transport and timeline as one panel under the stage, the inspector as a panel. Focus (Ctrl .)
  hides the rail, the drawer and the inspector.
- **Transport and timeline** (`Stage.tsx`): undo, redo, add a scene, ideas, match a video's timing (left); previous
  scene, play (a round bright button), next scene (centre); the time, the layers' lanes, hide the timeline (right).
  Under it a ruler in seconds and the scenes as clips placed by time (the picked one firmer), then the picked scene's
  layers' lanes.

Check every change at 390, 768, 1024, 1280, 1440 and 1920, in both themes.

## 4. Components

| Component | Where | Rules |
|---|---|---|
| Button | `ui.tsx` `Button` | `primary` (ink, one per view) · `secondary` (subtle fill) · `ghost` (bare). 8 px radius, 28/32/40 high. Hover is a tone; nothing moves. |
| Bright button | `.btn-bright` | The one thing to do next in an editor (Export): white on near black. |
| IconButton | `ui.tsx` | Bare; hover fill; pressed = selected fill. Always a tooltip with its name (and shortcut). |
| Options | `ui.tsx` `Segmented` | Words in a row, the pick in ink with a 2 px line under it, placed (not slid). Up to ~5 short options. |
| Words | `.words` / `.word` | The same at page size (Home's places, its filters). `aria-selected` or `aria-checked` draws the line. |
| Choices | `studio/Studio.tsx` `Choices` | A grid of the same words for presets (angles, moves); the pick underlined; "N more" in blue. |
| Categories | `shell.tsx` `Pills` / `CategoryChips` | Words with counts; the pick underlined. |
| Poster | `.poster` (`Home.tsx`), `Galleries.tsx` `Card` | The work itself (12 px radius, a hairline inside that firms under the pointer), a name, one or two lines. Generated templates are drawn from their own plan (`FlowPoster.tsx`). |
| Shelf | `.shelf` | A row of posters that scrolls sideways, four across on a wide page. |
| Rail | `.rail`, `.rail-item` | A glyph with its name under it; the open drawer on the selected fill. |
| Drawer | `studio/Drawers.tsx` `Drawer` | A panel: its name big at its top, a close, then its content. |
| Swatch card | `.fx-card` | A transition as a swatch in its colours with a glyph, its name, two lines; the pick ringed in ink. |
| Clip | `.tl-clip` | A scene on the timeline, placed by time, in the scene colour; the picked one firmer, ringed. |
| Take | `.take` (`FlowTools.tsx`) | A scene's new take: its render playing, what changed, what the gates did, the way back. |
| Section | `Section` (Studio, Motion) | A quiet 12.5 px title, folds, remembered; sections spaced, a hairline between. |
| Field | `controls.tsx` `field` | Subtle fill, no outline, focus ring. |
| Menu / popover | `ui.tsx` `Popover`, `MenuItem` | Raised, shadow 3, fades in. `side="right"` opens beside a sidebar trigger. |
| Dialog | `ui.tsx` `Dialog` | Raised, shadow 4, a dim behind, fades in. |
| Toast | `.toast` | Ink on the inverse, a glyph, bottom centre, 2.6 s. |

## 5. States

| State | Component | What it shows |
|---|---|---|
| Empty | `Empty` | A glyph in a soft ring (still), a title that says what will be here, one line, the step that starts it. |
| Loading a place | `Loading`, `Skeleton` | The engine's voice for a place, or the shape of what's coming with a light passing over. Never a bare spinner. |
| Making / exporting | `Making`, `RenderCard` | A ring that fills (brand gradient; spinning while unknown), a verb that changes every couple of seconds, and a quip, a short maxim or a **Tip**. Exports also show frame N of M and about how long is left, fold into a pill, and survive moving around the app. |
| Done | `RenderCard` | A tick that draws itself, the file's checks, the next step (thumbnails, a review link). |
| Problem | `Problem` (`trouble.ts` `explain`) | What happened in plain words (server down, offline, renderer missing, AI not set up, busy, out of requests, too slow), why, Try again / Settings. Never raw red text. |

The verbs and lines live in `src/quips.ts`, shuffled per session.

## 6. Motion

| What | How |
|---|---|
| Press | Nothing moves. |
| Hover | A tone change (`--dur-1`, 90 ms): a fill, a firmer hairline, ink instead of grey. No lift, no nudge, no scale. |
| Marks (option line, the fill behind where you are) | Placed where they belong at once (`useFlip` is a no-op kept for callers). |
| Appearing (menus, tooltips, dialogs, toasts, the render card) | A fade (`--dur-2`), no scale, no rise. |
| The work and status | A film playing, the playhead, the making ring, a render's bar: these move. |
| The mark | It runs its arc again when the engine finishes something (`dance`); nothing on hover. |
| Reduced motion | `--dur-*` → 0; every keyframe has a still twin; words still change, slower. |

## 7. The mark

A dot moving along an ease-out arc with two onion-skin ghosts of where it was (`Logo`, `LiveLogo`): motion, frame by
frame. Ink on whatever it sits on; on a tile (ink square, white dots) it's the app icon and the favicon. The wordmark
is "Video Engine" in Geist semibold, tracking −0.025em.

## 8. Icons

Phosphor, regular weight, 16–19 px in the chrome. Active is shown by a fill or ink, never by a filled glyph.

## 9. Voice

Plain, warm, short. Name things for what's in them ("Your work", "Add your product"). One line under a title, not a
paragraph. Waits are allowed to be a little silly; errors never are.

## 10. Do / don't

- Do separate regions by tone. Don't outline a container.
- Do use words with a line under the pick for a choice. Don't build a row of pill buttons.
- Do show the thing itself. Don't describe it in a paragraph inside a box.
- Do keep one bright button per view. Don't make two things look like the primary.
- Do change tone on hover. Don't move, scale, lift or spin a control.
- Do remove before adding. Don't put a greeting, a hero or a floating toolbar where the work goes.
- Do add a token when a value repeats. Don't hard-code a colour in a component.
