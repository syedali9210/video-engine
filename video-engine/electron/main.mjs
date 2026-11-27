// Video Engine, the desktop app. A window around the engine, with the engine's own server running beside it.
//
// Why Electron: the engine is TypeScript from end to end (the generator, the guardrails, the renderer, the editor), and
// its films are drawn by Chromium. Electron keeps every line of it and ships its own Chromium, so the app looks and
// moves the same as the renders it makes, on every Mac (a SwiftUI shell would have had to host it in WebKit, Safari's
// engine, or rewrite it).
//
// The server (Vite with the engine's plugins: renders, exports, your media, the canvas's board) runs in a utility
// process of its own, so a render or a long transform never holds up the window. The window loads a short start
// screen first, then the engine once it answers.
//
//   npm run app                     the app, from this folder
//   VIDEO_ENGINE_ROOT=<folder>      the engine to run (default: the folder above this one)
//   VIDEO_ENGINE_PORT=<port>        where its server starts looking for a free port (default 5190)
//   VIDEO_ENGINE_SHOT=<file.png>    (checks) take a picture of the window once it's loaded, then quit;
//                                   VIDEO_ENGINE_SHOT_JS runs first, VIDEO_ENGINE_SHOT_WAIT ms are waited (default 4000)
import { app, BrowserWindow, Menu, nativeTheme, shell, utilityProcess } from "electron"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = process.env.VIDEO_ENGINE_ROOT || join(here, "..")
const PORT = Number(process.env.VIDEO_ENGINE_PORT || 5190)
const SHOT = process.env.VIDEO_ENGINE_SHOT || ""
const mac = process.platform === "darwin"

app.setName("Video Engine")
// one app, one server: opening it again brings the window forward
if (!app.requestSingleInstanceLock()) app.quit()

// an app opened from the Dock has a short PATH: the engine looks for ffmpeg and Chrome in the usual places
const extra = ["/opt/homebrew/bin", "/usr/local/bin", join(homedir(), ".local", "bin"), join(homedir(), ".local", "node", "bin")]
process.env.PATH = [...new Set([...(process.env.PATH || "").split(":"), ...extra])].filter(Boolean).join(":")

let win = null
let server = null
let url = ""

/* ---------------- the engine's server ---------------- */

function startServer() {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(join(here, "server.mjs"), [], {
      cwd: ROOT,
      env: { ...process.env, VIDEO_ENGINE_ROOT: ROOT, VIDEO_ENGINE_PORT: String(PORT) },
      stdio: "pipe",
      serviceName: "Video Engine server",
    })
    server = child
    child.stdout?.on("data", (d) => process.stdout.write(`[engine] ${d}`))
    child.stderr?.on("data", (d) => process.stderr.write(`[engine] ${d}`))
    child.on("message", (m) => {
      if (m?.url) resolve(m.url)
      else if (m?.error) reject(new Error(m.error))
    })
    child.on("exit", (code) => {
      server = null
      if (!url) reject(new Error(`The engine's server stopped before it started (exit ${code}).`))
      else if (win && !win.isDestroyed()) showProblem(`The engine's server stopped (exit ${code}). Quit and open Video Engine again.`)
    })
  })
}

/* ---------------- the window ---------------- */

const stateFile = () => join(app.getPath("userData"), "window.json")
function readState() {
  try {
    return JSON.parse(readFileSync(stateFile(), "utf8"))
  } catch {
    return {}
  }
}
function keepState() {
  if (!win || win.isDestroyed()) return
  try {
    mkdirSync(app.getPath("userData"), { recursive: true })
    writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }))
  } catch {
    // the next launch opens at the default size
  }
}

