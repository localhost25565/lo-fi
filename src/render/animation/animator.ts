import type { Bone } from "three";
import type { Action } from "../../sim/entities/animal.ts";
import type { LifeState } from "../../sim/entities/entity.ts";

/** What the simulation says an animal is doing; the animator decides how that looks. */
export type PoseInput = {
  /** Real seconds since the last frame. */
  dt: number;
  /** Seconds, for breathing, blinking and other small life details. */
  time: number;
  action: Action;
  /** Meters per second it's moving. */
  speed: number;
  state: LifeState;
  /** Meters above the floor (birds flying, fish swimming). */
  height: number;
  /** A per-pet number so pets of a breed don't move in lockstep. */
  seed: number;
  /**
   * How it feels, from its needs: 1 content (every need comfortably met),
   * 0 so-so (a need is getting low), below 0 unhappy (a need is harming it).
   */
  mood: number;
};

/** Poses a pet's skeleton every frame from what the simulation says. Lives only in render/. */
export interface Animator {
  update(input: PoseInput): void;
}

/** Eases a value toward a goal, frame-rate independent (`rate` per second). */
export function approach(current: number, goal: number, rate: number, dt: number): number {
  return current + (goal - current) * (1 - Math.exp(-rate * dt));
}

/**
 * The bones of a skeleton by name; throws if one is missing. Animators look
 * their bones up once, when made, never per frame.
 */
export function boneMap(bones: readonly Bone[]): (name: string) => Bone {
  const byName = new Map<string, Bone>();
  for (const bone of bones) byName.set(bone.name, bone);
  return (name) => {
    const bone = byName.get(name);
    if (!bone) throw new Error(`no bone ${name}`);
    return bone;
  };
}

/** Blinks every few seconds: returns how open the eyes are (0 to 1). */
export function blink(time: number, seed: number): number {
  const period = 3.5 + (seed % 1) * 2;
  const t = (time + seed * 7) % period;
  return t < 0.12 ? Math.abs(t - 0.06) / 0.06 : 1;
}
