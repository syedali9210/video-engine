// Makes "Video Engine.app": the desktop app (electron/) as a Mac app to open from the Dock, Spotlight or Applications.
// It runs the engine from this folder (its server, your media, your canvas, .engine-data), so the app can live
// anywhere, but this folder stays where it is. Made from Electron's own app (installed with npm install): renamed,
// given the engine's icon, pointed at this folder, and signed for this Mac.
//
//   npm run app:bundle                      release/Video Engine.app
//   npm run app:bundle -- ~/Applications    there instead
import { execFileSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const fail = (why) => {
  console.error(why)
  process.exit(1)
}
if (process.platform !== "darwin") fail("The app is made on a Mac. Anywhere else, npm run app opens the same window.")
const electronApp = join(root, "node_modules", "electron", "dist", "Electron.app")
if (!existsSync(electronApp)) fail("Electron isn't here yet: run npm install (or npm run app once), then try again.")

const out = resolve(process.argv[2] || join(root, "release"))
const app = join(out, "Video Engine.app")
const res = join(app, "Contents", "Resources")
mkdirSync(out, { recursive: true })
rmSync(app, { recursive: true, force: true })
// the frameworks inside keep their links (Versions/Current), or the app won't start
cpSync(electronApp, app, { recursive: true, verbatimSymlinks: true })

// the app's own code: a few lines that run the engine's desktop app from this folder
rmSync(join(res, "default_app.asar"), { force: true })
mkdirSync(join(res, "app"), { recursive: true })
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version ?? "0.1.0"
writeFileSync(join(res, "app", "package.json"), `${JSON.stringify({ name: "video-engine-desktop", productName: "Video Engine", version, main: "main.cjs", private: true }, null, 2)}\n`)
writeFileSync(
  join(res, "app", "main.cjs"),
  `// Video Engine.app runs the engine in ${root} (made by scripts/app-bundle.mjs)\n` +
    `process.env.VIDEO_ENGINE_ROOT = process.env.VIDEO_ENGINE_ROOT || ${JSON.stringify(root)}\n` +
    `import(require("node:url").pathToFileURL(${JSON.stringify(join(root, "electron", "main.mjs"))}).href)\n`,
)

// its icon, every size a Mac asks for
const png = join(root, "electron", "icon.png")
if (existsSync(png)) {
  const set = join(mkdtempSync(join(tmpdir(), "video-engine-icon-")), "app.iconset")
  mkdirSync(set)
  for (const [name, px] of [
    ["icon_16x16", 16],
    ["icon_16x16@2x", 32],
    ["icon_32x32", 32],
    ["icon_32x32@2x", 64],
    ["icon_128x128", 128],
    ["icon_128x128@2x", 256],
    ["icon_256x256", 256],
    ["icon_256x256@2x", 512],
    ["icon_512x512", 512],
    ["icon_512x512@2x", 1024],
  ])
    execFileSync("sips", ["-z", String(px), String(px), png, "--out", join(set, `${name}.png`)], { stdio: "ignore" })
  execFileSync("iconutil", ["-c", "icns", set, "-o", join(res, "app.icns")])
  rmSync(dirname(set), { recursive: true, force: true })
}

// its name and its own identity (so macOS keeps its window, its permissions and its Dock place apart from Electron's)
const plist = join(app, "Contents", "Info.plist")
const put = (key, value) => {
  try {
    execFileSync("/usr/libexec/PlistBuddy", ["-c", `Set :${key} ${value}`, plist], { stdio: "ignore" })
  } catch {
    execFileSync("/usr/libexec/PlistBuddy", ["-c", `Add :${key} string ${value}`, plist], { stdio: "ignore" })
  }
}
put("CFBundleName", "Video Engine")
put("CFBundleDisplayName", "Video Engine")
put("CFBundleIdentifier", "app.videoengine.desktop")
put("CFBundleShortVersionString", version)
if (existsSync(join(res, "app.icns"))) put("CFBundleIconFile", "app.icns")

// signed for this Mac (changing its Info.plist undid Electron's own signature)
execFileSync("codesign", ["--force", "--deep", "--sign", "-", app], { stdio: "ignore" })

console.log(`Made ${app}`)
console.log(`It runs the engine in ${root}: keep that folder where it is. Open it, or drag it into Applications.`)
