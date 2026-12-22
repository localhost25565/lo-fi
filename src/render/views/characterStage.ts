import { Group, Mesh, type SkinnedMesh, Vector3 } from "three";
import type { CharacterLook } from "../../sim/player.ts";
import { approach } from "../animation/animator.ts";
import { CharacterAnimator, type CharacterPose } from "../animation/characterAnimator.ts";
import { instantiate } from "../kit/rig.ts";
import { depthMaterials, materials } from "../materials.ts";
import { buildCharacter, buildStage } from "../models/character.ts";
import type { QualitySettings } from "../quality.ts";
import type { SceneView } from "../scene.ts";
import type { Framing } from "./habitatView.ts";

/** Seconds the character waves hello when it first appears. */
const HELLO = 2.6;

/**
 * The player's character on a small round stage, for customization (and pose
 * mode later). The stage is a turntable: dragging spins it, and the camera
 * stays still. Three draw calls: the stage, the body and the eyes. A new look
 * rebuilds only the character; its old geometry is released.
 */
export class CharacterStage implements SceneView {
  readonly root = new Group();
  readonly indoor = false;
  readonly framing: Framing = {
    target: new Vector3(0, 0.82, 0),
    distance: 3.1,
    minDistance: 1.6,
    maxDistance: 4.5,
    shadowExtent: 1.2,
  };
  #figure: SkinnedMesh | null = null;
  #stage: Mesh;
  #detail: QualitySettings["detail"];
  #look = "";
  #animator = new CharacterAnimator();
  #pose: CharacterPose = "relaxed";
  #hello = HELLO;
  #lastTime: number | null = null;
  #goalTurn = 0;

  constructor(quality: QualitySettings) {
    this.#detail = quality.detail;
    this.#stage = new Mesh(buildStage(quality.detail), materials.smooth);
    this.#stage.receiveShadow = true;
    this.root.add(this.#stage);
  }

  /** Shows a look (rebuilt only when it changed). */
  setLook(look: CharacterLook): void {
    const key = JSON.stringify(look);
    if (key === this.#look) return;
    this.#look = key;
    this.#release();
    const { mesh, bones } = instantiate(buildCharacter(look, this.#detail), [
      materials.animal,
      materials.gloss,
    ]);
    mesh.castShadow = true;
    mesh.customDepthMaterial = depthMaterials.skinned;
    this.#figure = mesh;
    this.root.add(mesh);
    this.#animator.attach(bones);
  }

  get pose(): CharacterPose {
    return this.#pose;
  }

  setPose(pose: CharacterPose): void {
    this.#pose = pose;
    this.#hello = 0;
  }

  /** Spins the turntable. `dx` is the fraction of the screen height dragged (right is above 0). */
  turn(dx: number): void {
    this.#goalTurn += dx * Math.PI;
  }

  update(time: number, reduceMotion: boolean): void {
    const dt = Math.min(0.1, Math.max(0, time - (this.#lastTime ?? time)));
    this.#lastTime = time;
    this.#hello = reduceMotion ? 0 : Math.max(0, this.#hello - dt);
    this.#animator.pose = this.#hello > 0 ? "wave" : this.#pose;
    this.#animator.update(time, dt, reduceMotion);
    this.root.rotation.y = reduceMotion
      ? this.#goalTurn
      : approach(this.root.rotation.y, this.#goalTurn, 12, dt);
  }

  #release(): void {
    this.#figure?.removeFromParent();
    this.#figure?.skeleton.dispose();
    this.#figure?.geometry.dispose();
    this.#figure = null;
  }

  dispose(): void {
    this.#release();
    this.#stage.geometry.dispose();
  }
}
