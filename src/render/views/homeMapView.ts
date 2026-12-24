import {
  type BufferGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Animal } from "../../sim/entities/animal.ts";
import { petInks } from "../../sim/entities/petLook.ts";
import type { Habitat, HabitatKind } from "../../sim/habitats/habitat.ts";
import { type Cell, cellCenter } from "../../sim/home/home.ts";
import { Random } from "../../sim/random.ts";
import { type Detail, paintGradient } from "../kit/paint.ts";
import { pineTree, roundedBox } from "../kit/shapes.ts";
import { materials } from "../materials.ts";
import { type PaletteColor, palette } from "../palette.ts";
import type { Framing } from "./habitatView.ts";

/** Display units across a cell, flat side to flat side. */
export const CELL_SIZE = 4;
/** Hex corner radius of a tile, a little smaller than the cell so tiles have gaps. */
const TILE_RADIUS = (CELL_SIZE / Math.sqrt(3)) * 0.92;

/** The colors of each habitat kind's tile, top and side. */
const TILE: Record<HabitatKind, { top: number; side: number }> = {
  yard: { top: palette.grass, side: palette.grassDeep },
  house: { top: palette.floorWood, side: palette.floorWoodDeep },
  cage: { top: palette.cream, side: palette.wallpaperDeep },
  tank: { top: palette.sand, side: palette.gravel },
};

/** Attention ring colors by level (the ring also gets thicker and pulses, so not color alone). */
const RING = [palette.white, 0xd4a017, 0xb4531f, 0xb3263c] as const;

export type MapTarget = { type: "habitat"; id: string } | { type: "add"; cell: Cell };

type CellView = { habitat: Habitat; group: Group; ring: Mesh; level: number; key: string };

function hexTile(radius: number, height: number, colors: { top: number; side: number }) {
  const tile = new CylinderGeometry(radius, radius, height, 6, 1).toNonIndexed();
  tile.translate(0, -height / 2, 0);
  return paintGradient(tile, { bottom: colors.side, top: colors.top });
}

/** A few chunky props that say what each habitat is, drawn simply. */
function props(kind: HabitatKind, detail: Detail, random: Random): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const solid = (color: number) => ({ bottom: color, top: color });
  switch (kind) {
    case "yard":
      parts.push(
        roundedBox(0.7, 0.5, 0.6, 0.06, detail, solid(palette.butter)).translate(-0.6, 0, -0.5),
      );
      parts.push(
        roundedBox(0.8, 0.08, 0.7, 0.03, detail, solid(palette.coral)).translate(-0.6, 0.5, -0.5),
      );
      parts.push(pineTree(1.2, detail, random).translate(0.8, 0, -0.6));
      break;
    case "house":
      parts.push(
        roundedBox(2.4, 1.1, 0.12, 0.04, detail, solid(palette.wallpaper)).translate(0, 0, -1.0),
      );
      parts.push(
        roundedBox(1.2, 0.05, 0.9, 0.04, detail, solid(palette.fabric)).translate(0.2, 0, 0.1),
      );
      parts.push(
        roundedBox(0.6, 0.18, 0.5, 0.08, detail, solid(palette.rose)).translate(-0.7, 0, -0.5),
      );
      break;
    case "cage": {
      parts.push(
        roundedBox(1.6, 0.12, 1.1, 0.04, detail, solid(palette.steel)).translate(0, 0, -0.2),
      );
      for (const x of [-0.75, 0.75]) {
        for (const z of [-0.7, 0.3]) {
          parts.push(
            roundedBox(0.06, 1.4, 0.06, 0.02, detail, solid(palette.steel)).translate(x, 0, z),
          );
        }
      }
      parts.push(
        roundedBox(1.6, 0.06, 1.1, 0.02, detail, solid(palette.steel)).translate(0, 1.4, -0.2),
      );
      parts.push(
        roundedBox(1.2, 0.05, 0.05, 0.02, detail, solid(palette.bark)).translate(0, 0.9, -0.2),
      );
      break;
    }
    case "tank": {
      parts.push(
        roundedBox(1.9, 0.9, 1.0, 0.05, detail, {
          bottom: palette.waterDeep,
          top: palette.water,
        }).translate(0, 0, -0.2),
      );
      parts.push(
        roundedBox(1.9, 0.12, 1.0, 0.03, detail, solid(palette.gravel)).translate(0, -0.02, -0.2),
      );
      break;
    }
  }
  return parts;
}

function coatColor(animal: Animal): PaletteColor {
  return (petInks(animal.breed.id, animal.look).back as PaletteColor | undefined) ?? "cream";
}

