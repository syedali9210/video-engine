// The page's one way to the desktop app (src/desktop.ts reads it): which platform, the menu's commands, full screen.
// Nothing else of the app or the machine is reachable from the page.
const { contextBridge, ipcRenderer } = require("electron")

const listen = (channel, wrap) => (cb) => {
  const h = (_e, ...args) => wrap(cb, ...args)
  ipcRenderer.on(channel, h)
  return () => ipcRenderer.removeListener(channel, h)
}

contextBridge.exposeInMainWorld("desktop", {
  platform: process.platform,
  version: process.versions.electron,
  onCommand: listen("desktop:command", (cb, cmd, key) => cb(String(cmd), key ? String(key) : null)),
  onFullscreen: listen("desktop:fullscreen", (cb, on) => cb(!!on)),
})

// the window's bar leaves room for its three buttons from the first paint
addEventListener("DOMContentLoaded", () => document.documentElement.classList.add("desktop", `desktop-${process.platform}`))
