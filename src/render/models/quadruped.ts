import type { Bone } from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import { type Animator, type PoseInput, approach, blink, boneMap } from "../animation/animator.ts";
import { type Detail, smoothstep } from "../kit/paint.ts";
import type { RigModel } from "../kit/rig.ts";
import type { Look, QuadrupedLook } from "./looks.ts";
import { buildCat } from "./pets/cat.ts";
import { buildDog } from "./pets/dog.ts";

/**
 * Dogs and cats: a body plan each (pets/dog.ts, pets/cat.ts), every breed's
 * look is numbers (looks.ts), and one animator moves them all.
 */

function asQuadruped(look: Look): QuadrupedLook {
  if (look.model !== "quadruped") throw new Error("quadruped model needs a quadruped look");
  return look;
}

export function buildModel(anyLook: Look, detail: Detail): RigModel {
  const look = asQuadruped(anyLook);
  return look.animal === "cat" ? buildCat(look, detail) : buildDog(look, detail);
}

/**
 * How each kind moves: dogs trot (diagonal legs together) and wag fast; cats
 * walk (one foot after another, a four-beat gait), sway their tails slowly and
 * now and then flick the tip.
 */
type Manner = {
  wag: number;
  wagSpeed: number;
  /** Phase offsets of the legs in a stride (FL, FR, BL, BR), as fractions of a cycle. */
  gait: readonly [number, number, number, number];
  /** How often the pet lowers its head to sniff about while idle (0: never). */
  sniff: number;
};

const DOG: Manner = { wag: 0.5, wagSpeed: 9, gait: [0, 0.5, 0.5, 0], sniff: 1 };
const CAT: Manner = { wag: 0.25, wagSpeed: 1.6, gait: [0, 0.5, 0.75, 0.25], sniff: 0.4 };
const LEGS = ["legFL", "legFR", "legBL", "legBR"] as const;

class QuadrupedAnimator implements Animator {
  #look: QuadrupedLook;
  #manner: Manner;
  #stride: number;
  #run: number;
  #rootY: number;
  #root: Bone;
  #chest: Bone;
  #hips: Bone;
  #neck: Bone;
  #head: Bone;
  #eyes: Bone;
  #earL: Bone;
  #earR: Bone;
  #tail: [Bone, Bone, Bone];
  #upper: Bone[];
  #lower: Bone[];
  #walk = 0;
  #sleep = 0;
  #eat = 0;
  #sick = 0;
  #dead = 0;
  #phase = 0;
  /** Mood, eased so expressions change gently. */
  #mood = 1;

  constructor(bones: readonly Bone[], look: QuadrupedLook, breed: Breed) {
    const bone = boneMap(bones);
    this.#look = look;
    this.#manner = breed.kind === "dog" ? DOG : CAT;
    this.#stride = look.body.elevation * 1.7;
    this.#run = breed.speed.run;
    this.#root = bone("root");
    this.#rootY = this.#root.position.y;
    this.#chest = bone("chest");
    this.#hips = bone("hips");
    this.#neck = bone("neck");
    this.#head = bone("head");
    this.#eyes = bone("eyes");
    this.#earL = bone("earL");
    this.#earR = bone("earR");
    this.#tail = [bone("tail0"), bone("tail1"), bone("tail2")];
    this.#upper = LEGS.map((name) => bone(name));
    this.#lower = LEGS.map((name) => bone(`${name}2`));
  }

