import { PORTION } from "./entities/animal.ts";
import type { Habitat } from "./habitats/habitat.ts";

/**
 * Player actions. Each goes through here into the simulation; the UI and
 * renderer never change the simulation themselves.
 */

/** Feed: drops one portion of food at (x, z) in the habitat. False if there's no room for more. */
export function feed(habitat: Habitat, x: number, z: number): boolean {
  return habitat.dropFood(x, z, PORTION);
}

/** How much one meter of scrubbing cleans (a filthy habitat takes a few good strokes). */
export const CLEAN_PER_METER = 0.12;

/**
 * Clean: scrubs the habitat. `distance` is how far the player scrubbed, in
 * meters of the habitat (small tanks need less scrubbing than a yard).
 */
export function clean(habitat: Habitat, distance: number): void {
  const scale = Math.max(1, Math.sqrt(habitat.spec.width * habitat.spec.depth));
  habitat.clean((distance * CLEAN_PER_METER * 6) / scale);
}
