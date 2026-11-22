// The engine's voice while it works. A verb that changes every couple of seconds ("Storyboarding…", "Kerning…"),
// and under it a line that changes more slowly: a quip, a maxim, or a tip that teaches the app while you wait.
// Lists are shuffled per session so a long render doesn't repeat the same order every time.

/** What the engine says it's doing, a gerund at a time. Film-flavoured, a little silly, never alarming. */
export const GERUNDS = [
  "Pondering",
  "Storyboarding",
  "Kerning",
  "Colour-grading",
  "Choreographing",
  "Keyframing",
  "Tweening",
  "Combobulating",
  "Framing the shot",
  "Easing the curves",
  "Lighting the set",
  "Clapping the slate",
  "Rolling camera",
  "Cutting on the beat",
  "Rehearsing the hook",
  "Polishing the glass",
  "Herding keyframes",
  "Untangling bezier curves",
  "Bribing the GPU",
  "Counting frames",
  "Tightening the cuts",
  "Fluffing the gradients",
  "Finessing",
  "Percolating",
  "Marinating",
  "Tinkering",
  "Conjuring",
  "Noodling",
]

/** Under the verb: quips, a few short maxims (attributed), and tips that teach the app. */
export const QUOTES: { text: string; by?: string; tip?: boolean }[] = [
  { text: "Less, but better.", by: "Dieter Rams" },
  { text: "The details are not the details. They make the design.", by: "Charles Eames" },
  { text: "Simplicity is the ultimate sophistication.", by: "Attributed to Leonardo da Vinci" },
  { text: "Creativity takes courage.", by: "Henri Matisse" },
  { text: "Good design is as little design as possible.", by: "Dieter Rams" },
  { text: "Art is never finished, only abandoned.", by: "Attributed to Leonardo da Vinci" },
  { text: "Somewhere, a keyframe is finding its curve." },
  { text: "The device is practising its best angle." },
  { text: "Titles land on the beat. We checked twice." },
  { text: "Pixels are being placed with unreasonable care." },
  { text: "No gradients were harmed in the making of this film." },
  { text: "The end card is fixing its hair." },
  { text: "A great hook lasts three seconds. Rendering takes a little longer." },
  { text: "Every cut has a carrier. Every carrier has a cut." },
  { text: "Your product looks good in this light." },
  { text: "Space plays the film; a click on the frame pauses it.", tip: true },
  { text: "Ctrl K finds any template, action or piece of your work.", tip: true },
  { text: "Quick draft renders at half size: great for checking the pacing.", tip: true },
  { text: "Drop your screens in Product once, and every template uses them.", tip: true },
  { text: "Click any word on the film to edit it right where it sits.", tip: true },
  { text: "Ctrl Z undoes a whole burst of changes in one step.", tip: true },
]

const shuffle = <T,>(a: T[]) => {
  const b = a.slice()
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}
/** One order per session, so two waits in a row don't open on the same words. */
export const SESSION_GERUNDS = shuffle(GERUNDS)
export const SESSION_QUOTES = shuffle(QUOTES)

/** What the engine says while it makes one scene, by what the scene is: specific, a little silly, never alarming.
    `{w}` is the scene's own words when it has some. */
const SCENE_LINES: Record<string, string[]> = {
  words: ["Kerning “{w}” until it behaves", "Teaching “{w}” to stand up straight", "Giving “{w}” room to breathe", "Easing “{w}” in, letter by letter"],
  prompt: ["Typing the prompt with two careful fingers", "Letting the newest letters settle", "Fluffing the prompt box"],
  brand: ["Polishing the mark until it squeaks", "Rolling out the name, gently", "Opening the iris on the logo"],
  tour: ["Giving the camera a tour of the product", "Snapping in on the good bits", "Pointing at the button everyone wants"],
  component: ["Building the panel one piece at a time", "Putting every button exactly where it lives", "Typing the title in its own font", "Drawing the dividers with a steady hand"],
  panel: ["Unfolding the panel from a blob", "Growing the panel down its rows"],
  app: ["Opening the app from its icon", "Swinging the window in from its corner"],
  orbit: ["Getting the logos into orbit", "Spinning up the integrations"],
  cards: ["Dealing the cards", "Turning one card into the next"],
  stack: ["Stacking the cards neatly", "Scrolling the stack past the camera"],
  end: ["Saving the best line for last", "Wrapping the closing line round the mark"],
  dither: ["Dithering the butterfly's wings, dot by dot", "Unfolding the flower in eight-by-eight", "Teaching pixels to flap"],
  cartoon: ["Inking the doodles, slightly wobbly on purpose", "Boiling the lines on eights", "Popping the blob, squash and stretch"],
  mograph: ["Shuffling the panels like a deck", "Sliding the panels into place", "Drawing a selection box, precisely"],
  geometry: ["Persuading circles to become lines", "Rolling the numbers until they land", "Swelling the dot until it's the whole frame", "Herding the dashes left to right"],
  embed: ["Framing pictures inside pictures", "Hanging the frames straight"],
  satin: ["Weaving the satin, thread by thread", "Catching the sheen on the folds"],
}
/** A line for scene `i` (its kind: a flow scene's kind or engine), its words, changing every few seconds as it renders. */
export function sceneLine(kind: string, words = "", i = 0, tick = 0) {
  const lines = SCENE_LINES[kind] ?? SCENE_LINES.words
  const pick = lines[(i * 7 + tick) % lines.length]
  const w = words.length > 34 ? `${words.slice(0, 32).trim()}…` : words
  return (w ? pick : pick.replace(/ “\{w\}”/, " the words").replace("{w}", "the words")).replace("{w}", w) + "…"
}
