import { checkName } from "../../shared/nameFilter.ts";
import { cue } from "../audio/cue.ts";
import { BREEDS } from "../content/animals/index.ts";
import { nextSize } from "../content/habitats/sizes.ts";
import { ITEMS, itemsFor } from "../content/items/index.ts";
import { CARE_ITEMS, FOODS } from "../content/shop/catalog.ts";
import type { ItemData } from "../sim/build/item.ts";
import type { Kind, Sex } from "../sim/entities/breed.ts";
import type { Habitat, HabitatKind } from "../sim/habitats/habitat.ts";
import { type Result, type World, itemKey } from "../sim/world.ts";
import { icon } from "./icons.ts";
import { type Panel, escape } from "./panel.ts";
import {
  FAIL_TEXT,
  HABITAT_ICON,
  HABITAT_KIND_TEXT,
  KIND_ICON,
  NAME_TEXT,
  TEXT,
  USE_TEXT,
  habitatSize,
} from "./text.ts";

type Tab = keyof typeof TEXT.shopTabs;

export type ShopContext = {
  /** The habitat on screen, if any (the shop suggests things for it first). */
  habitat(): Habitat | null;
  toast(message: string): void;
  /** Something was bought: save, and redraw what changed. */
  changed(habitatId?: string): void;
  close(): void;
  /** An item was bought for the habitat on screen: start placing it. */
  place(itemId: string): void;
};

const KINDS: readonly Kind[] = ["dog", "cat", "bird", "fish"];

function price(amount: number, disabled: boolean, label = ""): string {
  return `<span class="price${disabled ? " off" : ""}">${icon("coins")}<span>${amount === 0 ? TEXT.free : amount}${label}</span></span>`;
}

/**
 * The shop, mobile first: tabs for pets, food, care items and homes (size
 * upgrades and tank gear). Every price is in coins from the allowance. Pets
 * are only offered for homes that suit them and have room; each is named
 * through the name filter when bought.
 */
export class ShopPanel implements Panel {
  #world: World;
  #ctx: ShopContext;
  #tab: Tab = "pets";
  /** The breed being bought (its form is open), with the chosen home and sex. */
  #buying: { breed: string; habitat: string; sex: Sex; error: string } | null = null;

  constructor(world: World, ctx: ShopContext) {
    this.#world = world;
    this.#ctx = ctx;
  }

  signature(): string {
    const w = this.#world;
    const buying = this.#buying;
    const homes = w.habitats.map((h) => `${h.id}:${h.sizeTier.id}:${h.animals.length}`).join("|");
    return `${this.#tab}:${w.wallet.coins}:${JSON.stringify(w.inventory.toJSON())}:${homes}:${buying ? `${buying.breed}:${buying.habitat}:${buying.sex}:${buying.error}` : ""}`;
  }

  render(): string {
    const close = `<button type="button" class="icon-button" data-action="close" aria-label="${TEXT.close}">${icon("x")}</button>`;
    const coins = `<span class="wallet">${icon("coins")}<span>${this.#world.wallet.coins}</span></span>`;
    if (this.#buying) return this.#renderBuy(close, coins);
    const tabs = (Object.keys(TEXT.shopTabs) as Tab[])
      .map(
        (tab) =>
          `<button type="button" role="tab" data-action="shop-tab" data-tab="${tab}" aria-selected="${tab === this.#tab}">${TEXT.shopTabs[tab]}</button>`,
      )
      .join("");
    const body =
      this.#tab === "pets"
        ? this.#renderPets()
        : this.#tab === "food"
          ? this.#renderFood()
          : this.#tab === "items"
            ? this.#renderItems()
            : this.#tab === "care"
              ? this.#renderCare()
              : this.#renderHomes();
    return `<div class="sheet-head"><h2>${TEXT.shop}</h2>${coins}${close}</div>
      <div class="segmented" role="tablist">${tabs}</div>
      <ul class="cards shop-list">${body}</ul>`;
  }

  /** The best home on offer for a breed: the open habitat if it suits, else the first that does. */
  #homeFor(breedId: string): { habitat: Habitat | null; result: Result } {
    const world = this.#world;
    const here = this.#ctx.habitat();
    const order = here ? [here, ...world.habitats.filter((h) => h !== here)] : world.habitats;
    let first: Result | null = null;
    for (const habitat of order) {
      const result = world.canBuyPet(breedId, habitat.id);
      if (result.ok) return { habitat, result };
      // "Not enough coins" matters only once there's a home with room.
      if (!result.ok && result.reason === "price") return { habitat, result };
      if (
        !first ||
        (!result.ok && result.reason !== "wrong-home" && result.reason !== "wrong-unit")
      ) {
        first = result;
      }
    }
    return { habitat: null, result: first ?? { ok: false, reason: "wrong-home" } };
  }

