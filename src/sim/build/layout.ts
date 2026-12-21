import { type GearId, type Item, type ItemData, type ItemJSON, makeItem } from "./item.ts";
import type { SurfaceSlot } from "./surface.ts";

/** Saved form of a habitat's layout: its placed items, and surfaces other than the defaults. */
export type LayoutJSON = {
  items: ItemJSON[];
  surfaces?: Partial<Record<SurfaceSlot, string>>;
};

/**
 * What's placed where in a habitat: its items and its surfaces. `version`
 * goes up with every change, so the habitat and the renderer know when to
 * work things out again (perches, resting spots, physics, merged meshes).
 */
export class Layout {
  readonly items: Item[] = [];
  /** Goes up with every change to items or surfaces. */
  version = 0;
  readonly #prefix: string;
  #next = 1;
  readonly #surfaces = new Map<SurfaceSlot, string>();

  /** `prefix`: the habitat's id, so item ids are unique across the game ("h1i3"). */
  constructor(prefix: string) {
    this.#prefix = prefix;
  }

  /** A fresh id for an item placed here. */
  newId(): string {
    return `${this.#prefix}i${this.#next++}`;
  }

  add(item: Item): Item {
    this.items.push(item);
    this.#noteId(item.id);
    this.version++;
    return item;
  }

  remove(item: Item): boolean {
    const index = this.items.indexOf(item);
    if (index < 0) return false;
    this.items.splice(index, 1);
    this.version++;
    return true;
  }

  find(id: string): Item | undefined {
    return this.items.find((item) => item.id === id);
  }

  /** How many of an item are placed. */
  count(itemId: string): number {
    let n = 0;
    for (const item of this.items) if (item.data.id === itemId) n++;
    return n;
  }

  hasGear(gear: GearId): boolean {
    for (const item of this.items) if (item.data.gear === gear) return true;
    return false;
  }

  /** The surface chosen for a slot, or undefined for the default. */
  surface(slot: SurfaceSlot): string | undefined {
    return this.#surfaces.get(slot);
  }

  /** Sets a slot's surface; null puts the default back. */
  setSurface(slot: SurfaceSlot, id: string | null): void {
    if (id === null) this.#surfaces.delete(slot);
    else this.#surfaces.set(slot, id);
    this.version++;
  }

  /** Marks a change made to an item in place (moved). */
  touch(): void {
    this.version++;
  }

  #noteId(id: string): void {
    if (!id.startsWith(`${this.#prefix}i`)) return;
    const n = Number(id.slice(this.#prefix.length + 1));
    if (Number.isInteger(n) && n >= this.#next) this.#next = n + 1;
  }

  toJSON(): LayoutJSON {
    const json: LayoutJSON = { items: this.items.map((item) => item.toJSON()) };
    if (this.#surfaces.size > 0) {
      json.surfaces = Object.fromEntries(
        [...this.#surfaces].sort(([a], [b]) => a.localeCompare(b)),
      );
    }
    return json;
  }

  /** Puts saved items and surfaces back. Item data comes from content, by id. */
  restore(json: LayoutJSON, lookup: (id: string) => ItemData): void {
    this.items.length = 0;
    this.#surfaces.clear();
    for (const saved of json.items) {
      const item = makeItem(saved.id, lookup(saved.item), saved.x, saved.z, saved.t ?? 0);
      item.body?.restore(saved.b);
      this.add(item);
    }
    for (const [slot, id] of Object.entries(json.surfaces ?? {})) {
      if (typeof id === "string") this.#surfaces.set(slot as SurfaceSlot, id);
    }
    this.version++;
  }
}
