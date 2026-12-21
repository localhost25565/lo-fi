import type { Animal } from "../entities/animal.ts";
import { Need } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/** Seconds of running that fill the exercise need from empty, in a big enough habitat. */
const SECONDS_TO_FILL = 40;
/** Seconds of a walk that fill it from empty. */
const WALK_SECONDS_TO_FILL = 30;

/**
 * Needs exercise every day (dogs). Running about the yard fills the need, but
 * only up to `yard` (a cramped yard fills it more slowly); walks fill the rest.
 * A high-energy breed needs walks: a yard alone isn't enough.
 */
export class Exercise extends Trait {
  readonly perDay: number;
  readonly yard: number;
  #need: Need | null = null;

  constructor(settings: { perDay: number; yard: number }) {
    super();
    this.perDay = settings.perDay;
    this.yard = settings.yard;
  }

  override attach(animal: Animal): void {
    this.#need = animal.addNeed(
      new Need({ id: "exercise", low: 0.2, noticeBelow: 0.35, weight: 0.5 }, 0.8),
    );
  }

  override update(animal: Animal, dt: number, ctx: StepContext): void {
    const need = this.#need;
    if (!need) return;
    if (animal.away === "walk") {
      need.add(dt / WALK_SECONDS_TO_FILL);
    } else if (animal.isRunning) {
      if (need.value < this.yard) {
        const room = Math.min(1, animal.habitat?.spaceRatio ?? 1);
        need.set(Math.min(this.yard, need.value + (room * dt) / SECONDS_TO_FILL));
      }
    } else if (!animal.isSleeping) {
      // Each good run a day refills about half of it.
      need.add((-0.5 * this.perDay * dt) / ctx.cycle);
    }
  }

  override wantsToRun(_animal: Animal): boolean {
    return (this.#need?.value ?? 1) < Math.min(0.75, this.yard);
  }
}
