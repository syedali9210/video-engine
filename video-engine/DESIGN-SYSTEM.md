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
- **One primary button per view.** The thing to do next (New video, Export, Use this template). It's a tone, never
  black on paper or white on the dark: a dim white in the light theme, a dim black in the dark one, its words in the
  ordinary ink, with a faint edge. Everything else is a quiet fill or a bare word.
- **Show the thing itself.** A template is its own video, playing; a transition its swatch; a title style the words in
  that style. Nothing written under a template: its name shows when it's pointed at.
- **Show more when it's asked for.** A screen shows what its step needs and one line that says what it does. Details
  come a step later: a name on hover, what it is on click, the rare settings folded under "More". What's removed and
  why is in [`removal.md`](removal.md).
- **Breathe.** Pages are one column (max 1320 px) with 40 px sides; sections 40 px apart; a panel's content 16 px in.
  Remove before adding: no greeting, no guide. Home opens on your own video, playing, when there is one. Nothing
  floats over the work except the small bar over a title you've picked (it goes when the title isn't picked, or the
  video plays).
- **Controls stay still; tabs glide.** A hover changes tone; a press doesn't give; nothing lifts, nudges, spins or
  springs. The one exception is where you go: a tab's line slides to the next pick, and what the tab (or a panel, or a
  page) shows fades in with a 4 px rise. Motion otherwise belongs to the work (a film playing, the playhead) and to
  status (a ring filling). Under `prefers-reduced-motion` all of it is still.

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
| Type | `--font-ui` (Inter, optical sizes, a single-storey a and round quotes: `--font-ui-features`), `--font-code` (Geist Mono), `--font-display` (Instrument Serif), weights, tracking | Inter for every control and line. The serif is for a page's title (Templates, Brand kit), your video's name on Home and a template's name in its preview, nothing else. Numbers that change are tabular. |
| Motion | `--dur-0` … `--dur-4` (0, 90, 160, 240, 400 ms), `--dur-slide` (300 ms), `--ease-out`, `--ease-in-out`, `--ease-drawer` | 90 ms is a tone change under the pointer; 160 a menu or tooltip fading in; 300 a tab's line sliding (`--ease-drawer`). `--ease-spring` is kept as a name and is the plain ease-out: no springs. |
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
| Primary | `--bg-inverse`, `--bg-inverse-hover`, `--text-inverse`, `--primary-edge` | `bg-inverse` | The one primary button, a picked filter: a dim white on paper (#e4e4e9), a dim black on the dark (#2e2e33), the words in ink, a faint edge. (The name is old: it no longer inverts.) |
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

- **The bar** (`TitleBar.tsx`, `.titlebar`): one bar across the window on the ground, 46 px. In the desktop app it is
  the window's title bar (it drags the window; on a Mac it starts after the three window buttons, 84 px in, and moves
  back to the edge in full screen). Left: the mark (home; five quick clicks, a party), then the places as tabs, the way
  a browser keeps what's open: **Home**, **Canvas** (with how many videos are on it), **the open video** (its name: the
  timeline editor on it), **Brand kit**; then **+**, the ways to start a video (From a template · Let the Artist direct ·
  Blank video). Middle: the open place's own tools (the canvas's: pick or hand, zoom). Right: what you do with what's
  open (the editor's shape, History, ⋯ More, Claude, **Export**; the canvas's **Export**), a hairline, Search (⌘K) and
  Settings (theme, tips, shortcuts). In the desktop app ⌘1–⌘4 switch places and ⌘N starts a video; the hints show
  there only (in a browser those keys belong to the browser).
- **Pages** (Home, Brand kit, the Lab at `/?lab`): one rounded sheet under the bar with the ground's 8 px around it
  (`.app-page`).
