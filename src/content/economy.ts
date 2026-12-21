import type { LifeState } from "../sim/entities/entity.ts";

/**
 * Money and the allowance, as data (tuned by playtesting). Amounts in coins.
 *
 * Once a game day the parents come by, at a random (seeded) time between
 * morning and afternoon, and pay for how well the pets were cared for since
 * they last came:
 *
 *   amount = base
 *          + perPet     × (each living pet's average care score: healthy 1 … dying 0)
 *          + perHabitat × (each habitat's average cleanliness score: spotless 1 … dirty 0)
 *
 * so healthy, happy pets and clean homes earn more, and neglect earns less.
 */
export const ALLOWANCE = {
  /** Earliest and latest hour on the in-game clock the parents come. */
  earliestHour: 9,
  latestHour: 15,
  /** Paid every day, whatever happened. */
  base: 10,
  /** Paid for each living pet, times its care score. */
  perPet: 8,
  /** Paid for each habitat with pets, times its cleanliness score. */
  perHabitat: 4,
  /** A pet's care score in each state. */
  petScore: { healthy: 1, unhappy: 0.6, sick: 0.2, dying: 0, dead: 0 } satisfies Record<
    LifeState,
    number
  >,
  /** Cleanliness at or below this scores 0; spotless scores 1. */
  dirtyBelow: 0.5,
};

/** What a new game starts with. */
export const STARTING_COINS = 100;
/** Portions of each kind's food a new game starts with. */
export const STARTING_FOOD = 12;

/**
 * Medicine and care: given by the player to a sick pet, it slows the harm while
 * the cause is being fixed and speeds healing once it is. It never fixes the
 * cause, and never heals a pet whose needs are still unmet.
 */
export const MEDICINE = {
  /** Game days a dose works for. */
  days: 1,
  /** Harm is multiplied by this while it works. */
  harm: 0.5,
  /** Healing is multiplied by this while it works. */
  heal: 3,
};
