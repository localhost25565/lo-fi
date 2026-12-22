import {
  Box3,
  type BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Plane,
  Quaternion,
  Ray,
  RingGeometry,
  Sphere,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Item } from "../../sim/build/item.ts";
import { SURFACE_SLOTS } from "../../sim/build/surface.ts";
import { type Animal, PORTION } from "../../sim/entities/animal.ts";
import type { Habitat } from "../../sim/habitats/habitat.ts";
import { Random } from "../../sim/random.ts";
import { type Detail, paintGradient } from "../kit/paint.ts";
import { depthMaterials, materials } from "../materials.ts";
import { palette } from "../palette.ts";
import type { QualitySettings } from "../quality.ts";
import { AnimalView } from "./animalView.ts";
import { type DecorParts, buildItem } from "./decor.ts";

/** Where the camera looks and how far it may zoom, in display units. */
export type Framing = {
  target: Vector3;
  distance: number;
  minDistance: number;
  maxDistance: number;
  /** Half-size of the area the shadow covers. */
  shadowExtent: number;
};

/** Most mess spots shown at once (the habitat's dirt picks how many). */
const MAX_MESS = 10;

const matrix = new Matrix4();
const position = new Vector3();
const scale = new Vector3();
const turn = new Quaternion();
const hidden = new Matrix4().makeScale(0, 0, 0);
const plane = new Plane();
const local = new Vector3();
const UP = new Vector3(0, 1, 0);
const spin = new Quaternion();
const axis = new Vector3();
const box = new Box3();
const sphere = new Sphere();
const hit = new Vector3();

/** A placed item drawn on its own because it moves: a ball rolls, a swing swings. */
type MovingItem = { item: Item; group: Group; shown: Vector3 };

/** A stable number from an item's id, so its look doesn't change when the layout is rebuilt. */
function seedOf(id: string): number {
  let hash = 17;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash;
}

/**
 * Draws one habitat in full detail: its scenery (merged into a few meshes),
 * its pets, the food on its floor (instanced) and its mess. The habitat's own
 * meters are scaled up into display units so every habitat fills the view,
 * from a 90 m² yard to a 5 gallon bowl. Reads the simulation, never changes it.
 */
export abstract class HabitatView {
  readonly habitat: Habitat;
  /** In display units: add this to the scene. */
  readonly root = new Group();
  /** In the habitat's meters, scaled into display units. */
  readonly content = new Group();
  readonly animals: AnimalView[] = [];
  readonly scale: number;
  #food: InstancedMesh;
  #mess: InstancedMesh;
  #messSpots: Vector3[] = [];
  #shownMess = -1;
  #disposables: { dispose(): void }[] = [];
  #detail: Detail;
  /** Pets whose views are being made (a pet bought or born while the habitat is open). */
  #loading = new Set<string>();
  #disposed = false;
  /** Room, walls and ground: rebuilt when the surfaces change. */
  readonly #scenery = new Group();
  /** Placed items: rebuilt when the layout changes. */
  readonly #decor = new Group();
  #moving: MovingItem[] = [];
  #target: Group;
  #layoutVersion = -1;
  #marker: Mesh | null = null;
  #surfaceKey = "";

