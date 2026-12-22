import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Quaternion,
  TorusGeometry,
  Vector3,
} from "three";
import type { Habitat } from "../../sim/habitats/habitat.ts";
import type { Random } from "../../sim/random.ts";
import { type Detail, paintSolid } from "../kit/paint.ts";
import { roundedBox } from "../kit/shapes.ts";
import { materials } from "../materials.ts";
import { palette, surfaceColors } from "../palette.ts";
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
      target: new Vector3(0, 3.4, 0.8),
      distance: 9.5,
      minDistance: 5,
      maxDistance: 22,
      shadowExtent: 7,
    };
  }

  get indoor(): boolean {
    return true;
  }

  protected buildScenery(detail: Detail, _random: Random): void {
    const { width, depth, height } = this.habitat.spec;
    this.addMerged(room(width * 2.6, depth * 2.6, height * 1.6, detail), materials.smooth, {
      cast: false,
      receive: true,
    });

    const hwTray = width / 2 + 0.0225;
    const hdTray = depth / 2 + 0.0225;
    const rimTop = new Color(palette.mint).lerp(new Color(palette.cream), 0.35).getHex();
    const parts: BufferGeometry[] = [
      // A deep, chunky base tray with a soft rim that comes up round the lining.
      roundedBox(width + 0.08, 0.13, depth + 0.08, 0.04, detail, {
        bottom: palette.mint,
        top: palette.mint,
      }).translate(0, -0.135, 0),
      ...[
        [width + 0.08, 0.04, 0.035, 0, -hdTray],
        [width + 0.08, 0.04, 0.035, 0, hdTray],
        [0.035, 0.04, depth + 0.08, -hwTray, 0],
        [0.035, 0.04, depth + 0.08, hwTray, 0],
      ].map(([w, h, d, x, z]) =>
        roundedBox(w as number, h as number, d as number, 0.016, detail, {
          bottom: palette.mint,
          top: rimTop,
        }).translate(x as number, 0, z as number),
      ),
      roundedBox(
        width,
        0.012,
        depth,
        0.004,
        detail,
        surfaceColors(this.habitat.surface("lining").colors),
      ).translate(0, -0.01, 0),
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
      [new Vector3(-hw, height * 0.5, -hd), new Vector3(-hw, height * 0.5, hd)],
      [new Vector3(hw, height * 0.5, -hd), new Vector3(hw, height * 0.5, hd)],
    ] as const) {
      parts.push(bar(a, b, 0.008, palette.cream));
    }
    // Chunky corner posts, and a round carry handle on top.
    for (const [x, z] of [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
    ] as const) {
      parts.push(bar(new Vector3(x, 0, z), new Vector3(x, height, z), 0.012, palette.cream));
    }
    const handle = new TorusGeometry(0.09, 0.01, 6 + detail * 2, 12 + detail * 6, Math.PI);
    handle.deleteAttribute("uv");
    handle.translate(0, height, 0);
    parts.push(paintSolid(handle, palette.cream));
    this.addMerged(parts, materials.smooth);
  }
}
