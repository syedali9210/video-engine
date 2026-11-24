// The inspector's "All settings": off (the default), a selection shows only what's used most; on, every section it
// has. Sections that are fine-tuning say `more`, and hide until it's on.
import { createContext } from "react"

export const AllSettings = createContext(false)
