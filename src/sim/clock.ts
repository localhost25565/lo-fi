/** Saved form of a {@link Clock}. Only game time is state; the step size is config. */
export type ClockJSON = { tick?: number };

export type ClockOptions = {
  /** Seconds of game time per simulation step. Default: 1/60. */
  step?: number;
  /** Most steps run for one frame, so a long pause can't freeze the game catching up. Default: 5. */
  maxStepsPerFrame?: number;
};

/**
 * Game time and the fixed-time-step game loop.
 *
 * Each frame, the caller passes the real seconds that went by. The clock runs the
 * simulation in whole fixed steps (so results are deterministic) and keeps the
 * leftover time. `alpha` says how far the frame is between the last step and the
 * next, so rendering can draw between the last two states and motion stays smooth.
 *
 * The clock never reads the time itself: time is always passed in.
 */
export class Clock {
  #step: number;
  #maxStepsPerFrame: number;
  #tick = 0;
  #accumulator = 0;
  #dropped = 0;

  constructor(options: ClockOptions = {}) {
    const step = options.step ?? 1 / 60;
    const maxStepsPerFrame = options.maxStepsPerFrame ?? 5;
    if (!(step > 0)) throw new RangeError("Clock: step must be above 0");
    if (!(maxStepsPerFrame >= 1)) throw new RangeError("Clock: maxStepsPerFrame must be 1 or more");
    this.#step = step;
    this.#maxStepsPerFrame = Math.floor(maxStepsPerFrame);
  }

  /** Seconds of game time per step. */
  get step(): number {
    return this.#step;
  }

  /** Steps run since the game began. */
  get tick(): number {
    return this.#tick;
  }

  /** Game time in seconds at the last step. */
  get time(): number {
    return this.#tick * this.#step;
  }

  /** How far between the last step and the next this frame is, from 0 to 1. */
  get alpha(): number {
    return this.#accumulator / this.#step;
  }

  /** Real seconds skipped because a frame needed more than `maxStepsPerFrame` steps. */
  get dropped(): number {
    return this.#dropped;
  }

  /**
   * Adds `elapsed` real seconds and calls `onStep(step)` once per whole step due.
   * Returns how many steps ran. Pass the same `onStep` function every frame so no
   * garbage is made.
   */
  advance(elapsed: number, onStep: (step: number) => void): number {
    // Negative, NaN or infinite time (a clock jump, a hidden tab) counts as no time.
    if (!(elapsed > 0) || !Number.isFinite(elapsed)) return 0;
    this.#accumulator += elapsed;

    let steps = 0;
    while (this.#accumulator >= this.#step && steps < this.#maxStepsPerFrame) {
      onStep(this.#step);
      this.#accumulator -= this.#step;
      this.#tick++;
      steps++;
    }

    // Too far behind: drop the rest instead of spiralling, keep only the fraction.
    if (this.#accumulator >= this.#step) {
      const keep = this.#accumulator % this.#step;
      this.#dropped += this.#accumulator - keep;
      this.#accumulator = keep;
    }
    return steps;
  }

  toJSON(): ClockJSON {
    return this.#tick === 0 ? {} : { tick: this.#tick };
  }

  static fromJSON(json: ClockJSON, options: ClockOptions = {}): Clock {
    const clock = new Clock(options);
    clock.#tick = json.tick ?? 0;
    return clock;
  }
}
