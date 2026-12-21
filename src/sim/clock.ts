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

/** Saved form of a {@link DayNight}: nothing, it is all config. */
export type DayNightOptions = {
  /** Seconds of game time from dawn to dusk. Default: 300 (5 minutes). */
  dayLength?: number;
  /** Seconds of game time from dusk to dawn. Default: 300 (5 minutes). */
  nightLength?: number;
  /** Hour of the day at game time 0 (dawn is 6, dusk is 18). Default: 8. */
  startHour?: number;
};

/** How many seconds the light takes to fade at dawn and at dusk. */
const TWILIGHT = 30;

/**
 * Day and night, worked out from game time: about 5 minutes of day (6:00 to
 * 18:00 on the in-game clock) and 5 minutes of night (18:00 to 6:00).
 * Pure functions of time, so nothing about it needs saving.
 */
export class DayNight {
  readonly dayLength: number;
  readonly nightLength: number;
  #offset: number;

  constructor(options: DayNightOptions = {}) {
    this.dayLength = options.dayLength ?? 300;
    this.nightLength = options.nightLength ?? 300;
    if (!(this.dayLength > 0) || !(this.nightLength > 0)) {
      throw new RangeError("DayNight: day and night must be longer than 0");
    }
    const startHour = options.startHour ?? 8;
    this.#offset = this.#secondsAfterDawn(startHour);
  }

  /** Seconds in one whole day and night. */
  get cycle(): number {
    return this.dayLength + this.nightLength;
  }

  /** Seconds since the last dawn. */
  sinceDawn(time: number): number {
    const t = (time + this.#offset) % this.cycle;
    return t < 0 ? t + this.cycle : t;
  }

  /** Days begun since game time 0 (the first day is 0). */
  day(time: number): number {
    return Math.floor((time + this.#offset) / this.cycle);
  }

  /** Game time at an hour of the in-game clock on game day `day` (day 0 is the first). */
  timeAt(day: number, hour: number): number {
    return day * this.cycle + this.#secondsAfterDawn(hour) - this.#offset;
  }

  isNight(time: number): boolean {
    return this.sinceDawn(time) >= this.dayLength;
  }

  /** The in-game clock, from 0 up to 24 (6 is dawn, 18 is dusk). */
  hour(time: number): number {
    const t = this.sinceDawn(time);
    const hours =
      t < this.dayLength
        ? 6 + (t / this.dayLength) * 12
        : 18 + ((t - this.dayLength) / this.nightLength) * 12;
    return hours % 24;
  }

  /**
   * How much daylight there is, from 0 (night) to 1 (day), fading smoothly over
   * the twilight around dawn and dusk.
   */
  daylight(time: number): number {
    const t = this.sinceDawn(time);
    const fade = Math.min(TWILIGHT, this.dayLength / 2, this.nightLength / 2);
    // Distance into the day from the nearest dawn or dusk (negative at night).
    const intoDay =
      t < this.dayLength
        ? Math.min(t, this.dayLength - t)
        : -Math.min(t - this.dayLength, this.cycle - t);
    const x = Math.min(1, Math.max(0, (intoDay + fade) / (2 * fade)));
    return x * x * (3 - 2 * x);
  }

  #secondsAfterDawn(hour: number): number {
    const h = (((hour - 6) % 24) + 24) % 24;
    return h < 12 ? (h / 12) * this.dayLength : this.dayLength + ((h - 12) / 12) * this.nightLength;
  }
}
