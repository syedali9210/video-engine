// The desktop app (electron/): whether the engine is running in it, and the commands its menu sends. Every shortcut
// is the page's own (it works the same in a browser); the menu shows them and sends the command when it's clicked. A
// shortcut the page already handled is never run twice.
type Bridge = {
  platform: string
  version: string
  /** the menu's commands: `key` is the shortcut when it came from the keyboard */
  onCommand: (cb: (cmd: string, key: string | null) => void) => () => void
  onFullscreen: (cb: (on: boolean) => void) => () => void
}
declare global {
  interface Window {
    desktop?: Bridge
  }
}

export const desktop: Bridge | undefined = typeof window !== "undefined" ? window.desktop : undefined
export const isDesktop = !!desktop
export const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform)

/** A command handler: true when it did something with it (the newest handler is asked first). */
type Handler = (cmd: string) => boolean | void
const handlers: Handler[] = []
export function onCommand(h: Handler) {
  handlers.push(h)
  return () => {
    const i = handlers.indexOf(h)
    if (i >= 0) handlers.splice(i, 1)
  }
}
export function runCommand(cmd: string) {
  for (const h of [...handlers].reverse()) if (h(cmd) === true) return true
  return false
}

/** A keyboard shortcut written one way, from a key event or from the menu's "CmdOrCtrl+Shift+Z". */
const combo = (mod: boolean, shift: boolean, alt: boolean, key: string) => `${mod ? "mod+" : ""}${shift ? "shift+" : ""}${alt ? "alt+" : ""}${key.toLowerCase()}`
export const accelCombo = (accel: string) => {
  const parts = accel.split("+")
  const key = parts.pop() ?? ""
  const has = (x: string) => parts.some((p) => p.toLowerCase() === x)
  return combo(has("cmdorctrl") || has("cmd") || has("command") || has("ctrl"), has("shift"), has("alt") || has("option"), key === "Plus" ? "=" : key)
}

if (desktop) {
  document.documentElement.classList.add("desktop", `desktop-${desktop.platform}`)
  let last: { key: string; t: number; e: KeyboardEvent | null } = { key: "", t: 0, e: null }
  addEventListener(
    "keydown",
    (e) => {
      if (e.metaKey || e.ctrlKey) last = { key: combo(true, e.shiftKey, e.altKey, e.key === "+" ? "=" : e.key), t: performance.now(), e }
    },
    true,
  )
  desktop.onCommand((cmd, key) => {
    // the page saw this shortcut a moment ago and acted on it (the menu's command arrives after the key's whole
    // dispatch, so whether a handler took it is known by then): it's done already
    if (key && last.key === accelCombo(key) && performance.now() - last.t < 500 && last.e?.defaultPrevented) return
    // typing in a field, the edit commands are the field's own
    const field = document.activeElement?.closest("input, textarea, [contenteditable]")
    if (field && (cmd === "undo" || cmd === "redo" || cmd === "select-all")) {
      document.execCommand(cmd === "select-all" ? "selectAll" : cmd)
      return
    }
    runCommand(cmd)
  })
  desktop.onFullscreen((on) => document.documentElement.classList.toggle("fullscreen", on))
}
