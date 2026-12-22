/**
 * XP and levels, as data (tuned by playtesting). XP only comes from good care
 * and can't be bought; neglect earns none.
 */
export const XP = {
  /** For each portion a pet eats while it isn't full (feeding the right amount). */
  perPortionEaten: 2,
  /** For scrubbing a filthy habitat spotless (less for less dirt). */
  perFullClean: 10,
  /** Each game minute a pet is healthy and happy. */
  perHealthyPetMinute: 1,
  /** When a pet's young are born, and when a baby grows up. */
  babyBorn: 10,
  babyGrownUp: 25,
  /** For giving medicine to a sick pet. */
  medicine: 5,
  /** For brushing a coat that needed it out fully (less for less). */
  perFullBrush: 6,
  /** For wiping eyes that needed it clean (less for less). */
  perFullEyeWipe: 4,
  /** For a walk, or time out of the cage, when the pet needed it. */
  outing: 4,
  /** For a water change when the water needed it. */
  waterChange: 3,
};

/** XP needed to go from level n to n + 1 is `XP_STEP × n`. */
export const XP_STEP = 40;

/** Levels at which a new habitat unlocks (the player picks its type and place). */
export const HABITAT_UNLOCK_LEVELS: readonly number[] = [10, 20, 30];
