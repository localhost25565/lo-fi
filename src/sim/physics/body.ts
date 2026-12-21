/**
 * A physics body, in the habitat's meters. Only some items have one. Two kinds,
 * simple shapes only (see GAME_PLAN.md, Physics):
 *
 * - "ball": a sphere that falls, bounces, rolls to a stop and can be pushed.
 * - "hinge": something hanging from a pivot (a swing, a bell, a feather toy)
 *   that rocks when pushed and settles back.
 *
 * Bodies that stop moving go to sleep and cost nothing until something wakes them.
 */
export type BodySpec =
  | {
      type: "ball";
      radius: number;
      /** Share of speed kept on a bounce (0 to 1). */
      bounce: number;
      /** How quickly it slows while rolling, in m/s². */
      roll: number;
    }
  | {
      type: "hinge";
      /** Pivot to the center of what swings, in meters. */
      length: number;
      /** How quickly the swinging dies down (per second). */
      damping: number;
    };

/** Below this speed (m/s or rad/s) for a moment, a body falls asleep. */
export const SLEEP_SPEED = 0.02;
/** Seconds still before it sleeps. */
export const SLEEP_AFTER = 0.5;

export class Body {
  readonly spec: BodySpec;
  /** Ball: position and the one at the last step (for smooth drawing), and velocity. */
  x = 0;
  y = 0;
  z = 0;
  px = 0;
  py = 0;
  pz = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Ball: true until the world has set it on its floor. */
  unsettled = true;
  /** Hinge: angle from hanging straight down (radians), at the last step, and its speed. */
  angle = 0;
  prevAngle = 0;
  omega = 0;
  asleep = true;
  /** Seconds it has been nearly still. */
  still = 0;

  constructor(spec: BodySpec) {
    this.spec = spec;
  }

  get radius(): number {
    return this.spec.type === "ball" ? this.spec.radius : 0;
  }

  /** Puts a ball at a spot, at rest on the floor (the world sets its height). */
  place(x: number, z: number): void {
    this.x = this.px = x;
    this.z = this.pz = z;
    this.unsettled = true;
    this.rest();
  }

  /** Stops it moving. */
  rest(): void {
    this.vx = this.vy = this.vz = 0;
    this.omega = 0;
    this.angle = this.prevAngle = 0;
    this.asleep = true;
    this.still = 0;
  }

  /** A push: a change in velocity (ball, m/s) or in swing speed (hinge, rad/s, from `x`). */
  push(dx: number, dy: number, dz: number): void {
    if (this.spec.type === "ball") {
      this.vx += dx;
      this.vy += dy;
      this.vz += dz;
    } else {
      this.omega += dx;
    }
    this.asleep = false;
    this.still = 0;
  }

  /** Saved state, only while it's moving or off its rest: ball [vx, vy, vz, y]; hinge [angle, omega]. */
  toJSON(): number[] | undefined {
    if (this.spec.type === "ball") {
      if (this.asleep) return undefined;
      return [this.vx + 0, this.vy + 0, this.vz + 0, this.y + 0];
    }
    if (this.asleep && this.angle === 0) return undefined;
    // + 0 turns -0 into 0, which JSON can't tell apart anyway.
    return [this.angle + 0, this.omega + 0];
  }

  restore(state: readonly number[] | undefined): void {
    if (!state) return;
    if (this.spec.type === "ball") {
      this.vx = state[0] ?? 0;
      this.vy = state[1] ?? 0;
      this.vz = state[2] ?? 0;
      this.y = this.py = state[3] ?? 0;
      this.unsettled = false;
    } else {
      this.angle = this.prevAngle = state[0] ?? 0;
      this.omega = state[1] ?? 0;
    }
    this.asleep = false;
  }
}