  #renderPets(): string {
    return Object.values(BREEDS)
      .map((breed) => {
        const { result } = this.#homeFor(breed.id);
        const note = result.ok
          ? `${breed.space.min} ${breed.space.unit} or more`
          : FAIL_TEXT[result.reason];
        return `<li><button type="button" class="card shop-item" data-action="shop-pet" data-breed="${breed.id}" ${result.ok ? "" : 'aria-disabled="true"'}>
          <span class="card-icon">${icon(KIND_ICON[breed.kind])}</span>
          <span class="card-text"><strong>${escape(breed.name)}</strong><small>${escape(note)}</small></span>
          ${price(breed.price, !result.ok)}</button></li>`;
      })
      .join("");
  }

  #renderFood(): string {
    const world = this.#world;
    return KINDS.map((kind) => {
      const food = FOODS[kind];
      const afford = world.wallet.canAfford(food.price);
      return `<li><button type="button" class="card shop-item" data-action="shop-food" data-kind="${kind}" ${afford ? "" : 'aria-disabled="true"'}>
        <span class="card-icon">${icon(KIND_ICON[kind])}</span>
        <span class="card-text"><strong>${escape(food.name)}</strong><small>${food.portions} portions · ${TEXT.owned} ${world.inventory.count(food.id)}</small></span>
        ${price(food.price, !afford)}</button></li>`;
    }).join("");
  }

  /** Toys, decor and gear: for the home on screen first, then the player's other kinds of home. */
  #renderItems(): string {
    const world = this.#world;
    const here = this.#ctx.habitat()?.kind;
    const kinds: HabitatKind[] = [];
    if (here) kinds.push(here);
    for (const habitat of world.habitats)
      if (!kinds.includes(habitat.kind)) kinds.push(habitat.kind);
    const shown = new Set<string>();
    const rows: string[] = [];
    for (const kind of kinds) {
      const items = itemsFor(kind).filter((data) => !shown.has(data.id));
      if (items.length === 0) continue;
      rows.push(
        `<li class="list-head">${icon(HABITAT_ICON[kind])}<span>${HABITAT_KIND_TEXT[kind].name}</span></li>`,
      );
      for (const data of items) {
        shown.add(data.id);
        rows.push(this.#itemRow(data, kind === here));
      }
    }
    return rows.join("");
  }

  #itemRow(data: ItemData, here: boolean): string {
    const world = this.#world;
    const afford = world.wallet.canAfford(data.price);
    const uses = [...new Set((data.offers ?? []).map((offer) => USE_TEXT[offer.action]))];
    const owned = world.inventory.count(itemKey(data.id));
    const note = [
      uses.length ? `${TEXT.offers}: ${uses.join(", ").toLowerCase()}` : "",
      owned ? `${TEXT.owned} ${owned}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return `<li><button type="button" class="card shop-item" data-action="shop-thing" data-item="${data.id}" data-here="${here}" ${afford ? "" : 'aria-disabled="true"'}>
      <span class="card-icon">${icon(data.gear ? "zap" : data.offers ? "smile" : "blocks")}</span>
      <span class="card-text"><strong>${escape(data.name)}</strong><small>${escape(data.about)}</small>${note ? `<small>${escape(note)}</small>` : ""}</span>
      ${price(data.price, !afford)}</button></li>`;
  }

  #renderCare(): string {
    const world = this.#world;
    return CARE_ITEMS.map((item) => {
      const afford = world.wallet.canAfford(item.price);
      return `<li><button type="button" class="card shop-item" data-action="shop-item" data-item="${item.id}" ${afford ? "" : 'aria-disabled="true"'}>
        <span class="card-icon">${icon("pill")}</span>
        <span class="card-text"><strong>${escape(item.name)}</strong><small>Helps a sick pet get better while you fix the cause · ${TEXT.owned} ${world.inventory.count(item.id)}</small></span>
        ${price(item.price, !afford)}</button></li>`;
    }).join("");
  }

  #renderHomes(): string {
    const world = this.#world;
    const rows: string[] = [];
    for (const habitat of world.habitats) {
      const next = nextSize(habitat.sizeTier);
      const afford = next ? world.wallet.canAfford(next.price) : false;
      rows.push(`<li><button type="button" class="card shop-item" data-action="shop-upgrade" data-id="${habitat.id}" ${next && afford ? "" : 'aria-disabled="true"'}>
        <span class="card-icon">${icon(HABITAT_ICON[habitat.kind])}</span>
        <span class="card-text"><strong>${escape(habitat.name)}</strong><small>${escape(habitatSize(habitat))}</small>
        <small>${next ? escape(TEXT.upgradeTo(next.name)) : TEXT.biggest}</small></span>
        ${next ? price(next.price, !afford) : ""}</button></li>`);
    }
    return rows.join("");
  }

  #renderBuy(close: string, coins: string): string {
    const buying = this.#buying;
    const breed = buying ? BREEDS[buying.breed] : undefined;
    if (!buying || !breed) return close;
    const world = this.#world;
    const back = `<button type="button" class="icon-button" data-action="shop-back" aria-label="${TEXT.back}">${icon("chevronLeft")}</button>`;
    const homes = world.habitats
      .map((habitat) => {
        const result = world.canBuyPet(breed.id, habitat.id);
        const usable = result.ok || result.reason === "price";
        if (!usable && (result.reason === "wrong-home" || result.reason === "wrong-unit"))
          return "";
        const chosen = habitat.id === buying.habitat;
        const fit = habitat.canHouse(breed);
        const cramped = usable && fit.ok && fit.cramped;
        return `<li><button type="button" class="card choice" data-action="shop-home" data-id="${habitat.id}" aria-pressed="${chosen}" ${usable ? "" : 'aria-disabled="true"'}>
          <span class="card-icon">${icon(HABITAT_ICON[habitat.kind])}</span>
          <span class="card-text"><strong>${escape(habitat.name)}</strong><small>${escape(habitatSize(habitat))}${usable ? "" : ` · ${FAIL_TEXT[result.ok ? "unknown" : result.reason]}`}</small>
          ${cramped ? `<small class="warn">${icon("alert")} ${TEXT.wouldBeCramped}</small>` : ""}</span></button></li>`;
      })
      .join("");
    const sexes = (["female", "male"] as const)
      .map(
        (sex) =>
          `<button type="button" data-action="shop-sex" data-sex="${sex}" aria-pressed="${buying.sex === sex}">${icon(sex === "female" ? "venus" : "mars")}<span>${sex === "female" ? TEXT.female : TEXT.male}</span></button>`,
      )
      .join("");
    const can = world.canBuyPet(breed.id, buying.habitat);
    return `<div class="sheet-head">${back}<h2>${escape(breed.name)}<small>${escape(breed.fullName ?? breed.food.name)}</small></h2>${coins}${close}</div>
      <form class="buy-form" data-form="buy-pet" novalidate>
        <h3>${TEXT.chooseHome}</h3><ul class="cards">${homes}</ul>
        <h3>${TEXT.sex}</h3><div class="segmented">${sexes}</div>
        <h3><label for="pet-name">${TEXT.name}</label></h3>
        <input id="pet-name" name="name" data-keep="pet-name" autocomplete="off" maxlength="24" enterkeyhint="done" placeholder="${TEXT.namePlaceholder}" />
        <p class="field-note" id="pet-name-note">${buying.error ? `<strong class="error">${escape(buying.error)}</strong>` : TEXT.nameHint}</p>
        <ul class="care">${breed.care.map((line) => `<li>${escape(line)}</li>`).join("")}</ul>
        <button type="submit" class="primary" ${can.ok ? "" : "disabled"}>${TEXT.buy} · ${price(breed.price, false)}</button>
        ${can.ok ? "" : `<p class="field-note">${FAIL_TEXT[can.reason]}</p>`}
      </form>`;
  }

  click(target: HTMLElement): boolean {
    const world = this.#world;
    const action = target.dataset.action;
    const disabled = target.getAttribute("aria-disabled") === "true";
    switch (action) {
      case "shop-tab":
        this.#tab = (target.dataset.tab as Tab) ?? "pets";
        return true;
      case "shop-back":
        this.#buying = null;
        return true;
      case "shop-pet": {
        const breedId = target.dataset.breed ?? "";
        const { habitat, result } = this.#homeFor(breedId);
        if (disabled || !habitat) {
          if (!result.ok) this.#ctx.toast(FAIL_TEXT[result.reason]);
          return true;
        }
        this.#buying = { breed: breedId, habitat: habitat.id, sex: "female", error: "" };
        return true;
      }
      case "shop-home":
        if (this.#buying && !disabled) this.#buying.habitat = target.dataset.id ?? "";
        return true;
      case "shop-sex":
        if (this.#buying) this.#buying.sex = target.dataset.sex === "male" ? "male" : "female";
        return true;
      case "shop-food": {
        const kind = target.dataset.kind as Kind;
        this.#report(world.buyFood(kind), TEXT.bought(FOODS[kind].name.toLowerCase()));
        return true;
      }
      case "shop-item": {
        const id = target.dataset.item ?? "";
        const item = CARE_ITEMS.find((i) => i.id === id);
        this.#report(world.buyItem(id), TEXT.bought(item?.name.toLowerCase() ?? id));
        return true;
      }
      case "shop-upgrade": {
        const id = target.dataset.id ?? "";
        const habitat = world.habitat(id);
        const next = habitat ? nextSize(habitat.sizeTier) : undefined;
        this.#report(world.buyUpgrade(id), next ? TEXT.bought(next.name.toLowerCase()) : "", id);
        return true;
      }
      case "shop-thing": {
        const id = target.dataset.item ?? "";
        const result = world.buyItem(id);
        if (!result.ok) {
          this.#ctx.toast(FAIL_TEXT[result.reason]);
          return true;
        }
        cue("coin");
        const name = ITEMS[id]?.name ?? id;
        this.#ctx.changed();
        if (target.dataset.here === "true") {
          this.#ctx.close();
          this.#ctx.place(id);
        } else {
          this.#ctx.toast(TEXT.boughtItem(name));
        }
        return true;
      }
    }
    return false;
  }

  submit(form: HTMLFormElement): void {
    const buying = this.#buying;
    if (!buying || form.dataset.form !== "buy-pet") return;
    const input = form.elements.namedItem("name") as HTMLInputElement | null;
    const name = input?.value ?? "";
    const check = checkName(name);
    if (!check.ok) {
      buying.error = NAME_TEXT[check.reason];
      input?.focus();
      return;
    }
    const result = this.#world.buyPet(buying.breed, buying.habitat, check.name, buying.sex);
    if (!result.ok) {
      buying.error = FAIL_TEXT[result.reason];
      return;
    }
    const habitatId = buying.habitat;
    this.#buying = null;
    if (input) input.value = "";
    cue("good");
    this.#ctx.toast(TEXT.welcome(result.value.name));
    this.#ctx.changed(habitatId);
    this.#ctx.close();
  }

  #report(result: Result, success: string, habitatId?: string): void {
    if (result.ok) {
      cue("coin");
      if (success) this.#ctx.toast(success);
      this.#ctx.changed(habitatId);
    } else {
      this.#ctx.toast(FAIL_TEXT[result.reason]);
    }
  }
}
