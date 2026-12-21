/**
 * Turns frame timestamps into real seconds for the game loop, and pauses the
 * game while it's hidden or closed: while paused no time goes by, and the first
 * frame after resuming counts as no time at all, so the game carries on exactly
 * where it was. Timestamps are passed in (milliseconds); nothing is read from
 * the browser here.
 */
export class FrameTimer {
  /** Longest real time one frame may count for (a slow frame doesn't jump ahead). */
  readonly maxFrame: number;
  #last = -1;
  #paused = false;

  constructor(maxFrame = 0.25) {
    this.maxFrame = maxFrame;
  }

  get paused(): boolean {
    return this.#paused;
  }

  /** The tab or app was hidden or is closing: stop time. */
  pause(): void {
    this.#paused = true;
    this.#last = -1;
  }

  /** Back again: time starts from the next frame, with nothing counted for the time away. */
  resume(): void {
    this.#paused = false;
    this.#last = -1;
  }

  /** Real seconds since the last frame (0 while paused, and on the first frame after starting or resuming). */
  tick(now: number): number {
    if (this.#paused) return 0;
    const elapsed = this.#last < 0 ? 0 : (now - this.#last) / 1000;
    this.#last = now;
    if (!(elapsed > 0) || !Number.isFinite(elapsed)) return 0;
    return Math.min(this.maxFrame, elapsed);
  }
}
