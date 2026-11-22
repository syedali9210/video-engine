// The Studio's own cuts (a film made of Studio scenes, not one the generator draws: that one's cuts are the transition
// engine's, transitions.ts): each one's name and what it does, in a line. Pure, with no DOM: the server reads it too
// (the Claude chat's tools offer these by name).
export type Transition = "cut" | "fade" | "dissolve" | "push" | "zoom" | "blur" | "flash" | "whip" | "through" | "iris" | "wipe"

export const TRANSITIONS: { id: Transition; name: string; hint: string }[] = [
  { id: "cut", name: "Cut", hint: "Straight to the next scene, the way an edit cuts on a beat. Smoothest when the camera keeps moving the same way across it." },
  { id: "whip", name: "Whip", hint: "A fast swing with motion blur, the way the camera was going: the cut hides in the swing." },
  { id: "through", name: "Push through", hint: "The camera pushes on through the frame and lands in the next scene: one continuous push." },
  { id: "iris", name: "Iris", hint: "The next scene opens out of the subject in a growing circle, a thin ring at its edge." },
  { id: "wipe", name: "Light wipe", hint: "A line of light sweeps across and carries the next scene (and its colour) in behind it." },
  { id: "dissolve", name: "Dissolve", hint: "The two scenes cross for a moment." },
  { id: "fade", name: "Dip", hint: "Out to the background and back in: a new chapter." },
  { id: "push", name: "Push", hint: "The new scene slides the old one out." },
  { id: "zoom", name: "Zoom", hint: "Through the old scene into the new one." },
  { id: "blur", name: "Blur", hint: "A soft focus pull between the two." },
  { id: "flash", name: "Colour flash", hint: "A hard cut inside a flash of false colour, the way Raylight's films cut." },
]
