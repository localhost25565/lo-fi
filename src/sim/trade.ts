import { checkName } from "../../shared/nameFilter.ts";
import { BREEDS } from "../content/animals/index.ts";
import { ITEMS } from "../content/items/index.ts";
import { CARE_ITEMS, FOODS } from "../content/shop/catalog.ts";
import { Animal, type AnimalJSON } from "./entities/animal.ts";

/**
 * Trading and selling between players: the rules both the game and the server
 * use. Pure logic, no network.
 *
 * - **What can travel:** pets, supplies (food, medicine) and toys, decor and
 *   gear not placed in a home, plus coins. Surfaces are owned for good, and XP
 *   and levels never trade (they show how good a carer the player is).
 * - **Care can't be bought or dumped:** a sick, dying or dead pet can't be
 *   traded, nor one out on a walk. A pet arrives exactly as it left, hungry or
 *   full, with its health, age and needs: a trade never heals or feeds a pet.
 * - **Pet names** go through the name filter again.
 */

/** The most of each thing one side of a trade can hold. */
export const TRADE_LIMITS = {
  pets: 3,
  /** Different kinds of item. */
  itemKinds: 8,
  /** Of one kind of item. */
  itemCount: 99,
  coins: 100_000,
} as const;

/** What one side gives, as it travels: pets as saved, items by inventory id, coins. */
export type TradeGoods = {
  pets: AnimalJSON[];
  items: Record<string, number>;
  coins: number;
};

/** What a player picks to give from their own game: pets by id, items by inventory id, coins. */
export type TradePick = {
  pets: string[];
  items: Record<string, number>;
  coins: number;
};

/** Why something can't be traded. */
export type TradeProblem =
  "empty" | "too-many" | "item" | "count" | "coins" | "pet" | "breed" | "name" | "unwell" | "busy";

export const NO_GOODS: Readonly<TradeGoods> = { pets: [], items: {}, coins: 0 };

/**
 * Whether an inventory id can be traded: food, medicine, and placeable items
 * (`item:<id>`). Surfaces (`surface:<id>`) are owned for good, not traded.
 */
export function isTradeableItem(id: string): boolean {
  if (Object.values(FOODS).some((food) => food.id === id)) return true;
  if (CARE_ITEMS.some((item) => item.id === id)) return true;
  return id.startsWith("item:") && ITEMS[id.slice(5)] !== undefined;
}

/** Why a pet can't be traded right now, or null if it can. */
export function petProblem(animal: Animal): TradeProblem | null {
  const state = animal.state;
  if (state === "sick" || state === "dying" || state === "dead") return "unwell";
  if (animal.away) return "busy";
  return null;
}

/** Checks items and coins (shared by both sides' checks). */
function itemsProblem(items: unknown, coins: unknown): TradeProblem | null {
  if (typeof coins !== "number" || !Number.isInteger(coins) || coins < 0) return "coins";
  if (coins > TRADE_LIMITS.coins) return "coins";
  if (typeof items !== "object" || items === null || Array.isArray(items)) return "item";
  const entries = Object.entries(items);
  if (entries.length > TRADE_LIMITS.itemKinds) return "too-many";
  for (const [id, count] of entries) {
    if (!isTradeableItem(id)) return "item";
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1) return "count";
    if (count > TRADE_LIMITS.itemCount) return "count";
  }
  return null;
}

/**
 * Checks a pet as it travels (the server checks every pet it is sent): a known
 * breed, a name that passes the filter, and well enough to trade. On success,
 * returns the pet saved again by the game's own code, so nothing else rides along.
 */