/** A little marker for each pet: a soft blob in its coat's color (small for babies). */
function petMarkers(habitat: Habitat, detail: Detail): BufferGeometry[] {
  const living = habitat.animals.filter((a) => a.alive);
  return living.slice(0, 8).map((animal, i) => {
    const color = palette[coatColor(animal)];
    const r = 0.22 * (0.6 + 0.4 * animal.size);
    const blob = new IcosahedronGeometry(r, detail > 0 ? 1 : 0);
    blob.deleteAttribute("uv");
    blob.scale(1, 0.85, 1);
    const angle = (i / Math.max(1, living.length)) * Math.PI * 2 + 0.4;
    const spread = living.length > 1 ? 0.9 : 0;
    blob.translate(
      Math.cos(angle) * spread,
      r * 0.85 + (habitat.kind === "tank" ? 0.4 : 0),
      0.55 + Math.sin(angle) * spread * 0.5,
    );
    return paintGradient(blob, { bottom: color, top: color });
  });
}

/**
 * The home map: a honeycomb of the player's habitats, each a hex tile drawn
 * simply (a few chunky props and a marker per pet), never in full detail. An
 * attention ring borders a cell whose pets need care: thicker and pulsing as it
 * gets more urgent. When a new habitat is ready, free cells next to the others
 * show as outlines to tap.
 */
