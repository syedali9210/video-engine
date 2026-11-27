// The engine's server, for the desktop app: Vite with the engine's own plugins (vite.config.ts), in a utility process
// of the app's (electron/main.mjs). It tells the app where it's listening, and stops when the app asks.
import { join } from "node:path"
import { createServer } from "vite"

const root = process.env.VIDEO_ENGINE_ROOT
const port = Number(process.env.VIDEO_ENGINE_PORT || 5190)

try {
  const server = await createServer({
    root,
    configFile: join(root, "vite.config.ts"),
    // its own port (the next free one from here), so it never collides with a dev server in a terminal
    server: { port, strictPort: false, open: false },
    clearScreen: false,
  })
  await server.listen()
  const local = server.resolvedUrls?.local?.[0] ?? `http://localhost:${server.config.server.port}/`
  process.parentPort.postMessage({ url: local })
  const stop = async () => {
    await server.close().catch(() => {})
    process.exit(0)
  }
  process.parentPort.on("message", (e) => e.data === "quit" && void stop())
  process.on("SIGTERM", () => void stop())
} catch (e) {
  process.parentPort.postMessage({ error: e instanceof Error ? `The engine's server didn't start: ${e.message}` : String(e) })
  process.exit(1)
}
