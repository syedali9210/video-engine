// You, as the app shows you: a name and a picture, kept in this browser (the app's own storage on this Mac). The name
// starts as this Mac's user's (server/assist.ts /__assist/me) until you write your own.
import { useSyncExternalStore } from "react"

export type Profile = { name: string; photo?: string }
const KEPT = "anim-engine:profile"
let me: Profile = (() => {
  try {
    return { name: "", ...JSON.parse(localStorage.getItem(KEPT) ?? "{}") }
  } catch {
    return { name: "" }
  }
})()
const subs = new Set<() => void>()
export function setProfile(p: Partial<Profile>) {
  me = { ...me, ...p }
  try {
    localStorage.setItem(KEPT, JSON.stringify(me))
  } catch {
    // a private window, or no room for the picture: kept for this visit
  }
  subs.forEach((f) => f())
}
let asked = false
export function useProfile() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      if (!me.name && !asked) {
        asked = true
        void fetch("/__assist/me")
          .then((r) => (r.ok ? r.json() : null))
          .then((j: { name?: string } | null) => j?.name && !me.name && setProfile({ name: j.name }))
          .catch(() => {})
      }
      return () => subs.delete(f)
    },
    () => me,
    () => me,
  )
}
/** the first letters of a name, for when there's no picture */
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "Y"
/** a picture made small: a square of 160 px, cut from its middle */
export async function shrinkPhoto(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const s = Math.min(img.naturalWidth, img.naturalHeight)
    const c = document.createElement("canvas")
    c.width = c.height = 160
    c.getContext("2d")!.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 160, 160)
    return c.toDataURL("image/jpeg", 0.86)
  } finally {
    URL.revokeObjectURL(url)
  }
}