  protected constructor(habitat: Habitat, quality: QualitySettings, displaySize: number) {
    this.habitat = habitat;
    this.#detail = quality.detail;
    const { width, depth } = habitat.spec;
    this.scale = displaySize / Math.max(width, depth);
    this.content.scale.setScalar(this.scale);
    this.root.add(this.content);
    this.content.add(this.#scenery, this.#decor);
    this.#target = this.#scenery;

    // Food: one instanced mesh for every portion on the floor.
    const size = this.#residentLength() * 0.09;
    const pile = this.own(this.#pileGeometry(size));
    this.#food = new InstancedMesh(pile, materials.smoothInstanced, habitat.food.length);
    this.#food.castShadow = true;
    this.#food.customDepthMaterial = depthMaterials.instanced;
    this.#food.frustumCulled = false;
    this.content.add(this.#food);

    // Mess: a few soft blobs where pets have been (in tanks, specks on the gravel).
    const random = new Random(habitat.id.length * 7919 + 17);
    const blob = new IcosahedronGeometry(this.#residentLength() * 0.08, 0);
    blob.scale(1, 0.35, 1);
    paintGradient(blob, { bottom: this.messColor, top: this.messColor });
    blob.deleteAttribute("uv");
    this.#mess = new InstancedMesh(this.own(blob), materials.smoothInstanced, MAX_MESS);
    this.#mess.frustumCulled = false;
    this.#mess.count = 0;
    const { width: w, depth: d } = habitat.spec;
    for (let i = 0; i < MAX_MESS; i++) {
      this.#messSpots.push(
        new Vector3(random.range(-0.42, 0.42) * w, habitat.floorY, random.range(-0.42, 0.42) * d),
      );
    }
    this.content.add(this.#mess);
  }

  /** Camera framing for this habitat, in display units. */
  abstract get framing(): Framing;

  /** True for habitats inside the house (lamps on at night). */
  abstract get indoor(): boolean;

  /** True for a cage or tank: no room around it, so the camera shows all of it, from the front. */
  get floating(): boolean {
    return false;
  }

  /** Builds the scenery (room, walls, ground) with the habitat's surfaces. Called again when they change. */
  protected abstract buildScenery(detail: Detail, random: Random): void;

  /** Where scenery that isn't merged goes (a tank's water and glass). */
  protected get scenery(): Group {
    return this.#scenery;
  }

  /** True under water (plants sway like water plants). */
  protected get underwater(): boolean {
    return false;
  }

  protected get messColor(): number {
    return palette.mess;
  }

  /** Builds the scenery and loads the pets' models (each kind's code on first use). */
  async init(): Promise<this> {
    this.#syncLayout();
    const views = await Promise.all(
      this.habitat.animals.map((animal) => AnimalView.create(animal, this.#detail)),
    );
    for (const view of views) {
      this.animals.push(view);
      this.content.add(view.mesh);
    }
    return this;
  }

  /** Rebuilds what the layout changed: the scenery if surfaces changed, the placed items always. */
  #syncLayout(): void {
    const layout = this.habitat.layout;
    if (layout.version === this.#layoutVersion) return;
    this.#layoutVersion = layout.version;
    let key = "";
    for (const slot of SURFACE_SLOTS[this.habitat.kind]) key += `${this.habitat.surface(slot).id},`;
    if (key !== this.#surfaceKey) {
      this.#surfaceKey = key;
      this.#clear(this.#scenery);
      this.#target = this.#scenery;
      this.buildScenery(this.#detail, new Random(this.habitat.id.length * 104729 + 3));
    }
    this.#clear(this.#decor);
    this.#moving.length = 0;
    this.#target = this.#decor;
    this.#buildDecor();
    this.#target = this.#scenery;
  }

  /** Builds every placed item: still ones merged by material, moving ones each on their own. */
  #buildDecor(): void {
    const habitat = this.habitat;
    const smooth: BufferGeometry[] = [];
    const faceted: BufferGeometry[] = [];
    for (const item of habitat.layout.items) {
      const y = habitat.itemY(item);
      const parts = buildItem(item.data, {
        detail: this.#detail,
        random: new Random(seedOf(item.id)),
        water: this.underwater,
        headroom: habitat.spec.height - y,
      });
      for (const g of parts.smooth) smooth.push(g.rotateY(item.turn).translate(item.x, y, item.z));
      for (const g of parts.faceted)
        faceted.push(g.rotateY(item.turn).translate(item.x, y, item.z));
      if (parts.moving.smooth.length + parts.moving.faceted.length > 0) {
        this.#addMoving(item, y, parts.moving);
      }
    }
    this.addMerged(smooth, materials.smooth);
    this.addMerged(faceted, materials.faceted);
  }

  #addMoving(item: Item, y: number, parts: DecorParts): void {
    const group = new Group();
    const shown = new Vector3(item.x, y, item.z);
    // A hanging toy swings from its pivot: the top of its stand, or where it hangs.
    if (!item.body || item.body.spec.type === "hinge") {
      shown.y = y + (item.data.zone === "floor" ? item.data.size.h : 0);
    } else {
      shown.y = item.body.y || y + item.body.radius;
    }
    group.position.copy(shown);
    group.rotation.y = item.turn;
    const target = this.#target;
    this.#target = group;
    this.addMerged(parts.smooth, materials.smooth);
    this.addMerged(parts.faceted, materials.faceted);
    this.#target = target;
    this.#decor.add(group);
    this.#moving.push({ item, group, shown });
  }

  /** Moves balls and swings to where the simulation has them, between its last two steps. */
  #updateMoving(alpha: number): void {
    for (const moving of this.#moving) {
      const body = moving.item.body;
      if (!body) continue;
      const group = moving.group;
      if (body.spec.type === "hinge") {
        group.rotation.z = body.prevAngle + (body.angle - body.prevAngle) * alpha;
        continue;
      }
      const x = body.px + (body.x - body.px) * alpha;
      const y = body.py + (body.y - body.py) * alpha;
      const z = body.pz + (body.z - body.pz) * alpha;
      const dx = x - moving.shown.x;
      const dz = z - moving.shown.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 1e-6) {
        // Rolling: it turns about the axis across its path, by distance over radius.
        axis.set(dz / distance, 0, -dx / distance);
        spin.setFromAxisAngle(axis, distance / body.radius);
        group.quaternion.premultiply(spin);
      }
      moving.shown.set(x, y, z);
      group.position.copy(moving.shown);
    }
  }

  /** Disposes the meshes in a group (materials are shared) and empties it. */
  #clear(group: Group): void {
    group.traverse((child) => {
      if (child instanceof Mesh) child.geometry.dispose();
    });
    group.clear();
  }

  /** Merges static pieces into one mesh: one draw call for all of them. */
  protected addMerged(
    geometries: BufferGeometry[],
    material: Material,
    shadows = { cast: true, receive: true },
  ): Mesh | null {
    if (geometries.length === 0) return null;
    const parts = geometries.map((g) => {
      for (const name of Object.keys(g.attributes)) {
        if (name !== "position" && name !== "normal" && name !== "color") g.deleteAttribute(name);
      }
      return g.index ? g.toNonIndexed() : g;
    });
    const merged = mergeGeometries(parts);
    if (!merged) throw new Error(`${this.habitat.name}: could not merge scenery`);
    for (const g of [...geometries, ...parts]) if (g !== merged) g.dispose();
    const mesh = new Mesh(merged, material);
    mesh.castShadow = shadows.cast;
    mesh.receiveShadow = shadows.receive;
    this.#target.add(mesh);
    return mesh;
  }

  /** Height (meters) where a tap drops food: the floor, or a tank's water surface. */
  protected get dropHeight(): number {
    return this.habitat.floorY;
  }

  /**
   * Where a ray from the camera meets the floor, in the habitat's meters.
   * False if it misses or lands outside the habitat.
   */
  pick(ray: Ray, out: Vector3): boolean {
    plane.set(UP, -this.dropHeight * this.scale);
    if (!ray.intersectPlane(plane, local)) return false;
    out.copy(local).divideScalar(this.scale);
    const { width, depth } = this.habitat.spec;
    return Math.abs(out.x) <= width * 0.55 && Math.abs(out.z) <= depth * 0.55;
  }

  /**
   * Shows which item is selected in build mode: a ring around its footprint,
   * green where it can go and coral where it can't. Null hides it.
   */
  showSelection(item: Item | null, ok = true): void {
    if (!item) {
      if (this.#marker) this.#marker.visible = false;
      return;
    }
    if (!this.#marker) {
      const ring = new RingGeometry(0.86, 1, 40);
      ring.rotateX(-Math.PI / 2);
      this.#marker = new Mesh(
        this.own(ring),
        this.own(new MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false })),
      );
      this.#marker.renderOrder = 3;
      this.content.add(this.#marker);
    }
    const marker = this.#marker;
    const { w, d } = item.data.size;
    const quarter = Math.round(item.turn / (Math.PI / 2)) % 2 !== 0;
    const round = item.data.placement === "free";
    const rx = (round ? Math.max(w, d) : quarter ? d : w) / 2;
    const rz = (round ? Math.max(w, d) : quarter ? w : d) / 2;
    const pad = Math.max(0.02, Math.min(rx, rz) * 0.15);
    marker.scale.set(rx * 1.15 + pad, 1, rz * 1.15 + pad);
    marker.position.set(item.x, this.habitat.itemY(item) + 0.005, item.z);
    (marker.material as MeshBasicMaterial).color.setHex(ok ? palette.mint : palette.coral);
    marker.visible = true;
  }

  /** Where a ray meets the level plane at `height` (meters), in the habitat's meters. */
  pickAt(ray: Ray, height: number, out: Vector3): boolean {
    plane.set(UP, -height * this.scale);
    if (!ray.intersectPlane(plane, local)) return false;
    out.copy(local).divideScalar(this.scale);
    return true;
  }

  /** The item a ray from the camera points at (its box), nearest first; null for none. */
  pickItem(ray: Ray): Item | null {
    const local = this.#localRay(ray);
    let best: Item | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const item of this.habitat.layout.items) {
      const { w, d, h } = item.data.size;
      const quarter = Math.round(item.turn / (Math.PI / 2)) % 2 !== 0;
      const hw = (quarter ? d : w) / 2 + 0.02;
      const hd = (quarter ? w : d) / 2 + 0.02;
      const body = item.body;
      const y = body?.spec.type === "ball" ? body.y - body.radius : this.habitat.itemY(item);
      const hanging = item.data.zone === "hang";
      box.min.set(item.x - hw, hanging ? y - h : y, item.z - hd);
      box.max.set(item.x + hw, hanging ? y : y + h, item.z + hd);
      if (!local.intersectBox(box, hit)) continue;
      const distance = hit.distanceTo(local.origin);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = item;
      }
    }
    return best;
  }

  /** The pet a ray from the camera points at, nearest first; null for none. */
  pickAnimal(ray: Ray): Animal | null {
    const local = this.#localRay(ray);
    let best: Animal | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const animal of this.habitat.animals) {
      if (animal.away) continue;
      const length = animal.breed.length * animal.size;
      sphere.center.set(animal.position.x, animal.position.y + length * 0.3, animal.position.z);
      sphere.radius = length * 0.6;
      if (!local.intersectSphere(sphere, hit)) continue;
      const distance = hit.distanceTo(local.origin);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = animal;
      }
    }
    return best;
  }

  #localRay(ray: Ray): Ray {
    const local = new Ray(ray.origin.clone().divideScalar(this.scale), ray.direction.clone());
    return local;
  }

  /** How wide the habitat is on screen, in display units (the camera keeps most of it in view). */
  get displayWidth(): number {
    return this.habitat.spec.width * this.scale;
  }

  /**
   * How wide a span the camera frames at first: the habitat's width, but no
   * more than a big room's, so pets in a large house or yard still read on a
   * phone (the player can pinch out to see the rest).
   */
  get frameWidth(): number {
    if (this.floating) {
      // Seen from an angle, its depth shows too, and the near corner looks bigger.
      const { width, depth } = this.habitat.spec;
      return (width + depth * 0.4) * this.scale * 1.2;
    }
    return Math.min(this.displayWidth, 12);
  }

  /** Display-space position of a point in the habitat (for signs). */
  toDisplay(point: Vector3): Vector3 {
    return point.multiplyScalar(this.scale);
  }

  /** Adds views for pets that arrived (bought or born) and removes ones for pets that left. */
  #syncAnimals(): void {
    const pets = this.habitat.animals;
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const view = this.animals[i] as AnimalView;
      if (!pets.includes(view.animal)) {
        view.dispose();
        this.animals.splice(i, 1);
      }
    }
    for (const animal of pets) {
      if (this.#loading.has(animal.id) || this.animals.some((v) => v.animal === animal)) continue;
      this.#loading.add(animal.id);
      void AnimalView.create(animal, this.#detail).then((view) => {
        this.#loading.delete(animal.id);
        if (this.#disposed || !this.habitat.animals.includes(animal)) {
          view.dispose();
          return;
        }
        this.animals.push(view);
        this.content.add(view.mesh);
      });
    }
  }

  /** Draws the latest state. `alpha` is how far between the last two simulation steps. */
  update(alpha: number, dt: number, time: number, _daylight: number): void {
    if (this.animals.length + this.#loading.size !== this.habitat.animals.length) {
      this.#syncAnimals();
    }
    this.#syncLayout();
    this.#updateMoving(alpha);
    for (const view of this.animals) {
      view.mesh.visible = !view.animal.away;
      view.update(alpha, dt, time);
    }

    // Food: one instance per portion, sized by what's left.
    let count = 0;
    for (const food of this.habitat.food) {
      if (!food.active) continue;
      const size = Math.sqrt(Math.max(0.05, food.amount / PORTION));
      position.set(food.x, food.y, food.z);
      scale.set(size, size, size);
      matrix.compose(position, turn, scale);
      this.#food.setMatrixAt(count++, matrix);
    }
    for (let i = count; i < this.#food.count; i++) this.#food.setMatrixAt(i, hidden);
    this.#food.count = count;
    this.#food.instanceMatrix.needsUpdate = true;

    const mess = Math.round(this.habitat.dirt * MAX_MESS);
    if (mess !== this.#shownMess) {
      this.#shownMess = mess;
      for (let i = 0; i < mess; i++) {
        const spot = this.#messSpots[i] as Vector3;
        matrix.makeTranslation(spot.x, spot.y, spot.z);
        this.#mess.setMatrixAt(i, matrix);
      }
      this.#mess.count = mess;
      this.#mess.instanceMatrix.needsUpdate = true;
      this.dirtChanged(this.habitat.dirt);
    }
  }

  /** Subclasses can show dirt in their own way too (cloudy water). */
  protected dirtChanged(_dirt: number): void {}

  protected own<T extends { dispose(): void }>(item: T): T {
    this.#disposables.push(item);
    return item;
  }

  dispose(): void {
    this.#disposed = true;
    for (const view of this.animals) view.dispose();
    this.#clear(this.#scenery);
    this.#clear(this.#decor);
    for (const item of this.#disposables) item.dispose();
    this.#disposables.length = 0;
    this.#food.dispose();
    this.#mess.dispose();
    this.root.removeFromParent();
  }

  #residentLength(): number {
    let total = 0;
    for (const animal of this.habitat.animals) total += animal.breed.length;
    return this.habitat.animals.length > 0 ? total / this.habitat.animals.length : 0.5;
  }

  /** A little pile of the residents' food: kibble, seed or flakes. */
  #pileGeometry(size: number): BufferGeometry {
    const kind = this.habitat.animals[0]?.breed.kind ?? "dog";
    const color = kind === "bird" ? palette.seed : kind === "fish" ? palette.flake : palette.kibble;
    const random = new Random(31);
    const bits: BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const bit = new IcosahedronGeometry(size * 0.35, 0);
      bit.translate(
        random.range(-0.5, 0.5) * size,
        size * 0.3 + (i === 4 ? size * 0.3 : 0),
        random.range(-0.5, 0.5) * size,
      );
      bit.deleteAttribute("uv");
      bits.push(bit);
    }
    const pile = mergeGeometries(bits);
    if (!pile) throw new Error("could not merge food pile");
    for (const bit of bits) bit.dispose();
    const tone = new Color(color);
    return paintGradient(pile, { bottom: tone.clone().multiplyScalar(0.8).getHex(), top: color });
  }
}
