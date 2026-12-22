import type { Kind } from "../../sim/entities/breed.ts";
import { CONTENT_TEXT } from "../../text/content.ts";

/**
 * What the shop sells besides pets (pets' prices are in their breed data),
 * habitat sizes (content/habitats/sizes.ts), and toys, decor and gear
 * (content/items/) and surfaces (content/surfaces/). Prices in coins.
 */

export type FoodItem = { id: string; kind: Kind; name: string; portions: number; price: number };

/** Food: one bag of the right food for each kind of pet. */
export const FOODS: Readonly<Record<Kind, FoodItem>> = {
  dog: {
    id: "food:dog",
    kind: "dog",
    name: CONTENT_TEXT.shop["food:dog"].name,
    portions: 10,
    price: 8,
  },
  cat: {
    id: "food:cat",
    kind: "cat",
    name: CONTENT_TEXT.shop["food:cat"].name,
    portions: 10,
    price: 7,
  },
  bird: {
    id: "food:bird",
    kind: "bird",
    name: CONTENT_TEXT.shop["food:bird"].name,
    portions: 10,
    price: 4,
  },
  fish: {
    id: "food:fish",
    kind: "fish",
    name: CONTENT_TEXT.shop["food:fish"].name,
    portions: 10,
    price: 3,
  },
};

export type CareItem = { id: string; name: string; price: number };

/** Medicine and care items, given by the player (see MEDICINE in content/economy.ts). */
export const CARE_ITEMS: readonly CareItem[] = [
  { id: "medicine", name: CONTENT_TEXT.shop.medicine.name, price: 25 },
];
