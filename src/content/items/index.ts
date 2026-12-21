import type { ItemData } from "../../sim/build/item.ts";
import type { HabitatKind } from "../../sim/habitats/habitat.ts";
import { CAGE_ITEMS } from "./cage.ts";
import { HOUSE_ITEMS } from "./house.ts";
import { TANK_ITEMS } from "./tank.ts";
import { YARD_ITEMS } from "./yard.ts";

/** Every item the shop sells and players place, by id (saves store the id only). */
export const ITEMS: Readonly<Record<string, ItemData>> = Object.fromEntries(
  [...HOUSE_ITEMS, ...YARD_ITEMS, ...CAGE_ITEMS, ...TANK_ITEMS].map((item) => [item.id, item]),
);

export function itemData(id: string): ItemData {
  const found = ITEMS[id];
  if (!found) throw new Error(`No item ${id}`);
  return found;
}

/** The items that suit a kind of habitat, in shop order. */
export function itemsFor(kind: HabitatKind): ItemData[] {
  return Object.values(ITEMS).filter((item) => item.habitats.includes(kind));
}
