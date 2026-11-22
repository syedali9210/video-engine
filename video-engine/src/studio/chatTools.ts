// What the Studio's chat with Claude may do to a film, and what Claude is told about the Studio: the system prompt and
// the tools, read by the server (server/claude.ts sends them with every turn) and by the page (src/studio/chatRun.ts
// runs the tools on the film that's open). Every choice a tool offers is the engine's own list (its cuts, its motion
// styles, its grounds), so a change there reaches the chat without an edit here. Pure, with no DOM.
import { GROUND_TONES } from "./graph.ts"
import { TRANSITIONS } from "./sceneCuts.ts"
import { STYLES, STYLE_IDS } from "./styles.ts"
import { CATALOGUE } from "./transitions.ts"

/** every cut a scene can be given: the transition engine's (a generated film) and the Studio's own (a Studio film) */
export const CHAT_CUTS = [...new Set([...Object.keys(CATALOGUE), ...TRANSITIONS.map((t) => t.id)])]

export const CHAT_SYSTEM = `You edit a short launch film in Video Engine, a motion design studio, through tools that change the film the person has open. Every message from them starts with the film as it is now, inside <film> tags, and which scene they have picked.

How films work here:
- A generated film is drawn by the engine from a plan. Each scene has a kind (words, brand, cards, engine pictures, the closing call to action), a ground (${GROUND_TONES.join(", ")}) and a cut into it. The engine fits every scene's length to its own animation, so a length you set is a minimum. After every change the engine judges the film against its gates (scenes finish, words stay up long enough to read, nothing sits still, colours stay in one family, no three cuts alike) and switches what fails; the tool result says what it found.
- Words are never turned, the camera stays square on words, and every shape is a moving gradient in the brand's colours.
- A Studio film is built from scenes with their own layers: only its words, cuts, lengths and order can be changed here.

How to work:
- "This scene", "here" and "it" mean the picked scene. Scenes are numbered from 1.
- Make the change with the tools, then answer in one or two short sentences saying what changed. No lists, no headings.
- When they want a scene to look different without saying how, regenerate it: a new take that still passes the gates.
- If something can't be done with these tools, say so in one sentence and offer the nearest thing that can.`

const scene = { type: "integer", description: "The scene's number (1 is the first)." }
const tool = (name: string, description: string, properties: Record<string, unknown>) => ({
  name,
  description,
  strict: true,
  input_schema: { type: "object" as const, properties, required: Object.keys(properties), additionalProperties: false },
})

export const CHAT_TOOLS = [
  tool("set_words", "Change what a scene says: a words scene's line, the brand scene's name, the closing call to action, or a Studio scene's main title.", { scene, text: { type: "string", description: "The new words, exactly as they should read on screen." } }),
  tool("set_cut", "Change the transition into a scene. 'auto' hands the choice back to the engine.", { scene, cut: { type: "string", enum: [...CHAT_CUTS, "auto"] } }),
  tool("regenerate_scene", "Draw a scene again from a new seed: a different take of it that passes the gates. The rest of the film stays as it is.", { scene }),
  tool("set_ground", "Change what a generated scene stands on.", { scene, tone: { type: "string", enum: [...GROUND_TONES] } }),
  tool("set_style", `Change how the whole generated film moves: ${STYLE_IDS.map((id) => `${id} (${STYLES[id].name})`).join(", ")}.`, { style: { type: "string", enum: STYLE_IDS } }),
  tool("set_length", "Set a scene's length in seconds. In a generated film it's a minimum: the engine lengthens a scene until its animation has finished and held.", { scene, seconds: { type: "number" } }),
  tool("add_scene", "Add a scene of words to a generated film, after the given scene (0 puts it first).", { after: { type: "integer" }, text: { type: "string" } }),
  tool("remove_scene", "Take a scene out of the film.", { scene }),
  tool("move_scene", "Move a scene to another place in the film.", { scene, to: { type: "integer", description: "Its new number." } }),
  tool("set_color", "Change the brand colour the film's gradients are drawn from.", { hex: { type: "string", description: "A colour like #3d5afe." } }),
  tool("pick_scene", "Pick a scene in the editor, to show it.", { scene }),
]
export type ChatToolName = (typeof CHAT_TOOLS)[number]["name"]
