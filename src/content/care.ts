/**
 * Hands-on care besides feeding and cleaning, as data (tuned by playtesting).
 * Times in game seconds (a whole day and night is 600).
 */
export const CARE = {
  /** Grooming filled per meter of brush strokes over a pet: a few strokes brush it out. */
  brushPerMeter: 0.9,
  /** How much of the eyes need one wipe fills (a gentle wipe of each eye does it). */
  eyeWipe: 0.5,
  /** How long a dog walk lasts. */
  walkSeconds: 40,
  /** How long a bird is out of its cage (in a safe room, with the player). */
  outingSeconds: 40,
  /** Share of a tank's water a partial water change swaps for fresh. */
  waterChange: 0.25,
};
