import type { Animal } from "../entities/animal.ts";
import { Need } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/** Seconds of running that fill the exercise need from empty, in a big enough habitat. */
const SECONDS_TO_FILL = 40;

/**
 * Needs to run about every day (dogs). Running fills the need; a cramped habitat
 * fills it more slowly, because there's no room to run.
 */
export class Exercise extends Trait {
  readonly perDay: number;
  #need: Need | null = null;

  constructor(settings: { perDay: number }) {
    super();
    this.perDay = settings.perDay;
  }

  override attach(animal: Animal): void {
    this.#need = animal.addNeed(
      new Need({ id: "exercise", low: 0.2, noticeBelow: 0.35, weight: 0.5 }, 0.8),
    );
  }

  override update(animal: Animal, dt: number, ctx: StepContext): void {
    const need = this.#need;
    if (!need) return;
    if (animal.isRunning) {
      const room = Math.min(1, animal.habitat?.spaceRatio ?? 1);
      need.add((room * dt) / SECONDS_TO_FILL);
    } else if (!animal.isSleeping) {
      // Each good run a day refills about half of it.
      need.add((-0.5 * this.perDay * dt) / ctx.cycle);
    }
  }

  override wantsToRun(_animal: Animal): boolean {
    return (this.#need?.value ?? 1) < 0.75;
  }
}