export class HomeMapView {
  readonly root = new Group();
  readonly indoor = false;
  #detail: Detail;
  #cells = new Map<string, CellView>();
  #addCells: { cell: Cell; mesh: Mesh }[] = [];
  #addKey = "";
  #ringMaterials = RING.map(
    (color) => new MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }),
  );
  #addMaterial = new MeshBasicMaterial({ color: palette.white, transparent: true, opacity: 0.75 });
  /** Ring shapes by attention level: thicker as it gets more urgent. */
  #ringGeometries = [0.05, 0.06, 0.12, 0.2].map((tube) => {
    const ring = new TorusGeometry(TILE_RADIUS * 1.02, tube, 4, 6);
    ring.rotateX(Math.PI / 2);
    ring.rotateY(Math.PI / 2);
    return ring;
  });
  #addGeometry: BufferGeometry;

  constructor(detail: Detail) {
    this.#detail = detail;
    this.#addGeometry = new RingGeometry(TILE_RADIUS * 0.82, TILE_RADIUS * 0.92, 6, 1);
    this.#addGeometry.rotateX(-Math.PI / 2);
    this.#addGeometry.rotateY(Math.PI / 2);
    // A soft ground under everything.
    const ground = new CylinderGeometry(60, 60, 0.2, 24, 1).toNonIndexed();
    ground.translate(0, -0.45, 0);
    paintGradient(ground, { bottom: palette.mint, top: palette.mint });
    const groundMesh = new Mesh(ground, materials.smooth);
    groundMesh.receiveShadow = true;
    this.root.add(groundMesh);
  }

  /** Center of a cell on the map, in display units. */
  static center(cell: Cell): Vector3 {
    const { x, z } = cellCenter(cell, CELL_SIZE);
    return new Vector3(x, 0, z);
  }

  /** Keeps the map in step with the habitats and free cells. Rebuilds only what changed. */
  sync(habitats: readonly Habitat[], addCells: readonly Cell[]): void {
    for (const [id, view] of this.#cells) {
      if (!habitats.some((h) => h.id === id)) {
        this.#disposeGroup(view.group);
        this.#cells.delete(id);
      }
    }
    for (const habitat of habitats) {
      const key = `${habitat.cell.q},${habitat.cell.r}:${habitat.sizeTier.id}:${habitat.animals
        .map((a) => (a.alive ? `${coatColor(a)}${a.size.toFixed(1)}` : "x"))
        .join()}`;
      const existing = this.#cells.get(habitat.id);
      if (existing?.key === key) continue;
      if (existing) this.#disposeGroup(existing.group);
      this.#cells.set(habitat.id, this.#buildCell(habitat, key));
    }
    const addKey = addCells.map((c) => `${c.q},${c.r}`).join("|");
    if (addKey !== this.#addKey) {
      this.#addKey = addKey;
      for (const { mesh } of this.#addCells) mesh.removeFromParent();
      this.#addCells = addCells.map((cell) => {
        const mesh = new Mesh(this.#addGeometry, this.#addMaterial);
        mesh.position.copy(HomeMapView.center(cell)).setY(0.02);
        this.root.add(mesh);
        return { cell, mesh };
      });
    }
  }

  #buildCell(habitat: Habitat, key: string): CellView {
    const random = new Random(habitat.id.length * 131 + habitat.cell.q * 17 + habitat.cell.r * 7);
    const parts = [
      hexTile(TILE_RADIUS, 0.3, TILE[habitat.kind]),
      ...props(habitat.kind, this.#detail, random),
    ];
    parts.push(...petMarkers(habitat, this.#detail));
    const clean = parts.map((g) => {
      for (const name of Object.keys(g.attributes)) {
        if (name !== "position" && name !== "normal" && name !== "color") g.deleteAttribute(name);
      }
      return g.index ? g.toNonIndexed() : g;
    });
    const merged = mergeGeometries(clean);
    for (const g of [...parts, ...clean]) if (g !== merged) g.dispose();
    if (!merged) throw new Error("home map: could not merge a cell");
    const group = new Group();
    group.position.copy(HomeMapView.center(habitat.cell));
    group.userData.habitatId = habitat.id;
    const mesh = new Mesh(merged, materials.smooth);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const ring = new Mesh(this.#ringGeometries[0], this.#ringMaterials[0]);
    ring.position.y = 0.02;
    ring.visible = false;
    group.add(ring);
    this.root.add(group);
    return { habitat, group, ring, level: -1, key };
  }

  #disposeGroup(group: Group): void {
    for (const child of group.children) {
      if (child instanceof Mesh && !this.#ringGeometries.includes(child.geometry))
        child.geometry.dispose();
    }
    group.removeFromParent();
  }

  /** Where the camera looks from on the map, fitting every cell. */
  get framing(): Framing {
    let minX = 0;
    let maxX = 0;
    let minZ = 0;
    let maxZ = 0;
    const all = [
      ...[...this.#cells.values()].map((c) => c.group.position),
      ...this.#addCells.map((c) => c.mesh.position),
    ];
    for (const p of all) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    const span = Math.max(maxX - minX, maxZ - minZ) + CELL_SIZE * 1.4;
    return {
      target: new Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2 + 0.6),
      distance: Math.max(10, span * 1.25),
      minDistance: 6,
      maxDistance: Math.max(24, span * 2.2),
      shadowExtent: span,
    };
  }

  /** The width the map needs on screen (portrait phones step back to fit it). */
  get displayWidth(): number {
    let minX = 0;
    let maxX = 0;
    for (const view of this.#cells.values()) {
      minX = Math.min(minX, view.group.position.x);
      maxX = Math.max(maxX, view.group.position.x);
    }
    for (const { mesh } of this.#addCells) {
      minX = Math.min(minX, mesh.position.x);
      maxX = Math.max(maxX, mesh.position.x);
    }
    // The whole map fits across, even on portrait phones (which crop habitats a little).
    return maxX - minX + CELL_SIZE * 1.3;
  }

  /** What a tap at a ray hits: a habitat's cell, a free cell to add one, or nothing. */
  pick(origin: Vector3, direction: Vector3): MapTarget | null {
    // Free cells and habitats both count as their whole hex on the ground.
    const t = -origin.y / direction.y;
    if (!(t > 0)) return null;
    const point = origin.clone().addScaledVector(direction, t);
    let best: MapTarget | null = null;
    let bestDistance = TILE_RADIUS;
    for (const view of this.#cells.values()) {
      const d = Math.hypot(point.x - view.group.position.x, point.z - view.group.position.z);
      if (d < bestDistance) {
        bestDistance = d;
        best = { type: "habitat", id: view.habitat.id };
      }
    }
    for (const { cell, mesh } of this.#addCells) {
      const d = Math.hypot(point.x - mesh.position.x, point.z - mesh.position.z);
      if (d < bestDistance) {
        bestDistance = d;
        best = { type: "add", cell };
      }
    }
    return best;
  }

  /** Where a cell's label goes (above its tile), in display units. */
  labelPoint(habitatId: string, out: Vector3): Vector3 | null {
    const view = this.#cells.get(habitatId);
    if (!view) return null;
    return out.copy(view.group.position).setY(1.9);
  }

  get addCells(): readonly { cell: Cell; mesh: Mesh }[] {
    return this.#addCells;
  }

  /** Attention rings: none, then a thin calm ring, thicker, then thick and pulsing. */
  update(time: number, reduceMotion: boolean): void {
    for (const view of this.#cells.values()) {
      const level = Math.min(3, view.habitat.attention);
      if (level !== view.level) {
        view.level = level;
        view.ring.visible = level > 0;
        view.ring.material = this.#ringMaterials[level] ?? this.#ringMaterials[0];
        view.ring.geometry = this.#ringGeometries[level] ?? view.ring.geometry;
        view.ring.scale.setScalar(1);
      }
      if (level >= 3 && !reduceMotion) {
        const pulse = 1 + 0.04 * Math.sin(time * 4.5);
        view.ring.scale.x = pulse;
        view.ring.scale.z = pulse;
      }
    }
    const breathe = reduceMotion ? 0.75 : 0.55 + 0.3 * (0.5 + 0.5 * Math.sin(time * 2.4));
    this.#addMaterial.opacity = breathe;
  }

  dispose(): void {
    for (const view of this.#cells.values()) this.#disposeGroup(view.group);
    this.#cells.clear();
    for (const { mesh } of this.#addCells) mesh.removeFromParent();
    for (const ring of this.#ringGeometries) ring.dispose();
    this.#addGeometry.dispose();
    for (const material of this.#ringMaterials) material.dispose();
    this.#addMaterial.dispose();
    this.root.removeFromParent();
  }
}
