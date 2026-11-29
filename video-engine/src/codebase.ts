// A codebase added to a prompt: a folder picked on this Mac, read in the page (nothing is uploaded anywhere but to the
// AI the prompt goes to), and boiled down to what tells an AI what the product is: its tree, its readme and manifest,
// then its pages, screens and components, the most telling first, within a budget. What was read and what wasn't is
// counted, and the AI is told when there was more than it got.
export type Codebase = { name: string; files: number; read: number; chars: number; digest: string }
type Entry = { path: string; size: number; open: () => Promise<string> }

/** folders that are never the product's own words */
const SKIP = new Set(["node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", ".turbo", ".cache", "coverage", "vendor", ".venv", "venv", "__pycache__", "target", ".engine-data", "release", "Pods", "DerivedData", ".idea", ".vscode", ".expo", ".gradle", "tmp", ".parcel-cache", "storybook-static", "public"])
const TEXT = /\.(tsx?|jsx?|mjs|cjs|vue|svelte|astro|swift|kt|java|dart|py|rb|go|rs|php|cs|css|scss|html|md|mdx|json|ya?ml|toml|txt)$/i
const BUDGET = 160_000
const PER_FILE = 12_000
const MOST_FILES = 6000

/** How telling a file is about the product (lower first): its readme and manifest, docs, then its screens. */
function rank(path: string) {
  const p = path.toLowerCase()
  const base = p.split("/").pop() ?? p
  const depth = p.split("/").length
  if (/^readme(\.|$)/.test(base)) return depth
  if (/^(package\.json|pyproject\.toml|cargo\.toml|pubspec\.yaml|go\.mod|app\.json|manifest\.json)$/.test(base)) return 10 + depth
  if (/\.(md|mdx)$/.test(base) && depth <= 2 && !/changelog|license|contributing|code_of_conduct/.test(base)) return 20 + depth
  if (/(^|\/)(pages|app|routes|screens|views|features)\//.test(p) && /\.(tsx|jsx|vue|svelte|astro|swift|kt|dart)$/.test(base)) return 30 + depth
  if (/(^|\/)components?\//.test(p) && /\.(tsx|jsx|vue|svelte|swift|kt|dart)$/.test(base)) return 40 + depth
  if (/\.(tsx|jsx|vue|svelte|swift|kt|dart)$/.test(base)) return 50 + depth
  if (/\.(tsx?|jsx?|py|rb|go|rs|php|cs|java)$/.test(base) && !/(test|spec|stories|\.d\.ts$)/.test(base)) return 60 + depth
  if (/\.(css|scss)$/.test(base)) return 80 + depth
  return 90 + depth
}

async function digestOf(name: string, all: Entry[]): Promise<Codebase> {
  const text = all.filter((e) => TEXT.test(e.path) && e.size < 400_000 && !/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|.*\.min\.(js|css))$/.test(e.path))
  const order = [...text].sort((a, b) => rank(a.path) - rank(b.path) || a.size - b.size)
  const parts: string[] = []
  let chars = 0
  let read = 0
  for (const e of order) {
    if (chars >= BUDGET) break
    let body = ""
    try {
      body = await e.open()
    } catch {
      continue
    }
    if (body.includes("\u0000")) continue
    if (body.length > PER_FILE) body = `${body.slice(0, PER_FILE)}\n… (the rest of this file, ${(body.length - PER_FILE).toLocaleString()} characters, wasn't read)`
    if (chars + body.length > BUDGET && read > 0) continue
    parts.push(`<file path="${e.path}">\n${body}\n</file>`)
    chars += body.length
    read++
  }
  const tree = text
    .map((e) => e.path)
    .sort()
    .slice(0, 600)
  const note = read < text.length ? `\nThis is ${read} of its ${text.length} text files, the most telling first (readme, manifest, pages, screens, components); the tree lists ${tree.length < text.length ? `the first ${tree.length}` : "all"} of them.` : ""
  const digest = `<codebase name="${name}">\nThe product's own code, added to the prompt so the film shows what it really is: take its name, what it does, its features and its words from here.${note}\n<tree>\n${tree.join("\n")}\n</tree>\n${parts.join("\n")}\n</codebase>`
  return { name, files: text.length, read, chars, digest }
}

type DirHandle = { name: string; kind: "directory"; values: () => AsyncIterable<DirHandle | FileHandle> }
type FileHandle = { name: string; kind: "file"; getFile: () => Promise<File> }

/** A folder picked on this Mac, read: the system's folder picker where the browser has it (it never walks into the
    skipped folders), else a folder upload field. null when nothing was picked. */
export async function pickCodebase(): Promise<Codebase | null> {
  const w = window as unknown as { showDirectoryPicker?: (o?: object) => Promise<DirHandle> }
  if (w.showDirectoryPicker) {
    let root: DirHandle
    try {
      root = await w.showDirectoryPicker({ id: "codebase", mode: "read" })
    } catch (e) {
      if ((e as Error).name === "AbortError") return null
      throw e
    }
    const all: Entry[] = []
    const walk = async (d: DirHandle, at: string) => {
      for await (const h of d.values()) {
        if (all.length >= MOST_FILES) return
        if (h.kind === "directory") {
          if (!SKIP.has(h.name) && !h.name.startsWith(".")) await walk(h, `${at}${h.name}/`)
        } else if (TEXT.test(h.name)) {
          const f = await h.getFile()
          all.push({ path: `${at}${h.name}`, size: f.size, open: () => f.text() })
        }
      }
    }
    await walk(root, "")
    return digestOf(root.name, all)
  }
  // Safari: a folder upload field (the browser lists every file, then only the ones kept are read)
  const files = await new Promise<File[]>((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    ;(input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true
    input.onchange = () => resolve([...(input.files ?? [])])
    input.addEventListener("cancel", () => resolve([]))
    input.click()
  })
  if (!files.length) return null
  const rel = (f: File) => (f as File & { webkitRelativePath: string }).webkitRelativePath || f.name
  const name = rel(files[0]).split("/")[0] || "Codebase"
  const all = files
    .map((f) => ({ f, path: rel(f).split("/").slice(1).join("/") }))
    .filter(({ path }) => path && !path.split("/").some((part, i, a) => i < a.length - 1 && (SKIP.has(part) || part.startsWith("."))))
    .slice(0, MOST_FILES)
    .map(({ f, path }) => ({ path, size: f.size, open: () => f.text() }))
  return digestOf(name, all)
}
