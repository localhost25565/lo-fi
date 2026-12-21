import { Group, Mesh, Vector3 } from "three";
import type { CharacterLook } from "../../sim/player.ts";
import { materials } from "../materials.ts";
import { buildCharacter, buildStage } from "../models/character.ts";
import type { QualitySettings } from "../quality.ts";
import type { SceneView } from "../scene.ts";
import type { Framing } from "./habitatView.ts";

/**
 * The player's character on a small round stage, for customization (and pose
 * mode later). Three draw calls: the stage, the body and the eyes. A new look
 * rebuilds only the character's two meshes; old geometry is released.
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
  #figure = new Group();
  #body: Mesh;
  #eyes: Mesh;
  #stage: Mesh;
  #detail: QualitySettings["detail"];
  #look = "";

  constructor(quality: QualitySettings) {
    this.#detail = quality.detail;
    this.#stage = new Mesh(buildStage(quality.detail), materials.smooth);
    this.#stage.receiveShadow = true;
    this.#body = new Mesh(undefined, materials.figure);
    this.#body.castShadow = true;
    this.#eyes = new Mesh(undefined, materials.figureGloss);
    this.#figure.add(this.#body, this.#eyes);
    this.root.add(this.#stage, this.#figure);
  }

  /** Shows a look (rebuilt only when it changed). */
  setLook(look: CharacterLook): void {
    const key = JSON.stringify(look);
    if (key === this.#look) return;
    this.#look = key;
    const model = buildCharacter(look, this.#detail);
    this.#body.geometry.dispose();
    this.#eyes.geometry.dispose();
    this.#body.geometry = model.body;
    this.#eyes.geometry = model.eyes;
  }

  /** A gentle idle: breathing and a slow sway (none with reduce motion). */
  update(time: number, reduceMotion: boolean): void {
    if (reduceMotion) {
      this.#figure.rotation.y = 0;
      this.#figure.scale.y = 1;
      return;
    }
    this.#figure.rotation.y = Math.sin(time * 0.5) * 0.12;
    this.#figure.scale.y = 1 + Math.sin(time * 2.1) * 0.006;
  }

  dispose(): void {
    this.#body.geometry.dispose();
    this.#eyes.geometry.dispose();
    this.#stage.geometry.dispose();
  }
}
