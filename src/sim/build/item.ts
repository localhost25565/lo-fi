import type { Kind } from "../entities/breed.ts";
import type { NeedId } from "../entities/need.ts";
import type { HabitatKind } from "../habitats/habitat.ts";
import { Body, type BodySpec } from "../physics/body.ts";

/**
 * Items: anything the player places in a habitat. The data (content/items/…)
 * says what an item is; an Item here is one placed in a habitat, with its own
 * id and position. Decor is looks only; an Interactable offers needs to pets,
 * and may have a physics Body (a ball rolls, a swing rocks).
 */

/** Where an item goes: on the floor (or the tank's bottom), on the back wall, or hanging from above. */
export type ItemZone = "floor" | "rug" | "perch" | "wall" | "hang";

/** How an item is placed: snapped to grid cells and turned in 90° steps, or anywhere at any angle. */
export type Placement = "grid" | "free";

/** What a pet does with an item while it meets a need. */
export type UseAction = "play" | "scratch" | "hide" | "climb" | "watch";

/** A need an item meets, for some kinds of pet. `rate`: how much of the need it fills per second of use. */
export type Offer = {
  need: NeedId;
  kinds: readonly Kind[];
  rate: number;
  action: UseAction;
};

/** Gear that changes a habitat's conditions while it's placed. */
export type GearId = "heater" | "filter" | "nightLight" | "litterBox";

export type ItemData = {
  /** Stable id, stored in saves. */
  id: string;
  name: string;
  /** Price in the shop, in coins. */
  price: number;
  /** The habitats it suits. */
  habitats: readonly HabitatKind[];
  placement: Placement;
  zone: ItemZone;
  /** Footprint across (x) and deep (z), and height, in meters, before turning. */
  size: { w: number; d: number; h: number };
  /** Wall and hanging items: how high it sits, as a share of the habitat's height. */
  mountAt?: number;
  /** Needs it meets (an Interactable). None: decor, looks only. */
  offers?: readonly Offer[];
  /** A physics body: a ball that rolls, a swing that rocks. */
  body?: BodySpec;
  /** Birds can stand on it, this high above where it's mounted. Its length is `size.w`. */
  perch?: { y: number };
  /** Pets of these kinds sleep on or in it. */
  rests?: readonly Kind[];
  gear?: GearId;
  /** A live plant: takes up this share of the water's nitrate a day. */
  absorbs?: number;
  /** The model the renderer builds (defaults to the id), and its size multiplier. */
  model?: string;
  scale?: number;
  /** One true sentence about what it's for, shown in the shop. */
  about: string;
};

/** Saved form of a placed item: content by id, defaults left out, a moving body's state if it moves. */
export type ItemJSON = {
  id: string;
  item: string;
  x: number;
  z: number;
  /** Turn in radians. */
  t?: number;
  /** A body still moving or off its rest: its state (see Body). */
  b?: number[];
};

/** One item placed in a habitat. */
export class Item {
  readonly id: string;
  readonly data: ItemData;
  x: number;
  z: number;
  /** Turn around the vertical axis, in radians. */
  turn: number;

  constructor(id: string, data: ItemData, x: number, z: number, turn = 0) {
    this.id = id;
    this.data = data;
    this.x = x;
    this.z = z;
    this.turn = turn;
  }

  /** Its physics body, if it has one. */
  get body(): Body | null {
    return null;
  }

  /** Whether it meets a need for a kind of pet, and how. */
  offer(need: NeedId, kind: Kind): Offer | null {
    for (const offer of this.data.offers ?? []) {
      if (offer.need === need && offer.kinds.includes(kind)) return offer;
    }
    return null;
  }

  /** Moves it (the body too, which comes to rest there). */
  moveTo(x: number, z: number, turn: number): void {
    this.x = x;
    this.z = z;
    this.turn = turn;
  }

  toJSON(): ItemJSON {
    const json: ItemJSON = { id: this.id, item: this.data.id, x: this.x, z: this.z };
    if (this.turn !== 0) json.t = this.turn;
    return json;
  }
}

/** Looks only: placed, moved and stored, never used. */
export class Decor extends Item {}

/** Offers needs to pets, and may have a physics body. */
export class Interactable extends Item {
  readonly #body: Body | null;

  constructor(id: string, data: ItemData, x: number, z: number, turn = 0) {
    super(id, data, x, z, turn);
    this.#body = data.body ? new Body(data.body) : null;
    this.#body?.place(x, z);
  }

  override get body(): Body | null {
    return this.#body;
  }

  override moveTo(x: number, z: number, turn: number): void {
    super.moveTo(x, z, turn);
    this.#body?.place(x, z);
  }

  override toJSON(): ItemJSON {
    const json = super.toJSON();
    const state = this.#body?.toJSON();
    if (state) json.b = state;
    return json;
  }
}

/** Makes a placed item of the right class from its data. */
export function makeItem(id: string, data: ItemData, x: number, z: number, turn = 0): Item {
  const used = data.offers || data.body || data.perch || data.rests || data.gear || data.absorbs;
  return used ? new Interactable(id, data, x, z, turn) : new Decor(id, data, x, z, turn);
}
