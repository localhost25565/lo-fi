import { type BufferGeometry, Color, Vector3 } from "three";
import type { Habitat } from "../../sim/habitats/habitat.ts";
import type { Random } from "../../sim/random.ts";
import { type Detail, paintVertices } from "../kit/paint.ts";
import { roundedBox } from "../kit/shapes.ts";
import { materials } from "../materials.ts";
import { palette, surfaceColors } from "../palette.ts";
import type { QualitySettings } from "../quality.ts";
import { type Framing, HabitatView } from "./habitatView.ts";

/** A room's colors: its wallpaper and floor. */
export type RoomSurfaces = {
  wall: { bottom: number; top: number };
  floor: { bottom: number; top: number };
  tiles?: boolean;
};

const DEFAULT_ROOM: RoomSurfaces = {
  wall: { bottom: palette.wallpaperDeep, top: palette.wallpaper },
  floor: { bottom: palette.floorWoodDeep, top: palette.floorWood },
};

/** Builds a cut-away room: a plank floor and two walls, open at the front like a dollhouse. */
export function room(
  width: number,
  depth: number,
  height: number,
  detail: Detail,
  surfaces: RoomSurfaces = DEFAULT_ROOM,
): BufferGeometry[] {
  const boards = surfaces.floor;
  const floor = roundedBox(width, 0.1, depth, 0.03, detail, boards);
  floor.translate(0, -0.1, 0);
  // Planks (or tiles, in squares) in two tones.
  const plank = 0.3;
  const tiles = surfaces.tiles === true;
  const light = new Color(boards.top);
  paintVertices(floor, (p, out) => {
    const a = Math.floor((p.x + width) / plank);
    const b = tiles ? Math.floor((p.z + depth) / plank) : 0;
    out.setHex((a + b) % 2 === 0 ? boards.top : boards.bottom);
    out.lerp(light, 0.6);
  });
  const wall = surfaces.wall;
  const back = roundedBox(width + 0.12, height, 0.12, 0.03, detail, wall).translate(
    0,
    -0.05,
    -depth / 2 - 0.06,
  );
  const left = roundedBox(0.12, height, depth, 0.03, detail, wall).translate(
    -width / 2 - 0.06,
    -0.05,
    0,
  );
  const trim = { bottom: palette.cream, top: palette.cream };
  const baseBack = roundedBox(width, 0.12, 0.04, 0.01, detail, trim).translate(
    0,
    0,
    -depth / 2 + 0.01,
  );
  const baseLeft = roundedBox(0.04, 0.12, depth, 0.01, detail, trim).translate(
    -width / 2 + 0.01,
    0,
    0,
  );
  return [floor, back, left, baseBack, baseLeft];
}

/** A room in the house for cats. */
export class HouseView extends HabitatView {
  constructor(habitat: Habitat, quality: QualitySettings) {
    super(habitat, quality, 8.5);
  }

  get framing(): Framing {
    return {
      target: new Vector3(0, 1.1, 0.6),
      distance: 11.5,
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
    const floor = this.habitat.surface("floor");
    const surfaces = {
      wall: surfaceColors(this.habitat.surface("wall").colors),
      floor: surfaceColors(floor.colors),
      tiles: floor.id === "tileFloor",
    };
    this.addMerged(room(width, depth, height, detail, surfaces), materials.smooth, {
      cast: false,
      receive: true,
    });
  }
}
