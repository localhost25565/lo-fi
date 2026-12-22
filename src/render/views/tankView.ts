import {
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import type { Habitat } from "../../sim/habitats/habitat.ts";
import type { Tank } from "../../sim/habitats/tank.ts";
import type { Random } from "../../sim/random.ts";
import { type Detail, paintGradient, varyFaces } from "../kit/paint.ts";
import { roundedBox } from "../kit/shapes.ts";
import { materials } from "../materials.ts";
import { palette, surfaceColors } from "../palette.ts";
import type { QualitySettings } from "../quality.ts";
import { type Framing, HabitatView } from "./habitatView.ts";
import { room } from "./houseView.ts";

const clear = new Color(palette.water);
const foul = new Color(palette.waterFoul);

/**
 * A glass tank or round bowl on a stand in a room: gravel, plants, gear, and
 * water that turns cloudy and green as it gets dirty.
 */
export class TankView extends HabitatView {
  #water: MeshStandardMaterial;

  constructor(habitat: Habitat, quality: QualitySettings) {
    super(habitat, quality, (habitat as Tank).tankSize.shape === "bowl" ? 7 : 9.5);
    this.#water = this.own(
      new MeshStandardMaterial({
        color: palette.water,
        roughness: 0.1,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: DoubleSide,
        // One pass: three.js otherwise draws double-sided see-through things twice,
        // switching the material (and its shader choice) back and forth every frame.
        forceSinglePass: true,
      }),
    );
  }

  get tank(): Tank {
    return this.habitat as Tank;
  }

  get framing(): Framing {
    const height = this.habitat.spec.height * this.scale;
    return {
      target: new Vector3(0, height * 0.5, 0),
      distance: height * 1.9 + 1.6,
      minDistance: 3,
      maxDistance: 22,
      shadowExtent: 7,
    };
  }

  get indoor(): boolean {
    return true;
  }

  protected override get underwater(): boolean {
    return true;
  }

  protected override get messColor(): number {
    return palette.moss;
  }

  protected override get dropHeight(): number {
    return this.tank.waterTop;
  }

  protected buildScenery(detail: Detail, random: Random): void {
    const { width, depth, height } = this.habitat.spec;
    const bowl = this.tank.tankSize.shape === "bowl";
    const floorY = this.tank.floorY;
    const waterTop = this.tank.waterTop;

    // A stand under it, in a room.
    const stand = roundedBox(width * 1.25, 0.6 * height, depth * 1.35, 0.03 * height, detail, {
      bottom: palette.floorWoodDeep,
      top: palette.floorWood,
    }).translate(0, -0.6 * height, 0);
    this.addMerged(
      [
        ...room(width * 3.2, depth * 4.2, height * 4, detail).map((g) =>
          g.translate(0, -0.6 * height, 0),
        ),
        stand,
      ],
      materials.smooth,
      { cast: false, receive: true },
    );

    // Gravel, faceted, filling the bottom.
    const sides = 10 + detail * 4;
    const gravel = (
      bowl
        ? new CylinderGeometry(width * 0.33, width * 0.2, floorY, sides, 1)
        : new BoxGeometry(width * 0.98, floorY, depth * 0.96, 8, 1, 3)
    ).toNonIndexed();
    gravel.translate(0, floorY / 2, 0);
    paintGradient(gravel, surfaceColors(this.habitat.surface("substrate").colors));
    // Pebbles scattered over the top, in the gravel's colors with a few brighter ones.
    const substrate = surfaceColors(this.habitat.surface("substrate").colors);
    const stones: BufferGeometry[] = [varyFaces(gravel, 0.08, () => random.next())];
    const pebble = new Color();
    const count = (bowl ? 20 : 45) * (1 + detail);
    const size = Math.min(width, depth) * (bowl ? 0.035 : 0.03);
    for (let i = 0; i < count; i++) {
      let x: number;
      let z: number;
      if (bowl) {
        const angle = random.range(0, Math.PI * 2);
        const reach = Math.sqrt(random.next()) * width * 0.3;
        x = Math.cos(angle) * reach;
        z = Math.sin(angle) * reach;
      } else {
        x = random.range(-0.47, 0.47) * width;
        z = random.range(-0.45, 0.45) * depth;
      }
      const r = size * random.range(0.6, 1.3);
      const stone = new IcosahedronGeometry(r, 0);
      stone.scale(1, random.range(0.45, 0.7), random.range(0.8, 1.2));
      stone.rotateY(random.range(0, Math.PI));
      stone.translate(x, floorY - r * 0.15, z);
      pebble.setHex(random.next() < 0.5 ? substrate.top : substrate.bottom);
      if (random.next() < 0.15) pebble.lerp(new Color(palette.cream), 0.5);
      stones.push(paintGradient(stone, { bottom: pebble.getHex(), top: pebble.getHex() }));
    }
    this.addMerged(stones, materials.faceted, {
      cast: false,
      receive: true,
    });

    // A background on the back glass, if one was chosen.
    const background = this.habitat.surface("background");
    if (!bowl && background.price > 0) {
      const back = new BoxGeometry(width * 0.98, height - floorY, 0.004).toNonIndexed();
      back.translate(0, floorY + (height - floorY) / 2, -depth / 2 + 0.004);
      paintGradient(back, surfaceColors(background.colors));
      this.addMerged([varyFaces(back, 0.1, () => random.next())], materials.faceted, {
        cast: false,
        receive: true,
      });
    }

    // Water, then glass, drawn after everything inside them.
    const water = bowl
      ? this.#bowlPart(
          width / 2,
          height,
          Math.acos(Math.min(1, (waterTop - height * 0.55) / (width / 2))),
          detail,
        )
      : new BoxGeometry(width * 0.98, waterTop - 0.002, depth * 0.96).translate(0, waterTop / 2, 0);
    const waterMesh = new Mesh(water, this.#water);
    waterMesh.renderOrder = 1;
    this.scenery.add(waterMesh);
    if (bowl) {
      const surface = new CircleGeometry(
        Math.sqrt(Math.max(0, (width / 2) ** 2 - (waterTop - height * 0.55) ** 2)),
        sides,
      );
      surface.rotateX(-Math.PI / 2);
      surface.translate(0, waterTop, 0);
      const surfaceMesh = new Mesh(surface, this.#water);
      surfaceMesh.renderOrder = 1;
      this.scenery.add(surfaceMesh);
    }

    const glass: BufferGeometry = bowl
      ? this.#bowlPart(
          width / 2,
          height,
          Math.acos(Math.min(1, (height - height * 0.55) / (width / 2))),
          detail,
        )
      : this.#glassBox(width, depth, height);
    const glassMesh = new Mesh(glass, materials.glass);
    glassMesh.renderOrder = 2;
    this.scenery.add(glassMesh);

    // A rim around the top of the glass box.
    if (!bowl) {
      const rim = { bottom: palette.ink, top: palette.ink };
      this.addMerged(
        [
          roundedBox(width + 0.02, 0.02, 0.02, 0.006, detail, rim).translate(
            0,
            height - 0.02,
            depth / 2,
          ),
          roundedBox(width + 0.02, 0.02, 0.02, 0.006, detail, rim).translate(
            0,
            height - 0.02,
            -depth / 2,
          ),
          roundedBox(width + 0.02, 0.02, 0.02, 0.006, detail, rim).translate(0, 0, depth / 2),
          roundedBox(width + 0.02, 0.02, 0.02, 0.006, detail, rim).translate(0, 0, -depth / 2),
        ],
        materials.smooth,
      );
    }
  }

  /** Part of a sphere from `thetaStart` (measured from the top) down to the flat bottom. */
  #bowlPart(radius: number, height: number, thetaStart: number, detail: Detail): BufferGeometry {
    const centerY = height * 0.55;
    const bottom = Math.acos(Math.max(-1, -centerY / radius));
    const sphere = new SphereGeometry(
      radius,
      16 + detail * 8,
      10 + detail * 4,
      0,
      Math.PI * 2,
      thetaStart,
      bottom - thetaStart,
    );
    sphere.translate(0, centerY, 0);
    return sphere;
  }

  #glassBox(width: number, depth: number, height: number): BufferGeometry {
    const box = new BoxGeometry(width, height, depth);
    box.translate(0, height / 2, 0);
    // Open at the top: drop the top face's two triangles (group 2 of a box).
    const index = box.getIndex();
    if (index) {
      const group = box.groups[2];
      if (group) {
        const kept: number[] = [];
        for (let i = 0; i < index.count; i++)
          if (i < group.start || i >= group.start + group.count) kept.push(index.getX(i));
        box.setIndex(kept);
        box.clearGroups();
      }
    }
    return box;
  }

  protected override dirtChanged(dirt: number): void {
    this.#water.color.lerpColors(clear, foul, Math.min(1, dirt * 1.3));
    this.#water.opacity = 0.25 + 0.4 * dirt;
  }
}
