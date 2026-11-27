# Video Engine

Two apps, split out of the Animation Engine (github.com/syedali9210/animation-engine):

| App | What it does | Run it |
| --- | --- | --- |
| [video-engine](video-engine) | A launch video of your product, as a Mac app: templates playing on Home, the Canvas (every video on one infinite board, effects wired into their titles as nodes, videos combined into one), the Artist, the timeline editor (3D devices, scenes, text, export), your brand kit. The Lab (Gemini, new films, template ideas) runs on your own machine only, at `/?lab`. What left the app and why: [removal.md](video-engine/removal.md). | `cd video-engine && npm install && npm run app` (the desktop app; `npm run app:bundle` makes `Video Engine.app`), or `npm run dev` for the browser (port 5180) |
| [components](components) | The component library: every animation live in exact device frames, its properties, what it costs each device, the screen builder, the website check, code export and import. | `cd components && npm install && npm run dev` (port 5181) |

Each app has its own `package.json`, dev server and build. The rules for how they look are in each app's
`DESIGN-SYSTEM.md`.
