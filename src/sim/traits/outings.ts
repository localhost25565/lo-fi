import type { Animal } from "../entities/animal.ts";
import { Need } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/** Seconds out of the cage that fill the need from empty. */
const SECONDS_TO_FILL = 40;

/**
 * Needs time out of its cage every day (birds): the player lets it out to fly
 * about the room, which also counts as company.
 */
export class Outings extends Trait {
  readonly days: number;
  #need: Need | null = null;

  constructor(settings: { days: number }) {
    super();
    this.days = settings.days;
  }

  override attach(animal: Animal): void {
    this.#need = animal.addNeed(
      new Need({ id: "outing", low: 0.2, noticeBelow: 0.45, weight: 0.35 }, 0.9),
    );
  }

  override update(animal: Animal, dt: number, ctx: StepContext): void {
    const need = this.#need;
    if (!need) return;
    if (animal.away === "outing") need.add(dt / SECONDS_TO_FILL);
    else need.add((-0.6 * dt) / (this.days * ctx.cycle));
  }
}
