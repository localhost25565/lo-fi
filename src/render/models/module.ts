import type { Bone } from "three";
import type { Breed } from "../../sim/entities/breed.ts";
import type { Animator } from "../animation/animator.ts";
import type { Detail } from "../kit/paint.ts";
import type { RigModel } from "../kit/rig.ts";
import type { Look } from "./looks.ts";

/**
 * What each model chunk (quadruped, bird, fish) exports. Each is loaded with
 * `import()` the first time a pet of that kind is shown, so a player only
 * downloads the animals they have.
 */
export type ModelModule = {
  buildModel(look: Look, detail: Detail): RigModel;
  createAnimator(bones: readonly Bone[], look: Look, breed: Breed): Animator;
};
