import type { SkinnedMesh } from "three";
import { LOOKS } from "../../content/animals/index.ts";
import type { Animal } from "../../sim/entities/animal.ts";
import type { Animator, PoseInput } from "../animation/animator.ts";
import type { Detail } from "../kit/paint.ts";
import { type RigModel, instantiate } from "../kit/rig.ts";
import { materials } from "../materials.ts";
import type { Look } from "../models/looks.ts";
import type { ModelModule } from "../models/module.ts";

/** Each model kind's code is its own chunk, loaded the first time it's needed. */
const loaders: Record<Look["model"], () => Promise<ModelModule>> = {
  quadruped: () => import("../models/quadruped.ts"),
  bird: () => import("../models/bird.ts"),
  fish: () => import("../models/fish.ts"),
};

const modules = new Map<Look["model"], Promise<ModelModule>>();
/** One shape per breed (and detail level), built once and shared by every pet of that breed. */
const models = new Map<string, RigModel>();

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
 * Draws one pet: its own skinned mesh around its breed's shared shape, posed
 * every frame by an animator from what the simulation says. Reads the
 * simulation, never changes it.
 */
export class AnimalView {
  readonly animal: Animal;
  readonly mesh: SkinnedMesh;
  /** Height of the model's top, in meters, for placing signs above it. */
  readonly height: number;
  #animator: Animator;
  #pose: PoseInput;

  private constructor(animal: Animal, module: ModelModule, detail: Detail) {
    this.animal = animal;
    const look = lookOf(animal.breed.id);
    const key = `${animal.breed.id}:${detail}`;
    let model = models.get(key);
    if (!model) {
      model = module.buildModel(look, detail);
      models.set(key, model);
    }
    const { mesh, bones } = instantiate(model, [materials.animal, materials.gloss]);
    mesh.castShadow = true;
    mesh.name = animal.name;
    this.mesh = mesh;
    this.height = model.height;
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
    };
  }

  static async create(animal: Animal, detail: Detail): Promise<AnimalView> {
    return new AnimalView(animal, await loadModelModule(animal.breed.id), detail);
  }

  /** `alpha` is how far between the last two simulation steps this frame is. */
  update(alpha: number, dt: number, time: number): void {
    const { animal, mesh } = this;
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
    this.#animator.update(pose);
  }

  dispose(): void {
    this.mesh.skeleton.dispose();
    this.mesh.removeFromParent();
  }
}