- **The canvas** (`src/board`, `board.css`): every video on one infinite board. Three panels on the ground like the
  editor's: the **library** (Videos: Blank video, Let the Artist direct, every template playing · Effects: by kind, a
  search and the kind as a menu, each effect playing as itself · Media: your files), the **board** on the stage tone
  with a dot grid that moves with it, and the **settings** of what's picked. Two fingers or the wheel move around,
  a pinch (or ⌘ and the wheel) zooms where you point, Space or the hand (H) drags; ⇧1 fits everything, ⇧2 what's picked.
  - A **frame** is a video in its own shape, its name, length and shape over it in the chrome's own size at any zoom
    (the name alone when far out). It's its poster until you point at it for a moment: then it plays in the web player,
    one at a time (its ▶ keeps it playing). Picked, a blue ring. Double-click (or Enter, or **Edit on the timeline**)
    opens it in the video editor; picking one makes it the video Export makes.
  - Beside a frame, while it's pointed at, picked or wired, its **strip**: *Whole video*, then every title in the order
    it plays (a title of its own, or a generated film's words, marked with a sparkle), each with a socket on the
    strip's outer edge and a dot in the colour of each effect wired into it.
  - An **effect** is a **node**: a hairline of its kind's colour along its top, its name and kind, its preview (still
    until pointed at or picked), what it's set to and how many it's wired into; its input is the dot on its left. Drag
    from that dot onto a title's socket (or the other way) to wire it; drop an effect from the library onto a title
    (that title), onto a video (every title it fits) or onto the board (a node on its own); click one in the library
    to put it on the picked video. One node can drive many titles in many videos: change it and they all change.
    A title takes one of each kind (a new one replaces the old); pulling a wire, or deleting its node, puts the title
    back the way it was.
  - **Kinds** (each its own colour): Text in (blue: the kit's title animations), Text style (violet: the Text panel's
    styles), Motion (green: drifts, a push, settling, focus), Text out (amber), Generated words (pink: a generated
    film's own ways in, so its gates still decide the rest), Look (cyan: a grade and finish over the whole video).
  - **Wires** are curves in their effect's colour, 2 px at any zoom; a picked wire is thicker. Delete removes what's
    picked (a frame, a node, a wire); ⌘D (or ⌥-drag) makes another video from one, wired into the same nodes; ⌘J
    **combines** the picked videos into one, left to right, in the first one's shape (each part re-framed, never
    boxed), with a dissolve where one meets the next. ⌘Z steps back on the canvas; the editor keeps its own steps.
  - The board is kept on the engine's server (`server/board.ts`, `.engine-data/board`), so the browser and the desktop
    app open the same one.
- **Home** (`Home.tsx`): your video first (once there is one): **Continue editing**, the video itself playing in the
  web player in its own shape (`play.html`, the export's renderer, over its poster until it's ready), its name in the
  serif, its scenes, length and shape, and **Open the editor**. A hairline, then **Templates** and one line. One bar
  that stays at the top as you scroll: the **search on the left**; the **type** and the **shape** as two menus on the
  right (each choice with how many it leaves). Then a **row per type**: its heading and count, two arrows, and its
  templates in a row that scrolls sideways and stops on a card's edge; a hairline between rows. Every card is the
  template's own video, looping in its own shape at the row's height (`public/previews`, made by `npm run previews`;
  each starts at its own moment, plays while on screen, still under reduced motion). Pointing at one shows its name
  over a soft shade, a hairline of how far it's played, and the hand. A click opens the **preview**
  (`TemplatePreview`): the video big with its controls, its name, one line, its shape and length, and **Use this
  template**.
- **Search** (`Palette.tsx`, ⌘K): one big field, then **Start** (from a template, let the Artist direct, blank),
  **Go to** (your video, Home, Brand kit), **Templates** (each with its own still) and **Preferences** (theme, shortcuts,
  tips); typing finds templates by name and kind, actions, places and your own work. A glyph on a quiet tile or the
  template's still, its name, a word on what it is; the row you're on on a soft fill.
