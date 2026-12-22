import { Need, type NeedId } from "./need.ts";

/** How a living thing is doing, from fine to gone. Each step is a clear, growing warning. */
export type LifeState = "healthy" | "unhappy" | "sick" | "dying" | "dead";

/** At full stress, health falls from full to nothing in this many seconds (no faster). */
export const SECONDS_TO_DIE_AT_WORST = 900;
/** Health comes back from nothing to full in this many seconds once every need is met. */
export const SECONDS_TO_HEAL = 400;
/** Below this health a pet is sick… */
export const SICK_BELOW = 0.6;
/** …and stays sick until health is back above this. */
export const WELL_ABOVE = 0.75;
/** Below this health a pet is dying (and can still be saved). */
export const DYING_BELOW = 0.25;
/** Stress below this doesn't count (rounding, a need just touching its edge). */
const STRESS_EPSILON = 0.01;

export type EntityJSON = {
  id: string;
  name: string;
  age?: number;
  health?: number;
  sick?: boolean;
  /** What harmed it most recently (kept so a memorial can say what it died of). */
  cause?: NeedId;
  needs: Record<string, number>;
};

/**
 * Base of every living thing: needs, health, age, and the life states from
 * healthy through unhappy, sick and dying to dead.
 *
 * Health only falls while a need is harming (so the pet already looks unhappy),
 * and never faster than {@link SECONDS_TO_DIE_AT_WORST}; that is what keeps the
 * "warning signs first" rule: every pet passes through each state, with time to
 * act, before it can die. Health comes back once the cause is fixed.
 */
export class Entity {
  readonly id: string;
  name: string;
  /** Age in game days. */
  age = 0;
  readonly needs: Need[] = [];
  #health = 1;
  #sick = false;
  #stress = 0;
  #worst: NeedId | null = null;
  #cause: NeedId | null = null;

  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }

  addNeed(need: Need): Need {
    if (this.need(need.id)) throw new Error(`${this.name} already has a ${need.id} need`);
    this.needs.push(need);
    return need;
  }

  need(id: NeedId): Need | undefined {
    for (const need of this.needs) if (need.id === id) return need;
    return undefined;
  }

  /** 0 (dead) to 1 (fully healthy). */
  get health(): number {
    return this.#health;
  }

  get alive(): boolean {
    return this.#health > 0;
  }

  /** How much its needs are harming it right now, 0 to 1. */
  get stress(): number {
    return this.#stress;
  }

  /** The need harming it most right now, if any. */
  get worstNeed(): NeedId | null {
    return this.#worst;
  }

  /** What harmed it most recently: after death, what it died of. */
  get cause(): NeedId | null {
    return this.#cause;
  }

  get state(): LifeState {
    if (this.#health <= 0) return "dead";
    if (this.#health < DYING_BELOW) return "dying";
    if (this.#sick) return "sick";
    if (this.#stress > STRESS_EPSILON) return "unhappy";
    return "healthy";
  }

  /** How much a need's harm counts for this one (a breed that gains weight easily…). */
  protected harmScale(_need: Need): number {
    return 1;
  }

  /** How fast health falls and comes back compared with usual (medicine changes both). */
  protected harmRate(): number {
    return 1;
  }

  protected healRate(): number {
    return 1;
  }

  /** Works out stress from the needs and moves health. `dt` in seconds. */
  updateHealth(dt: number): void {
    if (!this.alive) return;
    let stress = 0;
    let worst = 0;
    this.#worst = null;
    for (const need of this.needs) {
      const harm = need.severity * need.weight * this.harmScale(need);
      if (harm <= 0) continue;
      stress += harm;
      if (harm > worst) {
        worst = harm;
        this.#worst = need.id;
      }
    }
    this.#stress = Math.min(1, stress);

    if (this.#stress > STRESS_EPSILON) {
      this.#cause = this.#worst;
      this.#health = Math.max(
        0,
        this.#health - ((this.#stress * this.harmRate()) / SECONDS_TO_DIE_AT_WORST) * dt,
      );
    } else {
      this.#health = Math.min(1, this.#health + (this.healRate() * dt) / SECONDS_TO_HEAL);
    }
    if (this.#health < SICK_BELOW) this.#sick = true;
    else if (this.#health > WELL_ABOVE) this.#sick = false;
  }

  toJSON(): EntityJSON {
    const needs: Record<string, number> = {};
    for (const need of this.needs) needs[need.id] = need.value;
    const json: EntityJSON = { id: this.id, name: this.name, needs };
    if (this.age !== 0) json.age = this.age;
    if (this.#health !== 1) json.health = this.#health;
    if (this.#sick) json.sick = true;
    if (this.#cause) json.cause = this.#cause;
    return json;
  }

  /** Restores the saved parts onto a freshly made entity of the right kind. */
  protected restore(json: EntityJSON): void {
    this.age = json.age ?? 0;
    this.#health = json.health ?? 1;
    this.#sick = json.sick ?? false;
    // Only one of its own needs can have harmed it (a pet may come from another player).
    this.#cause = this.needs.some((need) => need.id === json.cause) ? (json.cause ?? null) : null;
    for (const need of this.needs) {
      const value = json.needs[need.id];
      if (value !== undefined) need.set(value);
    }
  }
}
