import type { LifeState } from "./entities/entity.ts";
import type { NeedId } from "./entities/need.ts";
import type { Random } from "./random.ts";

/** What the UI hears about: things that changed and that a player should notice. */
export type WorldEvent =
  | { type: "state"; habitatId: string; animalId: string; name: string; state: LifeState }
  | {
      type: "sign";
      habitatId: string;
      animalId: string;
      name: string;
      need: NeedId;
      low: boolean;
      level: number;
    }
  | { type: "habitat"; habitatId: string; name: string; dirty: boolean };

/** Everything a step needs from the world. One object, reused every step. */
export type StepContext = {
  /** Game time in seconds. */
  time: number;
  /** Seconds in one whole day and night. */
  cycle: number;
  night: boolean;
  /** 0 at night to 1 at day. */
  daylight: number;
  random: Random;
  events: WorldEvent[];
};