function createWindow() {
  const s = readState()
  win = new BrowserWindow({
    width: s.width ?? 1440,
    height: s.height ?? 900,
    x: s.x,
    y: s.y,
    minWidth: 980,
    minHeight: 620,
    title: "Video Engine",
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0d0d0e" : "#f6f6f7",
    // the app's own bar is the title bar: the window drags from it, the three buttons sit at its start
    titleBarStyle: mac ? "hiddenInset" : "hidden",
    trafficLightPosition: { x: 17, y: 16 },
    ...(mac ? {} : { titleBarOverlay: { color: "#0d0d0e", symbolColor: "#b5b5bc", height: 46 } }),
    webPreferences: {
      preload: join(here, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })
  if (s.maximized) win.maximize()
  win.once("ready-to-show", () => !SHOT && win.show())
  for (const e of ["resize", "move", "close"]) win.on(e, keepState)
  win.on("closed", () => (win = null))
  const full = (on) => win?.webContents.send("desktop:fullscreen", on)
  win.on("enter-full-screen", () => full(true))
  win.on("leave-full-screen", () => full(false))
  win.webContents.on("did-finish-load", () => full(win?.isFullScreen() ?? false))

  // the engine's own pages (a review link, the web player) open in a window of their own; the web, in the browser
  win.webContents.setWindowOpenHandler(({ url: to }) => {
    if (url && to.startsWith(url)) return { action: "allow", overrideBrowserWindowOptions: { width: 1280, height: 820, titleBarStyle: "default", backgroundColor: "#0d0d0e" } }
    if (/^https?:\/\//.test(to)) void shell.openExternal(to)
    return { action: "deny" }
  })
  // nothing navigates the window away from the engine (a file dropped outside the canvas, a stray link)
  win.webContents.on("will-navigate", (e, to) => {
    if (url && to.startsWith(url)) return
    e.preventDefault()
    if (/^https?:\/\//.test(to)) void shell.openExternal(to)
  })
  void win.loadFile(join(here, "loading.html"))
}

function showProblem(text) {
  if (!win || win.isDestroyed()) return
  void win.loadFile(join(here, "loading.html"), { hash: `problem=${encodeURIComponent(text)}` })
  win.show()
}

/* ---------------- the menu: every shortcut is the page's own; a click sends the command ---------------- */

const send = (cmd) => (item, w, e) => (w ?? win)?.webContents.send("desktop:command", cmd, e?.triggeredByAccelerator ? (item.accelerator ?? null) : null)

function menu() {
  const template = [
    ...(mac
      ? [
          {
            label: "Video Engine",
            submenu: [{ role: "about" }, { type: "separator" }, { label: "Settings…", accelerator: "CmdOrCtrl+,", click: send("settings") }, { type: "separator" }, { role: "services" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        { label: "New Video…", accelerator: "CmdOrCtrl+N", click: send("new-video") },
        { label: "New Blank Video", accelerator: "CmdOrCtrl+Shift+N", click: send("new-blank") },
        { label: "Let the Artist Direct…", click: send("artist") },
        { type: "separator" },
        { label: "Export…", accelerator: "CmdOrCtrl+E", click: send("export") },
        { type: "separator" },
        { label: "Show the Engine's Folder", click: () => void shell.openPath(ROOT) },
        { type: "separator" },
        mac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { label: "Undo", accelerator: "CmdOrCtrl+Z", click: send("undo") },
        { label: "Redo", accelerator: "Shift+CmdOrCtrl+Z", click: send("redo") },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { label: "Duplicate", accelerator: "CmdOrCtrl+D", click: send("duplicate") },
        { label: "Delete", click: send("delete") },
        { label: "Select All", accelerator: "CmdOrCtrl+A", click: send("select-all") },
        { type: "separator" },
        { label: "Combine Videos", accelerator: "CmdOrCtrl+J", click: send("combine") },
        { label: "Search…", accelerator: "CmdOrCtrl+K", click: send("search") },
      ],
    },
    {
      label: "View",
      submenu: [
        { label: "Home", accelerator: "CmdOrCtrl+1", click: send("view-home") },
        { label: "Canvas", accelerator: "CmdOrCtrl+2", click: send("view-canvas") },
        { label: "Timeline Editor", accelerator: "CmdOrCtrl+3", click: send("view-editor") },
        { label: "Brand Kit", accelerator: "CmdOrCtrl+4", click: send("view-kit") },
        { type: "separator" },
        { label: "Zoom In", accelerator: "CmdOrCtrl+=", click: send("zoom-in") },
        { label: "Zoom Out", accelerator: "CmdOrCtrl+-", click: send("zoom-out") },
        { label: "Zoom to Fit", click: send("zoom-fit") },
        { label: "Actual Size", accelerator: "CmdOrCtrl+0", click: send("zoom-100") },
        { type: "separator" },
        { label: "Focus", accelerator: "CmdOrCtrl+.", click: send("focus") },
        { label: "Light or Dark", click: send("theme") },
        { type: "separator" },
        { role: "togglefullscreen" },
        { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => win?.webContents.reload() },
        { label: "Developer Tools", accelerator: "Alt+CmdOrCtrl+I", click: () => win?.webContents.toggleDevTools() },
      ],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        { label: "Keyboard Shortcuts", click: send("shortcuts") },
        { label: "Open the Engine in Your Browser", click: () => url && void shell.openExternal(url) },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

/* ---------------- start ---------------- */

app.on("second-instance", () => {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.focus()
})
app.on("window-all-closed", () => {
  if (!mac) app.quit()
})
app.on("activate", () => {
  if (win) return
  createWindow()
  if (url) void win.loadURL(url)
})
app.on("will-quit", () => {
  try {
    server?.postMessage("quit")
    setTimeout(() => server?.kill(), 1500)
  } catch {
    // already gone
  }
})

app.whenReady().then(async () => {
  const icon = join(here, "icon.png")
  if (mac && existsSync(icon)) app.dock?.setIcon(icon)
  app.setAboutPanelOptions({ applicationName: "Video Engine", applicationVersion: app.getVersion(), copyright: "Launch videos, made from your product." })
  menu()
  createWindow()
  try {
    url = await startServer()
    await win.loadURL(url)
    if (SHOT) await shoot()
  } catch (e) {
    showProblem(e instanceof Error ? e.message : String(e))
    if (SHOT) app.exit(1)
  }
})

/** a picture of the window once it's loaded (for checks run from a terminal), then quit */
async function shoot() {
  win.setSize(Number(process.env.VIDEO_ENGINE_SHOT_W || 1440), Number(process.env.VIDEO_ENGINE_SHOT_H || 900))
  win.showInactive()
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  await wait(1500)
  if (process.env.VIDEO_ENGINE_SHOT_JS) await win.webContents.executeJavaScript(process.env.VIDEO_ENGINE_SHOT_JS).catch((e) => console.error("[shot]", e))
  await wait(Number(process.env.VIDEO_ENGINE_SHOT_WAIT || 4000))
  const img = await win.webContents.capturePage()
  writeFileSync(SHOT, img.toPNG())
  console.log(`[shot] ${SHOT}`)
  app.quit()
}
