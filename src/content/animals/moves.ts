import type { Kind } from "../../sim/entities/breed.ts";

/**
 * Playing as a pet: each kind's one special move, as data. A hungry, tired or
 * sick pet can't do it (see Animal).
 */
export type SpecialMove = {
  /** What the button says. */
  name: string;
  /** How long the move lasts, and the rest before the next one (seconds). */
  seconds: number;
  rest: number;
  /** Speed during the move, as a share of the breed's running speed. */
  speed: number;
  /** A pounce's hop height (cats), as a share of body length. */
  hop?: number;
  /** How fast it climbs while flapping (birds), as a share of body length a second. */
  lift?: number;
};

export const SPECIAL_MOVES: Readonly<Record<Kind, SpecialMove>> = {
  dog: { name: "Sprint", seconds: 2, rest: 2.5, speed: 1 },
  cat: { name: "Pounce", seconds: 0.5, rest: 1.2, speed: 1.1, hop: 0.6 },
  bird: { name: "Fly up", seconds: 0.5, rest: 0.1, speed: 0.6, lift: 4 },
  fish: { name: "Dart", seconds: 0.5, rest: 1.5, speed: 1 },
};
