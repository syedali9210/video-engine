# What we removed, and why

The Video Engine had grown into several products in one window: a video editor, a website design tool, a shader
generator and the engine's own workshop. The redesign (round 41, "focus") gives the app one job: **a launch video of
your product**. Every screen now shows only what that step needs, and reveals the rest when you ask for it.

Nothing here was deleted from the engine. These are the screens, panels and words taken out of the app. The code behind
each one is still in the repo (unused), or still runs somewhere else. **Bring it back** says how. Everything before
this redesign is at commit `349cd34`.

---

## Navigation (the sidebar)

The nav now runs most important first: **New video** (the one bright button), **Home**, **Brand kit**, then
**Settings** at the foot. Search moved beside the mark (⌘K still opens it from anywhere).

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **Creatives** (the page, the Canvas workspace, the Studio / Canvas switch, "Creative" in New, "Make a creative" in ⌘K, the canvas card in Your projects) | A website design tool (heroes, bentos, posters) living inside a video app: a second product with its own editor and its own model. It split attention on every screen. | Code kept in `src/Galleries.tsx` (`CreativesPage`) and `src/canvas/*`. The engine's API (`window.__engine.canvas`, the MCP) still makes a canvas for a product. To bring it back, add `"creatives"` to `Space` / `SPACES` in `src/shell.tsx` and restore the `CreativesPage` and `CanvasWorkspace` branches in `src/App.tsx` from `349cd34`. |
| **Shaders** (the page) | A generator of moving-gradient videos. It was a detour away from the video, and the only thing it gave back was a background picture. | Code kept in `src/shader/*`; `shader.html` still serves. Follow-up: offer moving backgrounds inside the editor's **Media** panel. |
| **Lab** (the page) | The engine's own workshop: template ideas, directing briefs, replicating a film, studied films, what it learned, guidelines, nightly runs, Gemini settings. It's for building the engine, not for making a video. | Still there on the dev server: open **http://localhost:5180/?lab**. |
| **Inbox** (the Lab's "films to review" queue, its count, the review sheet, the morning notice) | Same as the Lab: it asks you to judge the engine's films, which is training the engine, not making your video. | In the Lab (`/?lab` → New films). Components kept: `src/studio/ReviewSheet.tsx`, `LabNotice` in `src/studio/Lab.tsx`. |
| **New** menu: "Film from a template", "Direct a film", "Creative", "Add your product", "Films to review" | Five starts, two of them not videos. | Three starts, each saying what it does: **From a template**, **Let the Artist direct**, **Blank video**. Your product is **Brand kit** in the nav. |
| **Search** as its own row | A utility in prime space. | An icon beside the mark; ⌘K anywhere. |
| **Settings → Lab settings** | Lab only. | In the Lab (`/?lab` → Settings). |
| "Product" (the name) | "Brand kit" says what's in it. | Same page, renamed in the nav. |

## Home

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **The name and two-line description under every template** | Words under every card made the page a wall of text, and the picture under them didn't move. | Each card is the template's **video, playing**. Its **name shows when you point at it** (the pointer turns into a hand). The one-line description is in the preview a click opens. |
| **Shelves by kind with "See all"** | A small row per kind, most of it behind "See all". | Back as **a row per type, bigger**: its heading, two arrows, its templates scrolling sideways, a hairline between rows (third pass). Nothing is behind a "See all" any more. |
| **The grid of every template** (second pass) | A long page of small cards, every one the same 16:9 box. | The rows above: cards up to 300 px high, each **in its own shape** (a vertical template is tall, a square one square). |
| **The filter column down the right** (search, Type and Shape as lists; first pass of this redesign) | Search belongs where you start reading, and a column of lists is heavier than it needs to be. | One bar above the templates: **search on the left**, the type and the shape as two menus on the right. |
| **The types as chips** (All, Motion styles, Generative, Product launch…; second pass) | They ran off the end of the bar ("Prod…"), and were a second way of picking beside the shape's menu. | **Type** is a menu like **Shape**, each choice with how many templates it leaves. |
| **The "Continue your video" card** (a grey box, a small picture, "5 scenes · 0:19") | It read like a list item, and its picture was a library still, not your video. | **Continue editing** at the top of Home: your video in its own shape (it plays while you point at it), its name, its scenes, length and shape, and **Open the editor**. |
| **Your video always playing in Continue** (fourth pass) | It drew the whole film live, all the time: Home ran at half its frame rate. | It plays while you point at it; a small play mark and its length say it's a video. |
| **The "Generated / From real ads" filter** | How a template was made isn't a reason to pick it. | Gone; Type and Shape cover choosing. |
| **"Your projects" tab** (your film, your canvas, your product, "Waiting for your verdict", "Shared for review") | The engine keeps one video at a time, so the tab held one card plus Lab and Creatives leftovers. | **Continue editing** opens Home. Brand kit is in the nav. Review links are still made from Export (`/review.html#…`); the waiting films are in the Lab. |
| **"Pick a template to remix"** and its long subtitle, then "Pick one to preview it." | Two lines where one does; the hand on a card says it opens. | **Templates**, and one line that says what they're made from. |

## Editor: the bar

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **"5 scenes · 18.4 s"** beside the tabs | Numbers you don't act on, shown all the time. | The timeline shows the length; the scene inspector shows the count. |
| **The screen picker on the video's tab** ("Maze Walk ▾": which library animation plays on the devices) | It looked like a project menu but changed the devices' screen. | In the **Screen** section of a device's inspector. The tab is just the video's name now. |
| **"+" (a new film from a template)** | A third way to the same templates. | **Templates** panel in the editor, and Home. |
| **The gear ("Film settings")** | A gear reads as preferences; it held actions. | **⋯ More**, with the same actions: Check the video, Voice and captions, Match a video's timing, Focus, theme, shortcuts. |
| **"16:9 4K" in the shape menu** | 4K is a resolution of 16:9, not a shape. | **Export → Resolution** (1080p or 4K), shown on a 16:9 video. |

## Editor: the panels down the left

The rail is named for what each panel adds: **Templates, Text, Media, Elements, Transitions**.

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **Add** (one long list: scene, title, picture, component, breakdown, callout, rectangle, ellipse, cursor, then devices) | Ten unlike things in one list. | Split by what you add: **Text** (title styles and animations), **Media** (your pictures and videos), **Elements** (shapes, glow, callout, cursor). "Scene" is **+ Scene** in the timeline. |
| **Devices in the Media panel** (iPhone 16 Pro, iPhone Duo, iPad Pro, MacBook Pro), and the phone dock's device button | Device mockups belong to the templates built on them (Device mockup: Hero shot, Device + component, Family). Adding them by hand crowded the panel. | Templates with devices keep them. A scene that has devices still lets you change them under **All settings → Devices**. `addToComp("device")` is still in `src/App.tsx`. |
| **"Your product" in the Media panel** ("A live component", "A screen taken apart"), and the phone dock's component button | The engine's library animations aren't media, and they asked you to pick from a list of other products' screens. | Templates still use them. To bring them back, add tiles to `ElementsDrawer` calling `onAdd("component")` and `onAdd("breakdown")`. |
| **The "Add a picture" tile and drop hint** | One way in to one picture, with no memory of what you'd used before. | Media is now **your media library**: a search, **Upload** beside it, then every picture and video you've added (they're kept in `.engine-data/media`; dropping one on the stage adds it too). |
| **Kit** (titles, backgrounds and shots the Lab studied from films, the "References" button) | The Lab's teardown output, shown as a panel. Its built-in title animations were the useful part. | The title animations are in **Text → Animation**, playing. The studied pieces stay in the Lab. `KitPanel` is still in `src/studio/Kit.tsx`. |
| **Direct** (its own rail glyph) | The Artist is a way to start, not a tool you keep open. | **Templates → Let the Artist direct**, and **New video → Let the Artist direct**. |
| **"Cuts"** (the name) | Jargon. | **Transitions**, plus a marker on every seam in the timeline that opens it. |
| **A line under every item** (Elements: "A card, a panel, a stripe"…; each transition's two-line description; "Click one to add it to this scene.") | The panels read like a manual. | Elements and transitions show their picture and name; what a transition does is in its tooltip. |

## Editor: the inspector and Claude

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **The Claude chat always under the inspector**, with its API-key field | It took a third of the panel on every selection, even when it wasn't connected. | The **Claude button** in the bar (a chat with a sparkle) opens Claude in place of the inspector; ✕ brings the inspector back. |
| **A title's word suggestions, always open** | A cloud of chips above the controls you came for. | Folded under **Words for it**. |
| **Devices, Camera and Move, open on scenes with no device** | Settings for something that isn't in the scene. | Folded until a scene has a device (they open by themselves then). |
| **Face, size, bold, alignment, colour as the only way to style a title** | Styling meant leaving the stage for the side panel. | Also on the **bar over a picked title** on the stage. Rarer styles (italic, outline, frame, plate, capitals, spacing) fold under **More styles**. |
| **Face, size, weight and alignment in the inspector** (on a desktop) | The bar over the title has them; twice is too much. | On the title's bar. A phone or tablet (no bar) keeps them in the inspector. |
| **Every fine-tuning section, on every selection** (Devices, Move, Camera on a scene with no device, Teardown, Scene effects, Flat camera, a device's Finish, a component's Camera, a teardown's Shot and Names, Words, Look, Director, Brand, Gradients, Effect, Effects on every scene, Light, Position, Tilt, Appearance, Out, Animations) | The right panel showed everything a selection could ever need. | Each selection shows what's used most; **All settings** at the foot of the panel shows the rest (remembered). Mark a section `more` in `src/studio/Studio.tsx` or `Motion.tsx` to move it there. |
| **"1 of 5 · 18.4 s in all"** beside a scene's title, and "A different take of its words that still passes the gates." under Regenerate | Facts and explanations nobody acts on. | Gone; the timeline shows the count and length. |

## Editor: the stage

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **Zooming the stage with the wheel** (a plain scroll at first, then ⌥ + scroll) | A trackpad's two-finger scroll zoomed the video itself and saved it, so a template looked as if it opened zoomed in; a zoom on top of the film's own camera was one zoom too many. | No scroll zooms the stage. A scene's framing is set on purpose in its **Flat camera** (**All settings → Closer**). |
| **Dragging a flat scene's empty frame** (it moved the scene's framing) | The same accident by hand. | A drag on a scene with no device does nothing; a device still turns. |
| **Size and turn in a film part's bar** (− 100% +, ↻) | A part (a box, a card) was sized and turned on its own while the words on it, parts of their own, stayed as they were. | The bar keeps a part's colour, fill, hiding and picture; drag still moves it. Bring the buttons back in `PartTools` (`src/studio/Stage.tsx`) from git history. |
| **The name tag over every part you point at**, and **the selection frame round a film that is the whole video** | Boxes and tags over the video at every move of the pointer. | A faint outline while you point; the name is on the part's bar once you click it; the video's own edge shows where it is. |
| **A saved zoom or a resized part** (from the gestures above) | They kept a video looking zoomed in after the gestures were gone. | Put back once when the video loads (`calmed` in `src/studio/formats.ts`): the framing to the whole frame (a directed film's slow push up to 110% kept), every part's size and turn to the film's own. |
| **Shape and Hairline for a film** (Auto, Square, 4:3, 3:4, Phone) | A film is the video's own shape; picking one boxed the film inside the frame. | The shape is the bar's. Live components (not films) keep both. |
| **A generated film's plan** (its JSON, under Content) | The generator's data, not something to type into. | **All settings → Content**. |

## Editor: the timeline

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **The second ruler** ("Scene 1 · 0s 1s 2s") and **its own playhead** | Two clocks on one panel: the layers ran on the scene's time and the scenes on the video's. | One ruler and **one playhead through every track**. The picked scene's tracks sit right under its clip. |
| **"Show the layers' lanes" toggle** | A switch for something you always want. | The picked scene's layers always show; pick another scene to see its own. |
| **The transition's name in each clip** ("2.4s · dissolve") | Small grey words you can't click. | A marker on the seam between clips; it opens **Transitions** for that cut. |
| **The generator's prefixes in scene names** ("words: Meet your new friend.", "engine: dither") | The engine's labels, not yours. | Scenes read as their words ("Meet your new friend.", "Dither") in the timeline and the inspector. |

## Export

The panel is the file: what it makes, the few choices that change the file, and the one button. The video's shape is
picked once, in the editor's bar.

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **"Re-frame it"** (16:9, 1:1, 9:16) | The shape is already picked in the bar. | The bar's shape menu now re-frames the video itself (it used to leave a 16:9 film boxed in a 9:16 frame). |
| **"Cut it down"** (6 s, 15 s, 30 s) | Rarely wanted at the moment of exporting, and it sat in the same section. | `Versions2` is still in `src/studio/Studio.tsx` (it calls `cutdown` in `formats.ts`): render it in `StudioExport` to bring it back. |
| **"For"** (Reels, TikTok, Shorts · LinkedIn · Instagram · X · YouTube · App Store preview) | A platform picker that changed the shape and frame rate behind your back: a second place for the shape. | `Platform` is still in `src/studio/Studio.tsx`; render it in `StudioExport`. |
| **"Size"** (every size with its pixels) | The same list as the bar's shape menu. | The shape in the bar; **Resolution** (1080p / 4K) on a 16:9 video; the size in one line under the tabs. |
| **The paragraph under the settings** ("1920 × 1080 · YouTube, Dribbble, slides. All 5 scenes, 18.4 s at 30 fps, H.264…") | A paragraph to read before a button. | One line under the tabs (shape, size, length) and one under the button (the file type). Motion blur says "4× slower to render" when it's on. |
| **"Sound on the cuts"'s explanation** | Two lines under a switch. | Its label says what it is ("Sound effects on cuts"); the detail is its tooltip. |
| **Ghost trails, always shown** | An effect, seldom changed at export. | **More options**, folded. |
| **"Review this film", always at the foot** | It's for teaching the engine's taste, not for exporting. | It shows once a video has been exported. |
| **Image / Video as a two-button switch with icons** | Buttons for a choice. | **Video** and **Image** as tabs, its line sliding. |

## Search (⌘K)

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **"I'm looking for…" and its chips** (Places, Products, Films, Actions, Your work) | Filters before you've typed anything; typing finds it. | Gone: type what you're after. |
| **"Recent" and "Products"** (the library animations a device can show, e.g. "Maze Walk · Characters") | The engine's own library, not your work; it read like a list of other products. | A device's screen is still picked in its inspector (**All settings → Devices → Screen**). To list them again, add items with `group: "products"` in `paletteItems` (`src/App.tsx`) and a group in `GROUPS` (`src/Palette.tsx`). |
| **The count beside every group, the footer** ("↑↓ to move · ↵ to open · Ctrl K anywhere") and the long placeholder | Words that don't help you find anything. | The row you're on shows a return mark; esc sits in the field. |
| **Coloured tiles for the actions** | Two colours for two rows. | A glyph on a quiet tile, or the template's own still. |

## Replaced

- **The mark.** The dot with two onion-skin ghosts became **a play with two slits running in from its back edge**:
  motion going into a video. Same geometry everywhere: `MARK` in `src/ui.tsx`, the favicon and `public/brand/*.svg`
  (`icon.svg` is the app icon on its tile, in the brand's blue → violet → pink).
- **Template posters on Home and in the Templates panel.** The drawn stills became each template's own video
  (`public/previews/<id>.mp4`). Make them again for your product with `npm run previews` (the dev server must be up).
- **The icons.** Phosphor became **Hugeicons** (stroke, rounded; `@hugeicons/core-free-icons`), through one file,
  `src/icons.tsx`, which keeps the old names. To go back, point its exports at `@phosphor-icons/react` again (still
  installed). Claude's ✦ became a chat with a sparkle (`AiChat`).
- **The type.** Geist became **Inter** for the interface (`--font-ui`), and the page titles (Templates, Brand kit, your
  video's name, a template's name in its preview) are set in **Instrument Serif**. One token each in
  `src/design/tokens.css`.
- **Black and white fills.** The primary button, a picked filter, tooltips and toasts were black on paper and white on
  the dark. They're tones now: a dim white in the light theme, a dim black in the dark (`--bg-inverse`), tooltips and
  toasts raised like a menu. Switches and sliders fill in the secondary ink.
- **A placed tab line.** The line under a picked tab now slides to the next pick, and what a tab, a rail panel or a
  page shows fades in (`useMark`, `.tab-in`; still under reduced motion).
- **Timeline stills.** One a second (at most 24), asked for 2 s after you stop editing; a newer edit stops the strip
  that was being made (they used to queue up and keep the renderer busy), and the renderer and the encoder run at a
  lower priority than the editor.
- **A boxed video in another shape.** Picking another shape in the bar used to put the 16:9 film in a box inside the
  new frame. It re-frames now: a generated film lays itself out for the frame, edge to edge (`film-flow` grows its
  world to the frame's shape), template shots slide to their action, and a template always opens in its own shape. A
  video saved boxed is unboxed when it loads (`unboxed` in `src/studio/formats.ts`).

---

## Round 42: the app (the desktop app, the canvas)

The engine became an app: a Mac app (Electron, `npm run app`, or `npm run app:bundle` for a `Video Engine.app`) whose
window is the engine, and a canvas where every video you're making sits side by side. Nothing of the engine was
deleted; two pieces of chrome moved.

| Removed | Why | Where it went / bring it back |
| --- | --- | --- |
| **The sidebar** (the mark, Search and fold beside it, New video, Home, Brand kit, Settings at its foot) | A column down the left of every page, and a second way around beside the editor's own bar. A desktop app's window has one bar: its title bar, where the window is dragged from. | One **bar** across the top (`TitleBar.tsx`): the places as tabs (Home, Canvas, the open video, Brand kit), **+** for a new video, Search and Settings on the right. `Sidebar` is still in `src/shell.tsx`; to bring it back, render it beside `.app-page` in the desktop branch of `src/App.tsx` (as at `80b82b1`). |
| **The editor's own bar** (`.editor-bar.two`: Home and the video's name as tabs, its shape, History, More, Claude, Export) | The app's bar carries the same tabs, and the editor's actions sit on its right while the editor is open. | The editor's actions are `exportBtn` in `src/App.tsx`, passed to `TitleBar` as `right`. The `.editor-bar` styles are still in `src/engine.css`. |
| **"Use this template" replacing the video you had** (Home) | With every video on the canvas, a template is a new video, not a replacement. | Home's **Use this template** puts a new video on the canvas. In the editor, the **Templates** panel still replaces the video that's open (undoable), as before. |
| **One video at a time** | The canvas keeps them all. | The editor edits the canvas's picked video; its steps back stay with each video while you move between them. |
