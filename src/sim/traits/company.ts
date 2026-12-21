import type { Animal } from "../entities/animal.ts";
import type { Kind } from "../entities/breed.ts";
import { Need } from "../entities/need.ts";
import type { StepContext } from "../step.ts";
import { Trait } from "./trait.ts";

/** Days alone before a social animal's company need runs out. */
const DAYS_TO_LONELY = 2;

/** A flock or social animal: happiest with another animal of its kind in the same home. */
export class Company extends Trait {
  readonly with: Kind;
  #need: Need | null = null;

  constructor(settings: { with: Kind }) {
    super();
    this.with = settings.with;
  }

  override attach(animal: Animal): void {
    this.#need = animal.addNeed(
      new Need({ id: "company", low: 0.3, noticeBelow: 0.5, weight: 0.5 }),
    );
  }

  override update(animal: Animal, dt: number, ctx: StepContext): void {
    if (!this.#need) return;
    let friend = false;
    for (const other of animal.habitat?.animals ?? []) {
      if (other !== animal && other.alive && other.breed.kind === this.with) friend = true;
    }
    // Company comes back quickly (time out with the player counts too); loneliness builds slowly.
    if (animal.away === "outing") this.#need.add(dt / 30);
    else this.#need.add(friend ? (4 * dt) / ctx.cycle : -dt / (DAYS_TO_LONELY * ctx.cycle));
  }
}
