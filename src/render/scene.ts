import {
  type BufferGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  Scene,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Random } from "../sim/random.ts";
import { bush, pineTree, rock, roundedBox } from "./kit/shapes.ts";
import { paintGradient, varyFaces } from "./kit/paint.ts";
import { palette } from "./palette.ts";
import type { QualitySettings } from "./quality.ts";

/**
 * A small test scene in the game's soft-faceted low-poly style, built in code:
 * a meadow with faceted rocks, stacked pine trees and blob bushes, a rounded
 * toy-like pet bed, and a ball that bobs on the fixed-step clock.
 */
export class TestScene {
  readonly scene = new Scene();
  #ball: Mesh;
  #disposables: { dispose(): void }[] = [];

  constructor(quality: QualitySettings, random: Random) {
    const { detail } = quality;
    this.scene.background = new Color(palette.skyDay);
    this.scene.fog = new Fog(palette.skyDay, 22, 45);

    this.#addLights(quality);

    // Two shared matte materials: faceted for nature, smooth for items.
    const faceted = this.#own(
      new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
    );
    const smooth = this.#own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));

    // Ground: mostly flat color with a faint variation across its facets.
    const ground = new CircleGeometry(14, 10 + detail * 6, 0, Math.PI * 2).toNonIndexed();
    ground.rotateX(-Math.PI / 2);
    paintGradient(ground, { bottom: palette.grass, top: palette.grass });
    varyFaces(ground, 0.03, () => random.next());
    const groundMesh = new Mesh(this.#own(ground), faceted);
    groundMesh.receiveShadow = true;
    this.scene.add(groundMesh);

    // Nature: every static piece merged into one mesh, one draw call.
    const pieces: BufferGeometry[] = [];
    const place = (geometry: BufferGeometry, x: number, z: number) => {
      geometry.rotateY(random.range(0, Math.PI * 2));
      geometry.translate(x, 0, z);
      pieces.push(geometry.index ? geometry.toNonIndexed() : geometry);
    };
    place(pineTree(4.2, detail, random), -4.5, -3.5);
    place(pineTree(3.2, detail, random), -2.6, -5.2);
    place(pineTree(3.6, detail, random), 4.8, -4.4);
    place(bush(0.9, detail, random), -3.1, -1.6);
    place(bush(0.7, detail, random), 3.2, -2.4);
    place(bush(0.6, detail, random), 2.4, 3.6);
    place(rock(0.9, detail, random), 3.6, 0.8);
    place(rock(0.55, detail, random), 4.3, 1.9);
    place(rock(0.7, detail, random), -3.8, 2.6);
    // An outer ring, kept out of the arc in front of the starting camera.
    const cameraAngle = 0.97;
    for (let i = 0; i < 8; i++) {
      const angle = random.range(cameraAngle + 1.1, cameraAngle + Math.PI * 2 - 1.1);
      const distance = random.range(6, 10);
      place(
        random.chance(0.5)
          ? rock(random.range(0.3, 0.6), detail, random)
          : pineTree(random.range(2.6, 4.4), detail, random),
        Math.cos(angle) * distance,
        Math.sin(angle) * distance,
      );
    }
    const nature = mergeGeometries(pieces);
    if (!nature) throw new Error("TestScene: could not merge nature");
    for (const piece of pieces) piece.dispose();
    const natureMesh = new Mesh(this.#own(nature), faceted);
    natureMesh.castShadow = true;
    natureMesh.receiveShadow = true;
    this.scene.add(natureMesh);

    // A rounded, toy-like pet bed: a base with a soft cushion on top.
    const bed = mergeGeometries([
      roundedBox(2.4, 0.5, 1.8, 0.22, detail, { bottom: palette.coral, top: palette.peach }),
      roundedBox(1.9, 0.3, 1.35, 0.14, detail, {
        bottom: palette.cream,
        top: palette.cream,
      }).translate(0, 0.38, 0),
    ]);
    if (!bed) throw new Error("TestScene: could not merge bed");
    const bedMesh = new Mesh(this.#own(bed), smooth);
    bedMesh.position.set(-0.6, 0, 0.6);
    bedMesh.rotation.y = -0.35;
    bedMesh.castShadow = true;
    bedMesh.receiveShadow = true;
    this.scene.add(bedMesh);

    // A ball that bobs: proves the fixed-step loop with interpolation.
    const ball = paintGradient(new IcosahedronGeometry(0.45, 1 + detail), {
      bottom: palette.sky,
      top: palette.mint,
    });
    this.#ball = new Mesh(this.#own(ball), smooth);
    this.#ball.position.set(1.6, 0.45, 1.4);
    this.#ball.castShadow = true;
    this.scene.add(this.#ball);
  }

  /**
   * Updates what moves. `time` is game time in seconds, already interpolated
   * between the last two simulation steps. Returns true if a shadow caster moved.
   */
  update(time: number): boolean {
    const bounce = Math.abs(Math.sin(time * 2.2));
    this.#ball.position.y = 0.45 + bounce * 0.9;
    this.#ball.rotation.y = time * 0.8;
    // A little squash when it touches the ground.
    const squash = 1 - 0.12 * Math.max(0, 1 - bounce * 6);
    this.#ball.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    return true;
  }

  dispose(): void {
    for (const item of this.#disposables) item.dispose();
    this.#disposables.length = 0;
  }

  #addLights(quality: QualitySettings): void {
    // Soft light from above: sky and ground light, plus one soft main light.
    this.scene.add(new HemisphereLight(palette.skyDay, palette.groundBounce, 1.6));

    const sun = new DirectionalLight(palette.sunlight, 2.2);
    sun.position.set(6, 12, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sun.shadow.radius = quality.shadowRadius;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    const extent = 11;
    sun.shadow.camera.left = -extent;
    sun.shadow.camera.right = extent;
    sun.shadow.camera.top = extent;
    sun.shadow.camera.bottom = -extent;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 40;
    this.scene.add(sun);
  }

  #own<T extends { dispose(): void }>(item: T): T {
    this.#disposables.push(item);
    return item;
  }
}
