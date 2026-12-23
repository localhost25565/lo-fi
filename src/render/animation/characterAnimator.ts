import type { Bone } from "three";
import { ARM_HANG } from "../models/character/part.ts";
import { approach, blink, boneMap } from "./animator.ts";

/** What the character can do on its stage, in the order the pose button goes through them. */
export const CHARACTER_POSES = ["relaxed", "wave", "proud", "cheer", "dance"] as const;
export type CharacterPose = (typeof CHARACTER_POSES)[number];

/** Bones the animator turns. */
const JOINTS = [
  "hips",
  "spine",
  "head",
  "armL",
  "armR",
  "foreL",
  "foreR",
  "legL",
  "legR",
  "shinL",
  "shinR",
] as const;
type Joint = (typeof JOINTS)[number];

/** How quickly it moves into a new pose (per second). */
const EASE = 9;
/** The moment a pose is held at with reduce motion. */
const STILL = 0.4;

/**
 * Moves the character: breathing, blinking and looking around, and a few
 * poses it eases between. Every frame sets goals for the joints and the joints
 * ease toward them, so changing pose is always smooth.
 */
export class CharacterAnimator {
  pose: CharacterPose = "relaxed";
  #bones = new Map<Joint, Bone>();
  #eyes: Bone | null = null;
  #hipsY = 0;
  /** Joint turns as x, y, z triples, in the order of JOINTS: where they are and where they're going. */
  #now = new Float32Array(JOINTS.length * 3);
  #goal = new Float32Array(JOINTS.length * 3);
  #lift = 0;

  /** Takes over a new skeleton (the look changed), keeping the pose it was in. */
  attach(bones: readonly Bone[]): void {
    const bone = boneMap(bones);
    for (const joint of JOINTS) this.#bones.set(joint, bone(joint));
    this.#eyes = bone("eyes");
    this.#hipsY = bone("hips").position.y;
    this.#apply();
  }

  #set(joint: Joint, x: number, y: number, z: number): void {
    const i = JOINTS.indexOf(joint) * 3;
    this.#goal[i] = x;
    this.#goal[i + 1] = y;
    this.#goal[i + 2] = z;
  }

  /**
   * One arm: `out` lifts it away from the body (radians; 0 hangs down),
   * `forward` swings it to the front, and the elbow bends further out (or in,
   * below 0) and forward.
   */
  #arm(side: 1 | -1, out: number, forward: number, elbowOut: number, elbowForward: number): void {
    this.#set(side > 0 ? "armL" : "armR", -forward, 0, side * (out - ARM_HANG.upper));
    this.#set(side > 0 ? "foreL" : "foreR", -elbowForward, 0, side * (elbowOut - ARM_HANG.fore));
  }

  /** One leg: the thigh lifts forward by `raise` and the knee folds back by `bend`. */
  #leg(side: 1 | -1, raise: number, bend: number): void {
    this.#set(side > 0 ? "legL" : "legR", -raise, 0, 0);
    this.#set(side > 0 ? "shinL" : "shinR", bend, 0, 0);
  }

  update(time: number, dt: number, reduceMotion: boolean): void {
    const t = reduceMotion ? STILL : time;
    const breath = Math.sin(t * 2.1);
    // Standing at ease; each pose below changes only what it needs.
    this.#set("hips", 0, 0, 0);
    this.#set("spine", breath * 0.012, 0, Math.sin(t * 0.8) * 0.015);
    this.#set("head", breath * -0.01, 0, 0);
    this.#arm(1, 0.05 + breath * 0.012, 0.02, 0, 0.18);
    this.#arm(-1, 0.05 + breath * 0.012, 0.02, 0, 0.18);
    this.#leg(1, 0, 0);
    this.#leg(-1, 0, 0);
    let lift = 0;

    if (this.pose === "relaxed") {
      // Looks around now and then.
      const look = Math.sin(t * 0.45) * Math.sin(t * 0.23 + 1);
      this.#set("head", breath * -0.01, look * 0.45, Math.sin(t * 0.6) * 0.03);
      this.#set("spine", breath * 0.012, look * 0.08, Math.sin(t * 0.8) * 0.02);
    } else if (this.pose === "wave") {
      this.#arm(-1, 1.6, 0.2, 0.85 + Math.sin(t * 8) * 0.32, 0);
      this.#set("spine", 0, 0, 0.04);
      this.#set("head", 0, 0, 0.1 + Math.sin(t * 2) * 0.03);
    } else if (this.pose === "proud") {
      // Hands on hips, chest up.
      this.#arm(1, 0.82, -0.12, -1.62, 0.12);
      this.#arm(-1, 0.82, -0.12, -1.62, 0.12);
      this.#set("spine", -0.05 + breath * 0.015, 0, 0);
      this.#set("head", -0.04, Math.sin(t * 0.5) * 0.25, 0);
    } else if (this.pose === "cheer") {
      // Little hops with both arms up; the knees tuck as it leaves the ground.
      const hop = Math.max(0, Math.sin(t * 6.5));
      const pump = Math.sin(t * 6.5) * 0.12;
      this.#arm(1, 2.1 + pump, 0.1, 0.12, 0);
      this.#arm(-1, 2.1 + pump, 0.1, 0.12, 0);
      this.#leg(1, hop * 0.22, hop * 0.45);
      this.#leg(-1, hop * 0.22, hop * 0.45);
      this.#set("head", -0.12, 0, 0);
      lift = hop * 0.07;
    } else {
      // Steps from foot to foot, arms pumping the other way.
      const beat = Math.sin(t * 5);
      const left = Math.max(0, beat);
      const right = Math.max(0, -beat);
      this.#leg(1, left * 0.5, left * 0.95);
      this.#leg(-1, right * 0.5, right * 0.95);
      this.#arm(1, 0.3, 0.25 - beat * 0.45, 0, 1.5);
      this.#arm(-1, 0.3, 0.25 + beat * 0.45, 0, 1.5);
      this.#set("spine", 0.02, beat * 0.16, beat * 0.07);
      this.#set("head", Math.sin(t * 10) * 0.05, beat * -0.1, beat * -0.09);
      lift = Math.abs(beat) * 0.012;
    }

    for (let i = 0; i < this.#now.length; i++) {
      const goal = this.#goal[i] ?? 0;
      this.#now[i] = reduceMotion ? goal : approach(this.#now[i] ?? 0, goal, EASE, dt);
    }
    this.#lift = reduceMotion ? 0 : approach(this.#lift, lift, EASE * 2, dt);
    this.#eyes?.scale.setY(reduceMotion ? 1 : Math.max(0.08, blink(time, 0)));
    this.#apply();
  }

  #apply(): void {
    JOINTS.forEach((joint, i) => {
      const now = this.#now;
      this.#bones
        .get(joint)
        ?.rotation.set(now[i * 3] ?? 0, now[i * 3 + 1] ?? 0, now[i * 3 + 2] ?? 0);
    });
    const hips = this.#bones.get("hips");
    if (hips) hips.position.y = this.#hipsY + this.#lift;
  }
}
