import { type Bone, SkinnedMesh } from "three";
import { LOOKS } from "../../content/animals/index.ts";
import type { Animal } from "../../sim/entities/animal.ts";
import type { Animator, PoseInput } from "../animation/animator.ts";
import { smoothstep } from "../kit/paint.ts";
import type { Detail } from "../kit/paint.ts";
import { instantiate } from "../kit/rig.ts";
import { depthMaterials, materials } from "../materials.ts";
import type { Look } from "../models/looks.ts";
import type { ModelModule } from "../models/module.ts";
import { type Dressed, dress, petShape, undress } from "./petDyes.ts";
import type { PetLook } from "../../sim/entities/petLook.ts";

/** Each model kind's code is its own chunk, loaded the first time it's needed. */
const loaders: Record<Look["model"], () => Promise<ModelModule>> = {
  quadruped: () => import("../models/quadruped.ts"),
  bird: () => import("../models/bird.ts"),
  fish: () => import("../models/fish.ts"),
};

const MATERIALS = [materials.animal, materials.gloss, materials.sheer];

const modules = new Map<Look["model"], Promise<ModelModule>>();

function lookOf(breedId: string): Look {
  const look = LOOKS[breedId];
  if (!look) throw new Error(`no look for ${breedId}`);
  return look;
}

/** Loads (once) the model code for a breed's kind. */
export function loadModelModule(breedId: string): Promise<ModelModule> {
  const kind = lookOf(breedId).model;
  let module = modules.get(kind);
  if (!module) {
    module = loaders[kind]();
    modules.set(kind, module);
  }
  return module;
}

/**
 * How a pet feels, for its expression: 1 when every need is comfortably met,
 * falling to 0 as its lowest need nears the point it shows a first sign, and
 * below 0 while a need is harming it.
 */
function mood(animal: Animal): number {
  if (animal.stress > 0) return -Math.min(1, 0.4 + animal.stress * 3);
  let comfort = 1;
  for (const need of animal.needs) {
    comfort = Math.min(comfort, smoothstep(need.noticeBelow, need.noticeBelow + 0.2, need.value));
  }
  return comfort;
}

/**
 * Draws one pet: its own skinned mesh around its breed's shared shape, in its
 * own colors and with what it wears, posed every frame by an animator from
 * what the simulation says. Reads the simulation, never changes it.
 */
export class AnimalView {
  /** Dev gallery only: shows this mood instead of the pet's own. */
  moodOverride: number | null = null;
  readonly animal: Animal;
  readonly mesh: SkinnedMesh;
  /** Height of a grown-up's top, in meters. */
  readonly adultHeight: number;
  #animator: Animator;
  #pose: PoseInput;
  #head: Bone | undefined;
  #shownGrowth = -1;
  #detail: Detail;
  #dressed: Dressed;
  /** The look it was last dressed in (a pet gets a new one whenever its look changes). */
  #shownLook: PetLook;
  #worn: SkinnedMesh[] = [];

  private constructor(animal: Animal, module: ModelModule, detail: Detail) {
    this.animal = animal;
    const look = lookOf(animal.breed.id);
    const model = petShape(animal.breed.id, module, detail);
    this.#detail = detail;
    this.#shownLook = animal.look;
    this.#dressed = dress(animal, animal.look, detail);
    const { mesh, bones } = instantiate({ ...model, geometry: this.#dressed.body }, MATERIALS);
    mesh.castShadow = true;
    mesh.customDepthMaterial = depthMaterials.skinned;
    mesh.name = animal.name;
    this.mesh = mesh;
    this.adultHeight = model.height;
    this.#head = bones.find((bone) => bone.name === "head");
    this.#animator = module.createAnimator(bones, look, animal.breed);
    let seed = 0;
    for (const char of animal.id) seed = (seed * 31 + char.charCodeAt(0)) % 1000;
    this.#pose = {
      dt: 0,
      time: 0,
      action: "idle",
      speed: 0,
      state: "healthy",
      height: 0,
      seed: seed / 97,
      mood: 1,
    };
    this.#putOn();
  }

  static async create(animal: Animal, detail: Detail): Promise<AnimalView> {
    return new AnimalView(animal, await loadModelModule(animal.breed.id), detail);
  }

  /** Height of the model's top as it is now (babies are smaller), for placing signs above it. */
  get height(): number {
    return this.adultHeight * this.mesh.scale.y;
  }

  /**
   * Babies: smaller, rounder and with bigger heads and shorter legs, growing
   * into adult proportions. Only redone when the growth changes visibly.
   */
  #grow(): void {
    const animal = this.animal;
    const growth = Math.round(animal.growth * 100) / 100;
    if (growth === this.#shownGrowth) return;
    this.#shownGrowth = growth;
    const young = 1 - growth;
    const size = animal.size;
    // Squashed a little top to bottom (shorter legs) and wider (rounder).
    this.mesh.scale.set(
      size * (1 + 0.14 * young),
      size * (1 - 0.16 * young),
      size * (1 + 0.06 * young),
    );
    if (this.#head) {
      const head = 1 + 0.45 * young;
      // Undo the squash on the head so it stays round.
      this.#head.scale.set(head / (1 + 0.14 * young), head / (1 - 0.16 * young), head);
    }
  }

  /** Meshes for what it wears, moving with the very same bones. */
  #putOn(): void {
    for (const mesh of this.#worn) mesh.removeFromParent();
    this.#worn = this.#dressed.worn.map((geometry) => {
      const mesh = new SkinnedMesh(geometry, MATERIALS);
      mesh.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      mesh.frustumCulled = false;
      this.mesh.add(mesh);
      return mesh;
    });
  }

  /** Changes into the pet's look as it is now, if it's another one. */
  #change(): void {
    const { animal } = this;
    if (animal.look === this.#shownLook) return;
    this.#shownLook = animal.look;
    const before = this.#dressed;
    this.#dressed = dress(animal, animal.look, this.#detail);
    this.mesh.geometry = this.#dressed.body;
    this.#putOn();
    undress(before);
  }

  /** `alpha` is how far between the last two simulation steps this frame is. */
  update(alpha: number, dt: number, time: number): void {
    const { animal, mesh } = this;
    this.#grow();
    this.#change();
    const a = animal.previous;
    const b = animal.position;
    mesh.position.set(
      a.x + (b.x - a.x) * alpha,
      a.y + (b.y - a.y) * alpha,
      a.z + (b.z - a.z) * alpha,
    );
    let turn = animal.heading - animal.previousHeading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    mesh.rotation.y = animal.previousHeading + turn * alpha;

    const pose = this.#pose;
    pose.dt = dt;
    pose.time = time;
    pose.action = animal.action;
    pose.speed = animal.speed;
    pose.state = animal.state;
    pose.height = b.y - (animal.habitat?.floorY ?? 0);
    pose.mood = this.moodOverride ?? mood(animal);
    this.#animator.update(pose);
  }

  dispose(): void {
    undress(this.#dressed);
    this.mesh.skeleton.dispose();
    this.mesh.removeFromParent();
  }
}