export function checkTradePet(json: unknown):
  | { ok: true; pet: AnimalJSON }
  | {
      ok: false;
      problem: TradeProblem;
    } {
  if (typeof json !== "object" || json === null) return { ok: false, problem: "pet" };
  const raw = json as Partial<AnimalJSON>;
  if (typeof raw.id !== "string" || typeof raw.name !== "string" || typeof raw.breed !== "string") {
    return { ok: false, problem: "pet" };
  }
  if (typeof raw.needs !== "object" || raw.needs === null) return { ok: false, problem: "pet" };
  const breed = BREEDS[raw.breed];
  if (!breed) return { ok: false, problem: "breed" };
  const named = checkName(raw.name);
  if (!named.ok) return { ok: false, problem: "name" };
  let animal: Animal;
  try {
    animal = Animal.fromJSON({ ...(raw as AnimalJSON), name: named.name }, breed);
  } catch {
    return { ok: false, problem: "pet" };
  }
  if (!Number.isFinite(animal.health) || !Number.isFinite(animal.age) || animal.age < 0) {
    return { ok: false, problem: "pet" };
  }
  const problem = petProblem(animal);
  if (problem) return { ok: false, problem };
  return { ok: true, pet: animal.toJSON() };
}

/**
 * Checks one side of a trade as it travels. `allowEmpty` lets a side be empty
 * (a gift asks for nothing back); a whole trade must hold something.
 * On success, returns the goods cleaned (pets saved again, items sorted).
 */
export function checkGoods(
  goods: unknown,
  allowEmpty = true,
): { ok: true; goods: TradeGoods } | { ok: false; problem: TradeProblem } {
  if (typeof goods !== "object" || goods === null) return { ok: false, problem: "empty" };
  const raw = goods as Partial<TradeGoods>;
  const problem = itemsProblem(raw.items ?? {}, raw.coins ?? 0);
  if (problem) return { ok: false, problem };
  const pets = raw.pets ?? [];
  if (!Array.isArray(pets)) return { ok: false, problem: "pet" };
  if (pets.length > TRADE_LIMITS.pets) return { ok: false, problem: "too-many" };
  const clean: AnimalJSON[] = [];
  const ids = new Set<string>();
  for (const pet of pets) {
    const check = checkTradePet(pet);
    if (!check.ok) return check;
    if (ids.has(check.pet.id)) return { ok: false, problem: "pet" };
    ids.add(check.pet.id);
    clean.push(check.pet);
  }
  const items = Object.fromEntries(
    Object.entries(raw.items ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  );
  const out: TradeGoods = { pets: clean, items, coins: raw.coins ?? 0 };
  if (!allowEmpty && isEmpty(out)) return { ok: false, problem: "empty" };
  return { ok: true, goods: out };
}

/** Checks what a player asks for in return: pets by their id in the other game, items, coins. */
export function checkAsk(
  ask: unknown,
): { ok: true; ask: TradePick } | { ok: false; problem: TradeProblem } {
  if (typeof ask !== "object" || ask === null) return { ok: false, problem: "empty" };
  const raw = ask as Partial<TradePick>;
  const problem = itemsProblem(raw.items ?? {}, raw.coins ?? 0);
  if (problem) return { ok: false, problem };
  const pets = raw.pets ?? [];
  if (!Array.isArray(pets) || pets.some((id) => typeof id !== "string" || id.length > 32)) {
    return { ok: false, problem: "pet" };
  }
  if (pets.length > TRADE_LIMITS.pets) return { ok: false, problem: "too-many" };
  if (new Set(pets).size !== pets.length) return { ok: false, problem: "pet" };
  return {
    ok: true,
    ask: { pets: [...pets], items: { ...(raw.items ?? {}) }, coins: raw.coins ?? 0 },
  };
}

export function isEmpty(goods: { pets: unknown[]; items: object; coins: number }): boolean {
  return goods.pets.length === 0 && Object.keys(goods.items).length === 0 && goods.coins === 0;
}

/** Whether goods given are exactly what was asked for (pets by id, items and coins equal). */
export function matchesAsk(goods: TradeGoods, ask: TradePick): boolean {
  if (goods.coins !== ask.coins) return false;
  const petIds = goods.pets.map((pet) => pet.id).sort();
  const asked = [...ask.pets].sort();
  if (petIds.length !== asked.length || petIds.some((id, i) => id !== asked[i])) return false;
  const a = Object.entries(goods.items).filter(([, n]) => n > 0);
  const b = Object.entries(ask.items).filter(([, n]) => n > 0);
  if (a.length !== b.length) return false;
  return a.every(([id, count]) => ask.items[id] === count);
}