- **The video editor** (Studio, the open video's tab): in the app's bar, on the right: its shape (a word that opens
  a menu; another shape **re-frames** the video: a generated film lays itself out for it
  edge to edge, template shots slide to their action, never a box inside the frame), History, **⋯ More** (check,
  voice and captions, match a video's timing, focus, theme, shortcuts), **Claude** (a chat with a sparkle) and
  **Export** (⌘E), the primary. **Export** (`StudioExport`): Video or Image as tabs, the shape and size in one line,
  Resolution (16:9 only: 1080p or 4K), Frame rate, Motion blur, then Music and Sound effects on cuts, More options
  folded, the one button with the file type under it, a quick draft, and Embed on a site. Under it: the rail on the ground
  (`EditorRail`: Templates, Text, Media, Elements, Transitions), the open panel (over the stage on a window under
  1280 px), the stage (dark, rounded, the video alone on it), the transport and timeline as one panel under the stage,
  and the inspector (or Claude, while it's on). Focus (Ctrl .) hides the rail, the panel and the inspector.
- **The panels**: a picture and a name per thing, no line under it; at most one line at the top of a panel when it
  needs saying. **Media** is your media library: a search with **Upload** beside it, then your pictures and videos
  (kept by the dev server in `.engine-data/media`: `GET/POST /__studio/library`), a click puts one in the scene.
- **The inspector** shows what a selection uses most; **All settings** at its foot shows every section (remembered).
  A section that's fine-tuning says `more` (`Section` in `studio/Studio.tsx` and `studio/Motion.tsx`). On a desktop
  a title's face, size, weight and alignment are on its bar, not here.
- **The stage** shows the video as it will export, nothing over it: no zoom by the wheel, no framing dragged about on a
  flat scene (a scene's framing is set in its Flat camera, under All settings). Pointing at a film outlines the part a
  click would pick, faintly; a click picks it and its bar shows its name, colour, fill and hide (a part is never sized
  or turned on its own: the words on it are parts too); dragging moves it. A film that is the whole video has no
  selection frame round it. A device scene still turns with a drag.
- **The text bar** (`TextBar.tsx`): over a picked title on the stage (under it when there's no room above), raised,
  40 px high: face, size in pixels of the exported video, bold, italic, alignment, capitals, colour. It follows the
  title as it's dragged; it's gone while the video plays, and on a phone (the Edit sheet has the same).
- **Transport and timeline** (`Stage.tsx`, `Lanes.tsx`): undo, redo, **+ Scene** (left); previous scene, play (a
  round bright button), next scene (centre); the time, zoom (−, a slider, +, Fit), hide the timeline (right). Under it
  one grid that scrolls both ways: the labels stay at the left, the ruler at the top. The ruler (click or drag to move
  the playhead), the scenes as clips with the video's stills (a marker on every seam opens that cut's transitions),
  then the picked scene's tracks, each sitting under its scene's clip: one per layer (its life, its In and Out to drag),
  the devices, the background. **One playhead** through all of it. Ctrl/⌘ with the wheel zooms.

Check every change at 390, 768, 1024, 1280, 1440 and 1920, in both themes.

## 4. Components

| Component | Where | Rules |
|---|---|---|
| Button | `ui.tsx` `Button` | `primary` (ink, one per view) · `secondary` (subtle fill) · `ghost` (bare). 8 px radius, 28/32/40 high. Hover is a tone; nothing moves. |
| Primary button | `.btn-bright`, `.side-new` | The one thing to do next (Export, New video, Use this template, Open the editor): the primary tone, its words in ink, a faint edge; hover a step firmer. Never black on paper or white on the dark. |
| IconButton | `ui.tsx` | Bare; hover fill; pressed = selected fill. Always a tooltip with its name (and shortcut). |
| Options | `ui.tsx` `Segmented` | Words in a row, the pick in ink with a 2 px line under it that slides to the next pick (`useMark`). Up to ~5 short options. |
| Tabs | `ui.tsx` `WordTabs`, `Tabs` (`.words`, `.words-mark`) | Tabs as words, the line under the pick sliding to the next; what the tab shows comes in with `.tab-in` (keyed on the tab). |
| Choices | `studio/Studio.tsx` `Choices` | A grid of the same words for presets (angles, moves); the pick underlined; "N more" in blue. |
| Categories | `shell.tsx` `Pills` / `CategoryChips` | Words with counts; the pick underlined. |
| Template card | `.tcard` (`Home.tsx`, the Templates panel) | The template's video, looping, the whole card, 12 px radius, a hairline inside that firms under the pointer. On Home it's in its own shape at the row's height (`Clip own`); in a 16:9 tile elsewhere a square or upright video stands on a soft blurred copy of itself. Its name shows only under the pointer (or on focus); the cursor is the hand. No preview yet: its drawn poster (`FlowPoster.tsx`, `FilmPoster.tsx`). |
| Row | `.trow` (`Home.tsx` `Row`) | A heading with its count and two round arrows (gone when it all fits, faint at an end); the cards in a row that scrolls sideways (arrows, swipe, trackpad), runs out to the page's edges and stops on a card's edge; a hairline above it from the row before. Cards are `--row-h` high (196–300 px). |
| Menu pick | `.pick`, `.pick-opt` (`Home.tsx` `Pick`) | A filter as a menu: its pick on a quiet fill and a caret (in ink once it's narrowed); the menu lists each choice with how many it leaves, the pick ticked. |
| Continue | `.resume` (`Home.tsx` `Resume`) | Your video in its own shape: its poster with a play mark and its length, playing in the web player while it's pointed at (a whole film drawn live costs a page its frame rate), beside "Continue editing", its name in the serif, its scenes, length and shape, and the primary button. |
| Export | `.exp` (`studio/Studio.tsx` `StudioExport`) | 340 px: word tabs, a line of what it makes, rows of label and control (40 px), the sound under a hairline, More options folded, the primary at full width with the file type under it. |
| Search | `dialog.modal.palette`, `.pal-*` (`Palette.tsx`) | 600 px wide, high on the screen: a 58 px field with no box of its own and esc; groups with a quiet name; 44 px rows; the one you're on on the hover fill with a return mark. |
| Media item | `.media-item` (`Drawers.tsx` `MediaDrawer`) | A picture or a video of yours, filling its tile; its name on hover; a video plays under the pointer and wears a small play mark. |
| Preview | `dialog.modal.preview` (`TemplatePreview`) | The video big with play, a track to scrub, the time and full screen; beside it the name, one line, shape and length, and the one bright button. |
| Title style card | `.text-card` (`Drawers.tsx` `TextDrawer`) | The words set in the style on the stage's ground, its name under it. Animations are the same cards, playing. |
| Text bar | `.textbar` (`TextBar.tsx`) | Raised (shadow 3), 40 px; bare buttons that go to the selected fill when on; a native select for the face; size as a number. |
| Poster | `.poster` (`Galleries.tsx` `Card`, your video's card) | The work itself, a name, one line. |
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
| Toast | `.toast` | Raised (shadow 4), ink, a glyph, bottom centre, 2.6 s. |
| Bar tab | `.ed-tab` in `TitleBar` | A place: its glyph and name (a count after Canvas); where you are on the panel tone. |
| Frame | `.bd-frame` (`board/BoardView.tsx`) | A video on the canvas in its own shape: its poster, playing while pointed at; its label above in chrome size at any zoom; picked, a 2 px blue ring. |
| Strip | `.bd-strip`, `.bd-row`, `.bd-sock` | Beside a frame: Whole video, then its titles; a socket on the outer edge, a dot per wired effect in its kind's colour. Lit where a dragged effect fits, dimmed where it doesn't. |
| Node | `.bd-node` | An effect: a hairline of its kind's colour on top, name and kind, its preview (still unless pointed at or picked), its settings in a few words; its input on the left. |
| Wire | `.bd-wire` | A curve in its effect's colour from a socket to a node's input, 2 px at any zoom. |
| Effect card | `.cv-fx` | In the library: the effect playing as itself on a quiet tile, a dot of its kind's colour, its name. |
| Tooltip | `.tip` | Raised like a menu (shadow 3), 12 px words in ink: never a black chip on paper or a white one on the dark. |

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
| A tab's line (options, word tabs) | Slides to the next pick (`--dur-slide`, `--ease-drawer`); measured by `useMark`. |
| What a tab shows; another rail panel; another page | Fades in with a 4 px rise (`.tab-in`, 240 ms), keyed on the tab, the panel or the page. |
| Appearing (menus, tooltips, dialogs, toasts, the render card) | A fade (`--dur-2`), no scale, no rise. |
| The work and status | A film playing, the playhead, the making ring, a render's bar: these move. |
| The mark | It runs its arc again when the engine finishes something (`dance`); nothing on hover. |
| Reduced motion | `--dur-*` → 0; every keyframe has a still twin; words still change, slower. |

## 7. The mark

A play with two slits running in from its back edge: motion going into a video. Its geometry is `MARK` in `src/ui.tsx`
(a 24 grid; the play's corners softened by a 1.7 stroke): `Logo` draws it in ink on whatever it sits on, or on its tile
(near black, the play in the brand's blue → violet → pink) as the app icon. `LiveLogo` in the sidebar runs the slits in
again when the engine finishes something. Files: `public/brand/icon.svg` (the app icon and favicon), `mark.svg`,
`mark-white.svg`. The wordmark is "Video Engine" in Inter semibold, tracking −0.025em.

## 8. Icons

Hugeicons (`@hugeicons/core-free-icons`, stroke, rounded corners, MIT), drawn through [`src/icons.tsx`](src/icons.tsx):
it keeps the names the app has always used (`House`, `MagnifyingGlass`, `FilmSlate`…), so a screen imports what it
means and the whole set changes in that one file. 1.5 px on a 24 grid (2 px for `weight="bold"`); play, pause, skip
and a sparkle fill when asked for `weight="fill"`. 16–19 px in the chrome. The assistant's glyph is `AiChat` (a chat
with a sparkle). Active is shown by a fill or ink, never by a filled glyph.

## 9. Voice

Plain, warm, short. Name things for what's in them ("Your work", "Add your product"). One line under a title, not a
paragraph. Waits are allowed to be a little silly; errors never are.

## 10. Do / don't

- Do separate regions by tone. Don't outline a container.
- Do use words with a line under the pick for a choice, or a menu when there are many. Don't build a row of pill
  buttons.
- Do show the thing itself. Don't describe it in a paragraph inside a box.
- Do keep one primary button per view, in the primary tone. Don't make two things look like the primary, and don't fill
  anything black on paper or white on the dark.
- Do change tone on hover. Don't move, scale, lift or spin a control.
- Do remove before adding. Don't put a greeting, a hero or a toolbar where the work goes (the bar over a picked title
  is the one exception). Log what you remove in `removal.md`.
- Do show more when it's asked for: the work first, its name on hover, its details on click, rare settings folded.
- Do add a token when a value repeats. Don't hard-code a colour in a component.
