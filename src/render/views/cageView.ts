import { type BufferGeometry, CylinderGeometry, Quaternion, Vector3 } from "three";
import type { Habitat } from "../../sim/habitats/habitat.ts";
import type { Random } from "../../sim/random.ts";
import { type Detail, paintSolid } from "../kit/paint.ts";
import { roundedBox } from "../kit/shapes.ts";
import { materials } from "../materials.ts";
import { palette } from "../palette.ts";
import type { QualitySettings } from "../quality.ts";
import { type Framing, HabitatView } from "./habitatView.ts";
import { room } from "./houseView.ts";

const UP = new Vector3(0, 1, 0);

function bar(from: Vector3, to: Vector3, radius: number, color: number): BufferGeometry {
  const length = from.distanceTo(to);
  const geometry = new CylinderGeometry(radius, radius, length, 5, 1);
  geometry.translate(0, length / 2, 0);
  // The cylinder runs along +y: turn it to point from `from` to `to`.
  geometry.applyQuaternion(
    new Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()),
  );
  geometry.translate(from.x, from.y, from.z);
  return paintSolid(geometry, color);
}

/** An aviary: a tray, wire bars on three sides (open at the front), perches, in a room. */
export class CageView extends HabitatView {
  constructor(habitat: Habitat, quality: QualitySettings) {
    super(habitat, quality, 7.5);
  }

  get framing(): Framing {
    return {
      target: new Vector3(0, 4, 0.8),
      distance: 13,
      minDistance: 5,
      maxDistance: 22,
      shadowExtent: 7,
    };
  }

  get indoor(): boolean {
    return true;
  }

  protected buildScenery(detail: Detail, random: Random): void {
    const { width, depth, height, perches = [] } = this.habitat.spec;
    this.addMerged(room(width * 2.6, depth * 2.6, height * 1.6, detail), materials.smooth, {
      cast: false,
      receive: true,
    });

    const parts: BufferGeometry[] = [
      roundedBox(width + 0.06, 0.1, depth + 0.06, 0.03, detail, {
        bottom: palette.mint,
        top: palette.mint,
      }).translate(0, -0.1, 0),
      roundedBox(width, 0.012, depth, 0.004, detail, {
        bottom: palette.sand,
        top: palette.sand,
      }).translate(0, -0.01, 0),
    ];
    // Wire bars: back and sides, plus a frame around the top. The front is open.
    const spacing = 0.07;
    const hw = width / 2;
    const hd = depth / 2;
    const wire = palette.steel;
    for (let x = -hw; x <= hw + 1e-6; x += spacing)
      parts.push(bar(new Vector3(x, 0, -hd), new Vector3(x, height, -hd), 0.004, wire));
    for (let z = -hd + spacing; z <= hd + 1e-6; z += spacing) {
      parts.push(bar(new Vector3(-hw, 0, z), new Vector3(-hw, height, z), 0.004, wire));
      parts.push(bar(new Vector3(hw, 0, z), new Vector3(hw, height, z), 0.004, wire));
    }
    for (let x = -hw; x <= hw + 1e-6; x += spacing * 2)
      parts.push(bar(new Vector3(x, height, -hd), new Vector3(x, height, hd), 0.004, wire));
    for (const [a, b] of [
      [new Vector3(-hw, height, -hd), new Vector3(hw, height, -hd)],
      [new Vector3(-hw, height, hd), new Vector3(hw, height, hd)],
      [new Vector3(-hw, height, -hd), new Vector3(-hw, height, hd)],
      [new Vector3(hw, height, -hd), new Vector3(hw, height, hd)],
      [new Vector3(-hw, height * 0.5, -hd), new Vector3(hw, height * 0.5, -hd)],
    ] as const) {
      parts.push(bar(a, b, 0.008, palette.cream));
    }
    for (const perch of perches) {
      parts.push(
        bar(
          new Vector3(perch.x - perch.length / 2, perch.y - 0.012, perch.z),
          new Vector3(perch.x + perch.length / 2, perch.y - 0.012, perch.z),
          0.012,
          palette.bark,
        ),
      );
    }
    this.addMerged(parts, materials.smooth);
    this.addDecor({ detail, random, water: false });
  }
}
