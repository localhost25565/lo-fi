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
  const tiles = surfaces.tiles === true;
  const light = new Color(boards.top);
  const floor: BufferGeometry[] = [];
  if (tiles) {
    // Tiles: one slab, painted in squares of two tones.
    const plank = 0.3;
    const slab = roundedBox(width, 0.1, depth, 0.03, detail, boards);
    slab.translate(0, -0.1, 0);
    paintVertices(slab, (p, out) => {
      const a = Math.floor((p.x + width) / plank);
      const b = Math.floor((p.z + depth) / plank);
      out.setHex((a + b) % 2 === 0 ? boards.top : boards.bottom);
      out.lerp(light, 0.6);
    });
    floor.push(slab);
  } else {
    // Planks: separate soft-edged boards, so the grooves between them show,
    // each in two lengths with the joins staggered from board to board.
    const count = Math.max(1, Math.round(width / 0.32));
    const plank = width / count;
    const deep = new Color(boards.bottom).lerp(light, 0.45);
    const shallow = new Color(boards.top);
    for (let i = 0; i < count; i++) {
      const join = depth * (0.3 + 0.4 * ((i * 0.618) % 1));
      for (const [from, to] of [
        [0, join],
        [join, depth],
      ] as const) {
        const length = to - from;
        const tone = (i + (from > 0 ? 1 : 0)) % 2 === 0 ? shallow : deep;
        const board = roundedBox(plank - 0.012, 0.1, length - 0.012, 0.014, 0, {
          bottom: tone.getHex(),
          top: tone.getHex(),
        });
        board.translate(-width / 2 + plank * (i + 0.5), -0.1, -depth / 2 + from + length / 2);
        floor.push(board);
      }
    }
  }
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
  const baseBack = roundedBox(width, 0.12, 0.07, 0.02, detail, trim).translate(
    0,
    0,
    -depth / 2 + 0.01,
  );
  const baseLeft = roundedBox(0.07, 0.12, depth, 0.02, detail, trim).translate(
    -width / 2 + 0.01,
    0,
    0,
  );
  // Wainscoting: a deeper lower panel on each wall, topped with a soft cream rail.
  const panelHeight = Math.min(0.9, height * 0.35);
  const panelTone = new Color(wall.bottom).multiplyScalar(0.92).getHex();
  const panel = { bottom: panelTone, top: panelTone };
  const panelBack = roundedBox(width, panelHeight, 0.04, 0.015, detail, panel).translate(
    0,
    0,
    -depth / 2 + 0.01,
  );
  const panelLeft = roundedBox(0.04, panelHeight, depth, 0.015, detail, panel).translate(
    -width / 2 + 0.01,
    0,
    0,
  );
  const railBack = roundedBox(width, 0.06, 0.07, 0.025, detail, trim).translate(
    0,
    panelHeight - 0.02,
    -depth / 2 + 0.025,
  );
  const railLeft = roundedBox(0.07, 0.06, depth, 0.025, detail, trim).translate(
    -width / 2 + 0.025,
    panelHeight - 0.02,
    0,
  );
  return [...floor, back, left, panelBack, panelLeft, railBack, railLeft, baseBack, baseLeft];
}

/** A room in the house for cats. */
export class HouseView extends HabitatView {
  constructor(habitat: Habitat, quality: QualitySettings) {
    super(habitat, quality, 8.5);
  }

  get framing(): Framing {
    return {
      target: new Vector3(0, 1.1, 0.6),
      distance: 6.8,
      minDistance: 4,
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
