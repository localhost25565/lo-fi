import type { Kind } from "../../sim/entities/breed.ts";

/**
 * What the shop sells besides pets (pets' prices are in their breed data) and
 * habitat sizes (content/habitats/sizes.ts). Prices in coins.
 */

export type FoodItem = { id: string; kind: Kind; name: string; portions: number; price: number };

/** Food: one bag of the right food for each kind of pet. */
export const FOODS: Readonly<Record<Kind, FoodItem>> = {
  dog: { id: "food:dog", kind: "dog", name: "Dog kibble", portions: 10, price: 8 },
  cat: { id: "food:cat", kind: "cat", name: "Cat food", portions: 10, price: 7 },
  bird: { id: "food:bird", kind: "bird", name: "Bird seed and pellets", portions: 10, price: 4 },
  fish: { id: "food:fish", kind: "fish", name: "Fish flakes", portions: 10, price: 3 },
};

export type CareItem = { id: string; name: string; price: number };

/** Medicine and care items, given by the player (see MEDICINE in content/economy.ts). */
export const CARE_ITEMS: readonly CareItem[] = [
  { id: "medicine", name: "Pet medicine", price: 25 },
];

export type GearItem = { id: "heater" | "filter"; name: string; price: number };

/** Tank gear: a heater keeps tropical fish warm; a filter keeps the water clean for longer. */
export const TANK_GEAR: readonly GearItem[] = [
  { id: "heater", name: "Aquarium heater", price: 15 },
  { id: "filter", name: "Aquarium filter", price: 20 },
];
