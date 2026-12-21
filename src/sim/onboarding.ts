import type { WorldEvent } from "./step.ts";

/**
 * Onboarding as data: the product tour's steps, in order, and the one-time
 * tips shown the first time something new happens. Which ones the player has
 * seen is saved (see Player), so none ever repeats.
 */

/** The tour's steps, in order. Each waits for the player to do it for real. */
export const TOUR_STEPS = ["look", "feed", "clean", "pets", "shop", "play", "home"] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

/** One-time tips, shown the first time each thing happens. */
export const TIPS = ["hunger", "dirty", "sick", "allowance", "unlock"] as const;
export type Tip = (typeof TIPS)[number];

/** The tip a piece of news calls for, if any (whether it was seen is the player's). */
export function tipFor(event: WorldEvent): Tip | null {
  switch (event.type) {
    case "sign":
      return event.need === "food" && event.low && event.level >= 1 ? "hunger" : null;
    case "habitat":
      return event.dirty ? "dirty" : null;
    case "state":
      return event.state === "sick" ? "sick" : null;
    case "allowance":
      return "allowance";
    case "level":
      return event.newHabitat ? "unlock" : null;
    default:
      return null;
  }
}
