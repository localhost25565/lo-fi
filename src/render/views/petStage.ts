import {
  type BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LOOKS } from "../../content/animals/index.ts";
import { type Action, Animal } from "../../sim/entities/animal.ts";
import type { PetLook } from "../../sim/entities/petLook.ts";
import { approach } from "../animation/animator.ts";
import { type Detail, paintGradient } from "../kit/paint.ts";
import { materials } from "../materials.ts";
import { buildStage } from "../models/character.ts";
import { palette } from "../palette.ts";
import type { QualitySettings } from "../quality.ts";
import type { SceneView } from "../scene.ts";
import { AnimalView } from "./animalView.ts";
import type { Framing } from "./habitatView.ts";

/** What a pet on the stage can show, so every option can be seen as it'll look at home. */
export const PET_POSES = ["idle", "move", "eat", "sleep"] as const satisfies readonly Action[];
export type PetPose = (typeof PET_POSES)[number];

/** How tall, and how far out from the middle, a pet may reach on the stage. */
const TALL = 1.35;
const WIDE = 0.8;

/** How far above its perch a bird flutters (meters). */
const FLUTTER = 0.035;

/** A wooden stand for a bird, its bar's top `height` above the stage. */
function buildPerch(height: number, detail: Detail): BufferGeometry {
  const sides = 12 + detail * 4;
  const bar = new CapsuleGeometry(0.045, 0.62, 4 + detail, sides);
  bar.rotateZ(Math.PI / 2);
  bar.translate(0, height - 0.045, 0);
  const post = new CylinderGeometry(0.036, 0.042, height - 0.05, sides);
  post.translate(0, (height - 0.05) / 2, 0);
  const foot = new CylinderGeometry(0.15, 0.17, 0.05, sides * 2);
  foot.translate(0, 0.025, 0);
  const wood = { bottom: palette.bark, top: palette.peach };
  const parts = [bar, post, foot].map((part) => paintGradient(part.toNonIndexed(), wood));
  const merged = mergeGeometries(parts);
  for (const part of [bar, post, foot, ...parts]) part.dispose();
  return merged;
}

/**
 * One pet on the small round turntable the player's character stands on, for
 * customization. It's a stand-in with the pet's breed, age and look: the real
 * one goes on with its day, and only gets the new look when it's saved. Pets of
 * every size are shown about as big.
 */
export class PetStage implements SceneView {
  readonly root = new Group();
  readonly indoor = false;
  readonly framing: Framing = {
    target: new Vector3(0, 0.82, 0),
    distance: 3.1,
    minDistance: 1.6,
    maxDistance: 4.5,
    shadowExtent: 1.2,
  };
  #animal: Animal;
  #view: AnimalView;
  #stage: Mesh;
  /** What a bird sits on, high enough for its tail to hang free. */
  #perch: Mesh | null = null;
  /** Holds the pet, scaled to the stage. */
  #stand = new Group();
  /** Where the stand is for its middle to be over the stage's, standing and lying down. */
  #middle = 0;
  #lying = 0;
  #pose: PetPose = "idle";
  #lastTime: number | null = null;
  #goalTurn = 0;

  private constructor(animal: Animal, view: AnimalView, quality: QualitySettings) {
    this.#animal = animal;
    this.#view = view;
    // At its best, whatever its needs are right now.
    view.moodOverride = 1;
    view.update(1, 0, 0);
    this.#stage = new Mesh(buildStage(quality.detail), materials.smooth);
    this.#stage.receiveShadow = true;
    this.#stand.add(view.mesh);
    this.#fit(quality.detail);
    this.root.add(this.#stage, this.#stand);
  }

  static async create(pet: Animal, look: PetLook, quality: QualitySettings): Promise<PetStage> {
    // The same id: it looks around in the pet's own rhythm.
    const animal = new Animal(pet.id, pet.name, pet.breed, pet.personality, {
      sex: pet.sex,
      age: pet.age,
    });
    animal.look = look;
    return new PetStage(animal, await AnimalView.create(animal, quality.detail), quality);
  }

  /** Scales the pet to the stage, its middle over the middle. Birds get a perch; fish float. */
  #fit(detail: Detail): void {
    const stand = this.#stand;
    const { mesh } = this.#view;
    const box = mesh.geometry.boundingBox;
    if (!box) return;
    const { min, max } = box;
    const size = mesh.scale;
    const middle = ((min.z + max.z) / 2) * size.z;
    const out = Math.hypot(((max.z - min.z) / 2) * size.z, ((max.x - min.x) / 4) * size.x);
    const height = (max.y - min.y) * size.y;
    const scale = Math.min(TALL / height, WIDE / out);
    stand.scale.setScalar(scale);
    this.#middle = this.#lying = stand.position.z = -middle * scale;
    const { breed } = this.#animal;
    if (breed.moves === "swims") stand.position.y = 0.72 - ((max.y + min.y) / 2) * size.y * scale;
    const look = LOOKS[breed.id];
    if (look?.model === "bird") {
      const top = 0.08 - min.y * size.y * scale;
      this.#perch = new Mesh(buildPerch(top, detail), materials.smooth);
      this.#perch.castShadow = this.#perch.receiveShadow = true;
      this.root.add(this.#perch);
      stand.position.y = top;
      // Its feet over the bar: a little behind the model's middle (see models/bird.ts).
      const feet = 0.15 * look.body.radius - 0.12 * look.body.length;
      this.#middle = this.#lying = stand.position.z = -feet * size.z * scale;
    }
    // Dogs and cats sleep with their legs out in front.
    if (breed.kind === "dog" || breed.kind === "cat") this.#lying -= 0.26 * height * scale;
  }

  /** Shows a look: colors at once, a new collar or bandana after a blink. */
  setLook(look: PetLook): void {
    this.#animal.look = look;
  }

  get pose(): PetPose {
    return this.#pose;
  }

  setPose(pose: PetPose): void {
    this.#pose = pose;
  }

  /** Spins the turntable. `dx` is the fraction of the screen height dragged (right is above 0). */
  turn(dx: number): void {
    this.#goalTurn += dx * Math.PI;
  }

  update(time: number, reduceMotion: boolean): void {
    const dt = Math.min(0.1, Math.max(0, time - (this.#lastTime ?? time)));
    this.#lastTime = time;
    const animal = this.#animal;
    animal.action = this.#pose;
    animal.speed = this.#pose === "move" ? animal.breed.speed.walk : 0;
    // Birds flutter up off the perch, and come down again.
    const up = this.#perch && this.#pose === "move" ? FLUTTER : 0;
    animal.placeAt(0, approach(animal.position.y, up, 6, dt), 0);
    this.#view.update(1, dt, time);
    const { position } = this.#stand;
    position.z = approach(position.z, this.#pose === "sleep" ? this.#lying : this.#middle, 3, dt);
    this.root.rotation.y = reduceMotion
      ? this.#goalTurn
      : approach(this.root.rotation.y, this.#goalTurn, 12, dt);
  }

  dispose(): void {
    this.#view.dispose();
    this.#stage.geometry.dispose();
    this.#perch?.geometry.dispose();
  }
}