  update(p: PoseInput): void {
    const { dt, time, seed } = p;
    const elev = this.#look.body.elevation;
    const manner = this.#manner;
    const moving = p.action === "move" ? Math.min(1, p.speed / Math.max(0.05, this.#run * 0.3)) : 0;
    const dead = p.state === "dead";
    this.#walk = approach(this.#walk, moving, 8, dt);
    this.#sleep = approach(this.#sleep, p.action === "sleep" || dead ? 1 : 0, 3, dt);
    this.#eat = approach(this.#eat, p.action === "eat" ? 1 : 0, 6, dt);
    this.#sick = approach(this.#sick, p.state === "sick" || p.state === "dying" ? 1 : 0, 1.5, dt);
    this.#dead = approach(this.#dead, dead ? 1 : 0, 1, dt);
    this.#mood = approach(this.#mood, p.mood, 0.8, dt);
    // Happy: livelier tail, a happy squint now and then. Sad: head, ears and tail droop.
    const happy = Math.max(0, this.#mood * 2 - 1);
    const sad = Math.max(0, -this.#mood) + 0.35 * Math.max(0, 0.5 - this.#mood);
    const awake = 1 - this.#sleep;
    const alive = 1 - this.#dead;
    const walk = this.#walk * awake;

    // Gait: each leg swings on its own timing; the knee lifts the foot as the leg swings forward.
    const fast = Math.min(1, p.speed / this.#run);
    this.#phase += (dt * p.speed * Math.PI * 2) / (this.#stride * (1 + 0.6 * fast));
    const reach = 0.32 + 0.22 * fast;
    const fold = -1.35 * this.#sleep;
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const a = this.#phase + (manner.gait[i] ?? 0) * Math.PI * 2;
      const swing = Math.sin(a) * reach * walk;
      // Moving forward while sin(a) falls: that's when the foot is in the air.
      const lift = Math.max(0, -Math.cos(a)) * walk * (0.5 + 0.4 * fast);
      const upper = this.#upper[i] as Bone;
      const lower = this.#lower[i] as Bone;
      upper.rotation.x = swing + (front ? fold : fold * 0.9) - (front ? 0 : lift * 0.35);
      // Front wrists fold back; back hocks fold forward, then the foot follows.
      lower.rotation.x = front ? lift * 1.1 : -lift * 0.2 + lift * 0.9;
      if (this.#sleep > 0.01) lower.rotation.x += (front ? 0.2 : 0.9) * this.#sleep;
    }

    // Body: bobs twice a stride and rolls a little with it; breathes; shifts its weight when idle.
    const root = this.#root;
    const breathe = Math.sin(time * (2 + this.#sick) + seed) * 0.014 * alive;
    const lying = (elev - (this.#look.body.height + this.#look.fluff) * 1.05) * this.#sleep;
    const idle = awake * (1 - this.#walk) * alive;
    root.position.y =
      this.#rootY +
      Math.abs(Math.cos(this.#phase)) * 0.03 * elev * walk -
      0.012 * elev * walk -
      lying;
    root.rotation.z =
      1.25 * this.#dead +
      Math.sin(this.#phase) * 0.03 * walk +
      Math.sin(time * 0.31 + seed) * 0.02 * idle;
    this.#hips.rotation.y = Math.sin(this.#phase) * 0.06 * walk;
    this.#chest.scale.setScalar(1 + breathe);

    // Head: looks around when idle (and now and then sniffs the floor), down to eat,
    // low when sick or asleep, nods a little in stride.
    const sniffing =
      manner.sniff *
      smoothstep(0.86, 0.97, Math.sin(time * 0.21 + seed * 2.3)) *
      idle *
      (1 - this.#eat);
    const glance =
      (Math.sin(time * 0.37 + seed * 3) + Math.sin(time * 0.23 + seed)) *
      0.3 *
      awake *
      (1 - this.#eat) *
      (1 - sniffing) *
      alive;
    this.#neck.rotation.x =
      0.95 * this.#eat +
      0.75 * sniffing +
      0.55 * this.#sleep +
      0.4 * this.#sick * awake +
      0.35 * sad * awake * (1 - this.#eat) -
      0.1 * walk +
      Math.cos(this.#phase * 2) * 0.04 * walk;
    this.#head.rotation.y = glance;
    this.#head.rotation.z = Math.sin(time * 0.5 + seed * 7) * 0.08 * idle * (1 - sniffing);
    this.#head.rotation.x =
      Math.sin(time * 9) * 0.08 * this.#eat +
      Math.sin(time * 11) * 0.05 * sniffing +
      0.25 * this.#sleep;

    // Ears twitch now and then, and lie back a little when unwell.
    const twitch = Math.max(0, Math.sin(time * 0.9 + seed * 5) - 0.95) * 6;
    const ears = 0.25 * this.#sick + 0.3 * sad;
    this.#earL.rotation.z = (-twitch * 0.2 - ears) * alive;
    this.#earR.rotation.z = (twitch * 0.15 + ears) * alive;

    // Tail: wags (a happy dog) or sways (a cat, with a flick of the tip); hangs low when unwell.
    const mood = (1 - this.#sick) * awake * alive * (1 - 0.8 * sad);
    const wagSpeed = manner.wagSpeed * (1 + 0.4 * happy);
    const wag =
      Math.sin(time * wagSpeed + seed) * manner.wag * (0.3 + 0.7 * mood) * (1 + 0.4 * happy);
    const tail0 = this.#tail[0];
    const tail1 = this.#tail[1];
    const tail2 = this.#tail[2];
    tail0.rotation.y = wag * alive;
    tail1.rotation.y = Math.sin(time * wagSpeed + seed - 0.8) * manner.wag * 0.7 * alive * mood;
    // The tail points back: turning it by a negative x lowers it.
    tail0.rotation.x =
      0.3 * this.#sleep - 0.1 * walk - 0.5 * this.#sick - 0.5 * sad * awake * (1 - this.#sick);
    tail2.rotation.y =
      0.6 * this.#sleep +
      Math.sin(time * manner.wagSpeed * 2.2 + seed) * 0.25 * mood * (manner === CAT ? 1 : 0);

    // Eyes: blink; half shut when sick, sad, or contentedly eating; a happy
    // squint now and then when all's well; shut asleep.
    const squint = happy * idle * smoothstep(0.9, 0.98, Math.sin(time * 0.43 + seed * 4));
    const open =
      Math.min(
        blink(time, seed),
        1 - 0.45 * this.#sick,
        1 - 0.45 * this.#eat,
        1 - 0.25 * sad,
        1 - 0.5 * squint,
      ) *
      (1 - 0.9 * this.#sleep);
    this.#eyes.scale.y = Math.max(0.08, open);
  }
}

export function createAnimator(bones: readonly Bone[], look: Look, breed: Breed): Animator {
  return new QuadrupedAnimator(bones, asQuadruped(look), breed);
}
