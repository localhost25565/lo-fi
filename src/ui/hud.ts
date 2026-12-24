import { dragToClose } from "./dragClose.ts";
import { isCompact } from "./touch.ts";
import { checkName } from "../../shared/nameFilter.ts";
import { cue } from "../audio/cue.ts";
import { FOODS } from "../content/shop/catalog.ts";
import type { Animal } from "../sim/entities/animal.ts";
import type { Habitat, HabitatKind } from "../sim/habitats/habitat.ts";
import type { Cell } from "../sim/home/home.ts";
import { Tank } from "../sim/habitats/tank.ts";
import { tipFor } from "../sim/onboarding.ts";
import { xpForLevel } from "../sim/progress/progress.ts";
import type { WorldEvent } from "../sim/step.ts";
import type { World } from "../sim/world.ts";
import { type IconName, icon } from "./icons.ts";
import { type Panel, escape } from "./panel.ts";
import {
  BABY_WORD,
  FAIL_TEXT,
  HABITAT_ICON,
  HABITAT_KIND_TEXT,
  KIND_ICON,
  LAUNCH_TEXT,
  NAME_TEXT,
  NEED_ICON,
  NEED_NAME,
  ONLINE_TEXT,
  STATE_NAME,
  TEXT,
  TIP_TEXT,
  ageText,
  causeText,
  clockText,
  habitatSize,
  needStatus,
  signMessage,
  signWord,
  stateMessage,
} from "../text/ui.ts";

export type Tool = "feed" | "clean" | "build" | "brush";

export type HudActions = {
  selectTool(tool: Tool | null): void;
  openHabitat(id: string): void;
  /** Back to the home map. */
  goHome(): void;
  /** Adds a new habitat of a kind in a free cell on the map. */
  addHabitat(kind: HabitatKind, cell: Cell): void;
  /** The game changed through the HUD (a purchase, a name): save, and redraw a habitat if given. */
  changed(habitatId?: string): void;
  /** Loads a panel's code on demand (the shop, settings). */
  loadPanel(kind: PanelKind): Promise<Panel>;
  /** A sheet opened or closed ("none"), for the tour. */
  opened(kind: Sheet["kind"] | "none"): void;
  /** Whether one-time tips may show now (not during the tour). */
  tipsAllowed(): boolean;
  /** Play as a pet. */
  control(petId: string): void;
  /** The screen for changing how a pet looks. */
  customize(petId: string): void;
};

/** Sheets whose content lives in its own chunk, loaded when first opened. */
export type PanelKind = "shop" | "settings" | "friends";

function isPanel(sheet: Sheet): sheet is Extract<Sheet, { kind: PanelKind }> {
  return sheet.kind === "shop" || sheet.kind === "settings" || sheet.kind === "friends";
}

export type Sheet =
  | { kind: "pets" }
  | { kind: "pet"; id: string; renaming?: boolean; error?: string }
  | { kind: "shop" }
  | { kind: "settings" }
  | { kind: "friends" }
  | { kind: "add"; cell: Cell };

/** How often open sheets and the clock refresh, in milliseconds. */
const REFRESH_MS = 250;
/** How long a message stays, in milliseconds. */
const TOAST_MS = 5000;

/** A status chip: an icon and a word, so it never relies on color alone. */
function chip(level: number, iconName: IconName, word: string): string {
  return `<span class="chip level-${level}">${icon(iconName)}<span>${escape(word)}</span></span>`;
}

function stateIcon(animal: Animal): IconName {
  if (animal.state === "dead") return "heart";
  if (animal.state === "sick" || animal.state === "dying") return "heartPulse";
  if (animal.signNeed && animal.signLevel > 0) return NEED_ICON[animal.signNeed];
  return "heart";
}

/**
 * The screen around the 3D view, mobile first: a top bar (where you are, level
 * and coins, the time), the bottom bar (Feed and Clean tools, Pets, Shop,
 * Home), sheets (the pet list, a pet's info, the shop, settings, adding a
 * habitat) and calm messages. Only reads the world; every change goes through
 * the world's own actions or `actions`.
 */
export class Hud {
  #world: World;
  #actions: HudActions;
  #habitat: Habitat | null;
  #tool: Tool | null = null;
  #sheet: Sheet | null = null;
  #sheetKey = "";
  /** The open sheet has a step in the browser's history, so the phone's Back closes it. */
  #inHistory = false;
  /** The next step back is our own (the sheet was closed another way). */
  #ownBack = false;
  #panels = new Map<PanelKind, Panel>();
  /** What had focus before a sheet opened (focus goes back there when it closes). */
  #opener: HTMLElement | null = null;
  #lastRefresh = -Infinity;
  #wasSick = new Set<string>();
  #controlling = false;
  #el: {
    root: HTMLElement;
    place: HTMLElement;
    stats: HTMLElement;
    level: HTMLElement;
    levelFill: HTMLElement;
    coins: HTMLElement;
    clock: HTMLElement;
    bar: HTMLElement;
    home: HTMLElement;
    top: HTMLElement;
    scrim: HTMLElement;
    sheet: HTMLElement;
    sheetBody: HTMLElement;
    toasts: HTMLElement;
    hint: HTMLElement;
    settings: HTMLElement;
    tip: HTMLElement;
    friends: HTMLElement;
  };

  constructor(parent: HTMLElement, world: World, actions: HudActions) {
    this.#world = world;
    this.#habitat = null;
    this.#actions = actions;
    const root = document.createElement("div");
    root.className = "hud";
    root.dataset.mode = "map";
    root.innerHTML = `
      <header class="top-bar">
        <div class="stats" role="group" aria-label="${TEXT.level} and ${TEXT.coins}">
          <span class="level">${icon("star")}<span class="level-number"></span><span class="level-bar" aria-hidden="true"><span class="level-fill"></span></span></span>
          <span class="coins">${icon("banknote")}<span class="coin-count"></span></span>
        </div>
        <button class="place" type="button" data-action="home"></button>
        <div class="clock" role="timer" aria-live="off"></div>
      </header>
      <button type="button" class="icon-button floating settings-button" data-action="settings" aria-label="${TEXT.settings}">${icon("settings")}</button>
      <div class="hint" hidden></div>
      <div class="tip-card" role="status" hidden></div>
      <div class="scrim" data-action="close" hidden></div>
      <section class="sheet" hidden aria-modal="false" role="dialog" tabindex="-1">
        <div class="sheet-body"></div>
      </section>
      <div class="toasts" role="status" aria-live="polite"></div>
      <nav class="bottom-bar" aria-label="${TEXT.mainControls}">
        <button type="button" class="tool in-habitat" data-action="tool" data-tool="feed" aria-pressed="false" aria-keyshortcuts="1">
          ${icon("utensils")}<span>${TEXT.feed}</span></button>
        <button type="button" class="tool in-habitat" data-action="tool" data-tool="clean" aria-pressed="false" aria-keyshortcuts="2">
          ${icon("brushCleaning")}<span>${TEXT.clean}</span></button>
        <button type="button" class="tool in-habitat" data-action="tool" data-tool="build" aria-pressed="false" aria-keyshortcuts="3">
          ${icon("hammer")}<span>${TEXT.build}</span></button>
        <button type="button" class="tool in-habitat brush-tool" data-action="tool" data-tool="brush" aria-pressed="false" aria-keyshortcuts="4">
          ${icon("brush")}<span>${TEXT.brush}</span></button>
        <button type="button" class="in-habitat water-button" data-action="water" aria-keyshortcuts="4">
          ${icon("waves")}<span>${TEXT.water}</span></button>
        <span class="divider in-habitat" aria-hidden="true"></span>
        <button type="button" class="in-habitat" data-action="pets">${icon("pawPrint")}<span>${TEXT.pets}</span></button>
        <button type="button" data-action="shop">${icon("shoppingBag")}<span>${TEXT.shop}</span></button>
        <button type="button" data-action="friends" class="friends-button" hidden>${icon("users")}<span>${ONLINE_TEXT.friends}</span></button>
        <button type="button" data-action="home" class="home-button">${icon("house")}<span>${TEXT.home}</span></button>
      </nav>`;
    parent.append(root);
    const find = (selector: string) => {
      const element = root.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`hud: no ${selector}`);
      return element;
    };
    this.#el = {
      root,
      place: find(".place"),
      stats: find(".stats"),
      level: find(".level-number"),
      levelFill: find(".level-fill"),
      coins: find(".coin-count"),
      clock: find(".clock"),
      bar: find(".bottom-bar"),
      home: find(".home-button"),
      top: find(".top-bar"),
      scrim: find(".scrim"),
      sheet: find(".sheet"),
      sheetBody: find(".sheet-body"),
      toasts: find(".toasts"),
      hint: find(".hint"),
      settings: find(".settings-button"),
      tip: find(".tip-card"),
      friends: find(".friends-button"),
    };
    root.addEventListener("click", (event) => this.#click(event));
    root.addEventListener("submit", (event) => this.#submit(event));
    root.addEventListener("input", (event) => this.#input(event, false));
    root.addEventListener("change", (event) => this.#input(event, true));
    window.addEventListener("keydown", (event) => this.#key(event));
    window.addEventListener("popstate", () => {
      if (this.#ownBack) this.#ownBack = false;
      else if (this.#sheet) this.#closeSheet(true);
    });
    dragToClose(
      this.#el.sheet,
      ".sheet-head",
      () => isCompact() && this.#sheet !== null && !isPanel(this.#sheet),
      () => this.#closeSheet(),
    );
    this.setHabitat(null);
  }

  /** The habitat on screen, or null on the home map. */
  setHabitat(habitat: Habitat | null): void {
    this.#habitat = habitat;
    this.#el.root.dataset.mode = habitat ? "habitat" : "map";
    this.#el.root.dataset.kind = habitat?.kind ?? "";
    this.#el.root.dataset.brush = String(this.#canBrush());
    const iconName = habitat ? HABITAT_ICON[habitat.kind] : "house";
    // Only the icon shows; the name is in the label (and on the home map).
    this.#el.place.innerHTML = icon(iconName);
    this.#el.place.setAttribute(
      "aria-label",
      habitat ? TEXT.backHome(habitat.name) : TEXT.yourHome,
    );
    this.#el.home.setAttribute("aria-current", String(!habitat));
    if (
      this.#sheet?.kind === "pets" ||
      this.#sheet?.kind === "pet" ||
      this.#sheet?.kind === "add"
    ) {
      this.#closeSheet();
    }
    if (!habitat && this.#tool) this.#actions.selectTool(null);
    this.#refresh(true);
  }

  /** Whether a pet here has a coat to brush. */
  #canBrush(): boolean {
    return this.#habitat?.animals.some((a) => a.alive && a.need("grooming")) ?? false;
  }

  /** Playing as a pet: the bottom bar and sheets step aside. */
  setControlling(on: boolean): void {
    this.#controlling = on;
    this.#el.root.dataset.controlling = String(on);
    if (on) this.#closeSheet();
  }

  get sheetOpen(): boolean {
    return this.#sheet !== null;
  }

  /** Shows which tool is selected (and a one-line hint for it). */
  setTool(tool: Tool | null): void {
    if (tool === "build") this.#closeSheet();
    this.#tool = tool;
    for (const button of this.#el.bar.querySelectorAll<HTMLElement>("[data-tool]")) {
      button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
    }
    this.#el.hint.hidden = tool === null;
    const hints: Record<Tool, string> = {
      feed: TEXT.feedHint,
      clean: TEXT.cleanHint,
      build: "",
      brush: TEXT.brushHint,
    };
    // With a keyboard (a fine pointer), the hint also says the key that uses the tool.
    const key =
      tool && hints[tool] && matchMedia("(pointer: fine)").matches ? ` ${TEXT.useKey}` : "";
    this.#el.hint.textContent = tool ? hints[tool] + key : "";
    this.#el.hint.hidden = !tool || !hints[tool];
  }

  /** A calm message. */
  toast(message: string, urgent = false): void {
    const item = document.createElement("div");
    item.className = urgent ? "toast urgent" : "toast";
    item.textContent = message;
    this.#el.toasts.append(item);
    while (this.#el.toasts.children.length > 3) this.#el.toasts.firstElementChild?.remove();
    setTimeout(() => {
      item.classList.add("leaving");
      setTimeout(() => item.remove(), 400);
    }, TOAST_MS);
  }

  /** A one-time tip, until the player taps Got it (a newer tip replaces it). */
  showTip(text: string): void {
    const tip = this.#el.tip;
    tip.innerHTML = `${icon("info")}<p>${escape(text)}</p><button type="button" class="primary small" data-action="tip-ok">${LAUNCH_TEXT.gotIt}</button>`;
    tip.hidden = false;
  }

  /** Opens the sheet for adding a habitat in a free cell of the home map. */
  openAdd(cell: Cell): void {
    this.#openSheet({ kind: "add", cell });
  }

  /** Opens the shop. */
  openShop(): void {
    void this.#openPanel("shop");
  }

  /**
   * Turns the world's news into messages. Call once a frame; it empties the
   * list. News that happens at the same moment to several pets is grouped
   * ("Earl, Kiwi and Pip are getting hungry.").
   */
  readEvents(events: WorldEvent[]): void {
    const groups = new Map<
      string,
      { names: string[]; make: (names: string[]) => string | null; urgent: boolean }
    >();
    const add = (
      key: string,
      name: string,
      make: (names: string[]) => string | null,
      urgent = false,
    ) => {
      const group = groups.get(key) ?? { names: [], make, urgent };
      group.names.push(name);
      groups.set(key, group);
    };
    let changed = false;
    for (const event of events) {
      // The first time something new happens, a one-time tip explains it.
      const tip = tipFor(event);
      if (tip && this.#actions.tipsAllowed() && this.#world.player.tip(tip)) {
        this.showTip(TIP_TEXT[tip]);
        changed = true;
      }
      if (event.type === "sign") {
        // "Full" is a first sign, not news; "getting hungry" is.
        if (!event.low && event.level < 2) continue;
        add(`sign:${event.need}:${event.low}`, event.name, (names) =>
          signMessage(names, event.need, event.low),
        );
      } else if (event.type === "state") {
        // Getting better is good news only after being sick.
        const animal = this.#world.animal(event.animalId);
        if (event.state === "healthy" && !this.#wasSick.delete(event.animalId)) continue;
        if (event.state === "sick" || event.state === "dying") this.#wasSick.add(event.animalId);
        const why = animal ? causeText(animal) : "";
        add(
          `state:${event.state}:${why}`,
          event.name,
          (names) => stateMessage(names, event.state, why),
          event.state === "dying" || event.state === "dead",
        );
      } else if (event.type === "habitat" && event.dirty) {
        const tank = this.#world.habitat(event.habitatId)?.kind === "tank";
        this.toast(
          tank
            ? `The ${event.name.toLowerCase()} needs a water change.`
            : `The ${event.name.toLowerCase()} needs cleaning.`,
        );
      } else if (event.type === "allowance") {
        this.toast(TEXT.allowance(event.amount, event.care));
        changed = true;
      } else if (event.type === "level") {
        this.toast(TEXT.levelUp(event.level));
        if (event.newHabitat) this.toast(TEXT.newHabitatReady);
        changed = true;
      } else if (event.type === "born") {
        const baby = this.#world.animal(event.babies[0] ?? "");
        const word = baby ? BABY_WORD[baby.breed.kind] : "baby";
        this.toast(TEXT.born(event.name, event.babies.length, word));
        changed = true;
      } else if (event.type === "grownUp") {
        this.toast(TEXT.grew(event.name));
      } else if (event.type === "back") {
        this.toast(
          event.away === "walk" ? TEXT.backFromWalk(event.name) : TEXT.backFromOuting(event.name),
        );
      }
    }
    for (const group of groups.values()) {
      const message = group.make(group.names);
      if (message) this.toast(message, group.urgent);
    }
    events.length = 0;
    // Money, levels and babies are worth saving at once.
    if (changed) this.#actions.changed();
  }

  /** Refreshes the clock, level, coins, the Home button's attention mark and any open sheet. */
  update(now: number): void {
    if (now - this.#lastRefresh < REFRESH_MS) return;
    this.#lastRefresh = now;
    this.#refresh(false);
  }

  #refresh(force: boolean): void {
    const world = this.#world;
    const night = world.isNight;
    const time = clockText(world.dayNight.hour(world.time));
    const clock = `${icon(night ? "moon" : "sun")}<span>${time}</span>`;
    if (this.#el.clock.innerHTML !== clock) this.#el.clock.innerHTML = clock;
    this.#el.clock.setAttribute("aria-label", TEXT.clockLabel(night, time));

    const progress = world.progress;
    const level = String(progress.level);
    if (this.#el.level.textContent !== level) this.#el.level.textContent = level;
    this.#el.levelFill.style.width = `${(progress.levelProgress * 100).toFixed(1)}%`;
    const coins = String(world.wallet.coins);
    if (this.#el.coins.textContent !== coins) this.#el.coins.textContent = coins;
    const toNext = Math.ceil(xpForLevel(progress.level + 1) - progress.xp);
    this.#el.stats.setAttribute("aria-label", TEXT.statsLabel(level, toNext, coins));

    // Home shows when another habitat needs attention (an icon and a thicker ring, not only color).
    let elsewhere = 0;
    for (const habitat of world.habitats) {
      if (habitat !== this.#habitat) elsewhere = Math.max(elsewhere, habitat.attention);
    }
    this.#el.home.dataset.attention = String(this.#habitat && elsewhere >= 2 ? elsewhere : 0);
    const here = this.#habitat?.attention ?? 0;
    this.#el.place.dataset.attention = String(here >= 2 ? here : 0);
    const brush = String(this.#canBrush());
    if (this.#el.root.dataset.brush !== brush) this.#el.root.dataset.brush = brush;

    const sheet = this.#sheet;
    if (!sheet) return;
    const key = this.#sheetSignature(sheet);
    if (force || key !== this.#sheetKey) {
      this.#sheetKey = key;
      // Keep what's typed in inputs across redraws.
      const kept = new Map<string, string>();
      for (const input of this.#el.sheetBody.querySelectorAll<HTMLInputElement>(
        "input[data-keep]",
      )) {
        kept.set(input.dataset.keep ?? "", input.value);
      }
      const active = document.activeElement as HTMLElement | null;
      const focused = active?.dataset?.keep;
      // A button with focus keeps it across the redraw (keyboard players don't lose their place).
      const inside = active && this.#el.sheetBody.contains(active) ? active : null;
      const focusKey = inside && !focused ? focusKeyOf(inside) : null;
      this.#el.sheetBody.innerHTML = this.#renderSheet(sheet);
      if (focusKey) {
        const again = [...this.#el.sheetBody.querySelectorAll<HTMLElement>("button, input")].find(
          (element) => focusKeyOf(element) === focusKey,
        );
        (again ?? this.#el.sheet).focus({ preventScroll: true });
      }
      for (const input of this.#el.sheetBody.querySelectorAll<HTMLInputElement>(
        "input[data-keep]",
      )) {
        const value = kept.get(input.dataset.keep ?? "");
        if (value !== undefined) input.value = value;
        if (focused && input.dataset.keep === focused) input.focus({ preventScroll: true });
      }
    }
    if (sheet.kind === "pet") this.#updatePetValues(sheet.id);
  }

  #click(event: MouseEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const sheet = this.#sheet;
    // Panels in their own chunks (shop, settings, friends) handle their own buttons first.
    if (sheet && isPanel(sheet)) {
      const panel = this.#panels.get(sheet.kind);
      if (panel?.click(target)) {
        this.#refresh(true);
        return;
      }
    }
    if (action === "tip-ok") {
      this.#el.tip.hidden = true;
    } else if (action === "tool") {
      const tool = target.dataset.tool as Tool;
      this.#actions.selectTool(this.#tool === tool ? null : tool);
    } else if (action === "pets") {
      this.#toggleSheet({ kind: "pets" });
    } else if (action === "shop") {
      if (this.#sheet?.kind === "shop") this.#closeSheet();
      else void this.#openPanel("shop");
    } else if (action === "settings") {
      if (this.#sheet?.kind === "settings") this.#closeSheet();
      else void this.#openPanel("settings");
    } else if (action === "friends") {
      if (this.#sheet?.kind === "friends") this.#closeSheet();
      else void this.#openPanel("friends");
    } else if (action === "home") {
      this.#closeSheet();
      this.#actions.goHome();
    } else if (action === "pet" && target.dataset.id) {
      this.#openSheet({ kind: "pet", id: target.dataset.id });
    } else if (action === "close") {
      this.#closeSheet();
    } else if (action === "back") {
      this.#openSheet({ kind: "pets" });
    } else if (action === "rename" && sheet?.kind === "pet") {
      sheet.renaming = !sheet.renaming;
      sheet.error = "";
      this.#refresh(true);
      this.#el.sheetBody.querySelector<HTMLInputElement>("input[name=name]")?.focus();
    } else if (action === "water" && this.#habitat) {
      const result = this.#world.changeWater(this.#habitat.id);
      if (!result.ok) this.toast(FAIL_TEXT[result.reason]);
      else {
        cue("water");
        this.toast(TEXT.waterChanged);
        this.#actions.changed();
      }
    } else if (action === "take-out" && sheet?.kind === "pet") {
      const result = this.#world.takeOut(sheet.id);
      const animal = this.#world.animal(sheet.id);
      if (!result.ok) this.toast(FAIL_TEXT[result.reason]);
      else if (animal) {
        this.toast(
          result.value === "walk" ? TEXT.walkStarted(animal.name) : TEXT.outStarted(animal.name),
        );
        this.#actions.changed();
      }
      this.#refresh(true);
    } else if (action === "wipe-eyes" && sheet?.kind === "pet") {
      const animal = this.#world.animal(sheet.id);
      const before = animal?.need("eyes")?.value ?? 1;
      const result = this.#world.wipeEyes(sheet.id);
      if (!result.ok) this.toast(FAIL_TEXT[result.reason]);
      else if (animal && before >= 0.999) this.toast(TEXT.eyesFine(animal.name));
      else if (animal) {
        cue("brush");
        if (result.value >= 0.999) this.toast(TEXT.eyesWiped(animal.name));
        this.#actions.changed();
      }
    } else if (action === "play-as" && sheet?.kind === "pet") {
      this.#closeSheet();
      this.#actions.control(sheet.id);
    } else if (action === "change-look" && sheet?.kind === "pet") {
      this.#actions.customize(sheet.id);
    } else if (action === "medicine" && sheet?.kind === "pet") {
      const result = this.#world.giveMedicine(sheet.id);
      if (!result.ok) this.toast(FAIL_TEXT[result.reason]);
      else this.#actions.changed();
      this.#refresh(true);
    } else if (action === "add-kind" && sheet?.kind === "add") {
      const kind = target.dataset.kind as HabitatKind;
      this.#closeSheet();
      this.#actions.addHabitat(kind, sheet.cell);
    }
  }

  /** Sliders in a panel: passed on as they move, without redrawing the sheet. */
  #input(event: Event, done: boolean): void {
    const target = event.target;
    const sheet = this.#sheet;
    if (!(target instanceof HTMLInputElement) || target.type !== "range") return;
    if (sheet && isPanel(sheet)) this.#panels.get(sheet.kind)?.input?.(target, done);
  }

  #submit(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const sheet = this.#sheet;
    if (sheet && isPanel(sheet)) {
      this.#panels.get(sheet.kind)?.submit?.(form);
      this.#refresh(true);
      return;
    }
    if (sheet?.kind === "pet" && form.dataset.form === "rename") {
      const input = form.elements.namedItem("name") as HTMLInputElement | null;
      const check = checkName(input?.value ?? "");
      if (!check.ok) {
        sheet.error = NAME_TEXT[check.reason];
      } else {
        const result = this.#world.renamePet(sheet.id, check.name);
        if (result.ok) {
          sheet.renaming = false;
          sheet.error = "";
          this.#actions.changed();
        } else {
          sheet.error = FAIL_TEXT[result.reason];
        }
      }
      this.#refresh(true);
    }
  }

  #key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || this.#controlling) return;
    const inHabitat = this.#habitat !== null;
    if (event.key === "1" && inHabitat) {
      this.#actions.selectTool(this.#tool === "feed" ? null : "feed");
    } else if (event.key === "2" && inHabitat) {
      this.#actions.selectTool(this.#tool === "clean" ? null : "clean");
    } else if (event.key === "3" && inHabitat) {
      this.#actions.selectTool(this.#tool === "build" ? null : "build");
    } else if (event.key === "4" && inHabitat && this.#habitat instanceof Tank) {
      this.#el.root.querySelector<HTMLElement>(".water-button")?.click();
    } else if (event.key === "4" && inHabitat && this.#canBrush()) {
      this.#actions.selectTool(this.#tool === "brush" ? null : "brush");
    } else if (event.key === "Escape") {
      if (this.#sheet) this.#closeSheet();
      else if (this.#tool) this.#actions.selectTool(null);
      else if (inHabitat) this.#actions.goHome();
    }
  }

  /** Online features can be reached (the Friends button shows) or not. */
  setOnline(available: boolean): void {
    this.#el.friends.hidden = !available;
    if (!available && this.#sheet?.kind === "friends") this.#closeSheet();
  }

  /** How many things wait for the player online (offers, friend requests), on the Friends button. */
  setBadge(count: number): void {
    const value = count > 0 ? String(count) : "";
    if (this.#el.friends.dataset.badge !== value) this.#el.friends.dataset.badge = value;
  }

  /** Opens the friends sheet (its panel decides which view). */
  async openFriends(): Promise<void> {
    await this.#openPanel("friends");
  }

  async #openPanel(kind: PanelKind): Promise<void> {
    if (!this.#panels.has(kind)) this.#panels.set(kind, await this.#actions.loadPanel(kind));
    this.#panels.get(kind)?.opened?.();
    this.#openSheet({ kind });
  }

  #toggleSheet(sheet: Sheet): void {
    if (this.#sheet?.kind === sheet.kind) this.#closeSheet();
    else this.#openSheet(sheet);
  }

  #openSheet(sheet: Sheet): void {
    // One panel at a time: Build's sits in the same place.
    if (this.#tool === "build") this.#actions.selectTool(null);
    this.#sheet = sheet;
    this.#el.sheet.hidden = false;
    this.#el.scrim.hidden = false;
    this.#el.sheet.dataset.kind = sheet.kind;
    const compact = isCompact();
    const page = isPanel(sheet);
    // A sheet and a page cover the game; a side panel sits next to it.
    const covers = compact || page;
    this.#el.sheet.dataset.page = String(page);
    this.#el.sheet.setAttribute("aria-modal", String(covers));
    document.body.classList.add("sheet-open");
    document.body.classList.toggle("page-open", page);
    document.body.classList.toggle("panel-open", !covers);
    if (covers && !this.#inHistory) {
      history.pushState({ sheet: true }, "");
      this.#inHistory = true;
    }
    const labels: Record<Sheet["kind"], string> = {
      pets: TEXT.pets,
      pet: TEXT.pets,
      shop: TEXT.shop,
      settings: TEXT.settings,
      friends: ONLINE_TEXT.friends,
      add: TEXT.addHabitat,
    };
    this.#el.sheet.setAttribute("aria-label", labels[sheet.kind]);
    for (const button of this.#el.root.querySelectorAll<HTMLElement>(
      "[data-action=shop],[data-action=pets],[data-action=friends]",
    )) {
      button.setAttribute("aria-expanded", String(button.dataset.action === sheet.kind));
    }
    this.#refresh(true);
    this.#el.sheet.scrollTop = 0;
    // Focus moves into the sheet, and back to what opened it when it closes.
    const active = document.activeElement;
    if (active instanceof HTMLElement && !this.#el.sheet.contains(active)) this.#opener = active;
    this.#el.sheet.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    // Nothing under a sheet or a page takes focus.
    this.#el.top.inert = covers;
    this.#el.bar.inert = covers;
    this.#actions.opened(sheet.kind);
  }

  /** Closes any open sheet. */
  closeSheet(): void {
    this.#closeSheet();
  }

  #closeSheet(byBack = false): void {
    const was = this.#sheet;
    if (!was) return;
    this.#sheet = null;
    this.#sheetKey = "";
    this.#el.sheet.hidden = true;
    this.#el.scrim.hidden = true;
    this.#el.top.inert = false;
    this.#el.bar.inert = false;
    document.body.classList.remove("sheet-open", "page-open", "panel-open");
    if (this.#inHistory) {
      this.#inHistory = false;
      if (!byBack) {
        this.#ownBack = true;
        history.back();
      }
    }
    for (const button of this.#el.root.querySelectorAll<HTMLElement>("[aria-expanded]")) {
      button.setAttribute("aria-expanded", "false");
    }
    this.#actions.opened("none");
    const opener = this.#opener;
    this.#opener = null;
    if (opener?.isConnected && this.#el.sheet.contains(document.activeElement)) {
      opener.focus({ preventScroll: true });
    }
  }

  /** Changes when a sheet's structure needs redrawing (values update in place). */
  #sheetSignature(sheet: Sheet): string {
    if (isPanel(sheet)) {
      return this.#panels.get(sheet.kind)?.signature() ?? "";
    }
    if (sheet.kind === "add") return `add:${sheet.cell.q},${sheet.cell.r}`;
    const habitat = this.#habitat;
    if (sheet.kind === "pets") {
      return (habitat?.animals ?? [])
        .map((a) => `${a.id}:${a.name}:${a.state}:${a.signNeed}:${a.signLevel}:${a.isBaby}`)
        .join("|");
    }
    const animal = this.#world.animal(sheet.id);
    return `${sheet.id}:${animal?.away}:${animal?.name}:${animal?.state}:${animal?.needs.length}:${animal?.isBaby}:${animal?.medicine && animal.medicine > 0}:${sheet.renaming}:${sheet.error}:${this.#world.inventory.count("medicine")}`;
  }

  #renderSheet(sheet: Sheet): string {
    const close = `<button type="button" class="icon-button" data-action="close" aria-label="${TEXT.close}">${icon("x")}</button>`;
    if (isPanel(sheet)) {
      return this.#panels.get(sheet.kind)?.render() ?? close;
    }
    if (sheet.kind === "add") {
      const kinds = (Object.keys(HABITAT_KIND_TEXT) as HabitatKind[])
        .map(
          (
            kind,
          ) => `<li><button type="button" class="card" data-action="add-kind" data-kind="${kind}">
            <span class="card-icon">${icon(HABITAT_ICON[kind])}</span>
            <span class="card-text"><strong>${HABITAT_KIND_TEXT[kind].name}</strong><small>${HABITAT_KIND_TEXT[kind].about}</small></span>
            ${icon("plus")}</button></li>`,
        )
        .join("");
      return `<div class="sheet-head"><h2>${TEXT.addHabitat}<small>${TEXT.addHabitatHint}</small></h2>${close}</div><ul class="cards">${kinds}</ul>`;
    }
    const habitat = this.#habitat;
    if (sheet.kind === "pets") {
      const rows = (habitat?.animals ?? [])
        .map((animal) => {
          const word = animal.state === "dead" ? TEXT.inMemory : signWord(animal);
          const baby = animal.isBaby ? ` · ${BABY_WORD[animal.breed.kind]}` : "";
          return `<li><button type="button" class="card attention-${animal.signLevel}" data-action="pet" data-id="${animal.id}">
            <span class="card-icon">${icon(animal.isBaby ? "baby" : KIND_ICON[animal.breed.kind])}</span>
            <span class="card-text"><strong>${escape(animal.name)}</strong><small>${escape(animal.breed.name + baby)}</small></span>
            ${chip(animal.signLevel, stateIcon(animal), word)}</button></li>`;
        })
        .join("");
      return `<div class="sheet-head"><h2>${TEXT.pets} · ${escape(habitat?.name ?? "")}</h2>${close}</div><ul class="cards">${rows || `<li>${TEXT.noPets}</li>`}</ul>`;
    }
    const animal = this.#world.animal(sheet.id);
    if (!animal) return close;
    const back = `<button type="button" class="icon-button" data-action="back" aria-label="${TEXT.back}">${icon("chevronLeft")}</button>`;
    const needs = animal.needs
      .map(
        (need) => `<li class="need" data-need="${need.id}">
          ${icon(NEED_ICON[need.id])}<span class="need-name">${NEED_NAME[need.id]}</span>
          <span class="need-status"></span>
          <span class="meter" aria-hidden="true"><span class="fill"></span></span></li>`,
      )
      .join("");
    const memorial =
      animal.state === "dead"
        ? `<p class="memorial">${escape(TEXT.memorial(animal.name, animal.cause ? causeText(animal) : ""))}</p>`
        : "";
    const care = animal.breed.care.map((line) => `<li>${escape(line)}</li>`).join("");
    const rename = sheet.renaming
      ? `<form class="rename" data-form="rename" novalidate>
          <input name="name" data-keep="rename" autocomplete="off" maxlength="24" enterkeyhint="done" value="${escape(animal.name)}" aria-label="${TEXT.name}" />
          <button type="submit" class="primary small">${TEXT.save}</button>
        </form><p class="field-note">${sheet.error ? `<strong class="error">${escape(sheet.error)}</strong>` : TEXT.nameHint}</p>`
      : "";
    const sick = animal.state === "sick" || animal.state === "dying";
    const medicine = sick
      ? animal.medicine > 0
        ? `<p class="field-note">${icon("pill")} ${TEXT.medicineWorking}</p>`
        : `<button type="button" class="primary" data-action="medicine">${icon("pill")}<span>${TEXT.giveMedicine} (${this.#world.inventory.count("medicine")})</span></button>`
      : "";
    const growing = animal.isBaby
      ? `<div class="health"><span>${icon("baby")} ${TEXT.growingUp}</span><span class="meter" aria-hidden="true"><span class="fill" data-bind="growth"></span></span><span data-bind="growthText"></span></div>`
      : "";
    const sexIcon = animal.sex === "female" ? "venus" : "mars";
    const alive = animal.state !== "dead";
    const out = animal.need("outing") ? TEXT.letOut : animal.need("exercise") ? TEXT.walk : "";
    const outing =
      alive && out
        ? animal.away
          ? `<p class="field-note" data-bind="away"></p>`
          : `<button type="button" class="secondary" data-action="take-out">${icon(animal.need("outing") ? "doorOpen" : "footprints")}<span>${out}</span></button>`
        : "";
    // Flat-faced breeds: a gentle wipe of the eyes with a damp cloth, daily.
    const eyes =
      alive && !animal.away && animal.need("eyes")
        ? `<button type="button" class="secondary" data-action="wipe-eyes">${icon("eye")}<span>${TEXT.wipeEyes}</span></button>`
        : "";
    const play =
      alive && !animal.away
        ? `<button type="button" class="secondary" data-action="play-as">${icon("gamepad")}<span>${escape(TEXT.playAs(animal.name))}</span></button>`
        : "";
    const look =
      alive && !animal.away
        ? `<button type="button" class="secondary" data-action="change-look">${icon("palette")}<span>${TEXT.changeLook}</span></button>`
        : "";
    const water = habitat instanceof Tank ? `<p class="about" data-bind="water"></p>` : "";
    return `<div class="sheet-head">${back}<h2>${escape(animal.name)}<small>${escape(animal.breed.fullName ?? animal.breed.name)}</small></h2>
        <button type="button" class="icon-button" data-action="rename" aria-label="${TEXT.rename}">${icon("pencil")}</button>${close}</div>
      ${rename}
      <div class="status" data-bind="status"></div>
      <div class="health"><span>${TEXT.health}</span><span class="meter" aria-hidden="true"><span class="fill" data-bind="health"></span></span><span data-bind="healthText"></span></div>
      ${growing}
      ${medicine}
      <div class="pet-actions">${eyes}${outing}${play}${look}</div>
      ${memorial}
      <h3>${TEXT.needs}</h3><ul class="needs">${needs}</ul>
      <h3>${TEXT.about}</h3>
      <p class="about">${icon(sexIcon)} ${animal.sex === "female" ? TEXT.female : TEXT.male} · ${TEXT.personality}: ${animal.personality} · ${TEXT.age}: <span data-bind="age"></span>${animal.isBaby ? ` (${BABY_WORD[animal.breed.kind]})` : ""} · ${escape(habitat ? habitatSize(habitat) : "")}</p>
      ${water}
      <h3>${TEXT.careGuide}</h3><ul class="care">${care}</ul>
      <p class="about">${escape(animal.breed.food.name)}: ${TEXT.owned} ${this.#world.inventory.count(FOODS[animal.breed.kind].id)}</p>`;
  }

  /** Updates a pet's info values in place (no redraw, so scrolling isn't lost). */
  #updatePetValues(id: string): void {
    const animal = this.#world.animal(id);
    const body = this.#el.sheetBody;
    if (!animal) return;
    const status = body.querySelector<HTMLElement>('[data-bind="status"]');
    if (status) {
      const word =
        animal.state === "unhappy" && animal.signNeed
          ? `${STATE_NAME.unhappy}: ${signWord(animal).toLowerCase()}`
          : STATE_NAME[animal.state];
      const healthy = animal.state === "healthy";
      const html = chip(
        healthy ? 0 : animal.signLevel,
        healthy ? "heart" : stateIcon(animal),
        word,
      );
      if (status.innerHTML !== html) status.innerHTML = html;
    }
    const health = body.querySelector<HTMLElement>('[data-bind="health"]');
    if (health) {
      health.style.width = `${(animal.health * 100).toFixed(1)}%`;
      health.dataset.level = animal.health < 0.25 ? "3" : animal.health < 0.6 ? "2" : "0";
    }
    const healthText = body.querySelector<HTMLElement>('[data-bind="healthText"]');
    if (healthText) healthText.textContent = `${Math.round(animal.health * 100)}%`;
    const growth = body.querySelector<HTMLElement>('[data-bind="growth"]');
    if (growth) growth.style.width = `${(animal.growth * 100).toFixed(1)}%`;
    const growthText = body.querySelector<HTMLElement>('[data-bind="growthText"]');
    if (growthText) growthText.textContent = `${Math.floor(animal.growth * 100)}%`;
    const away = body.querySelector<HTMLElement>('[data-bind="away"]');
    if (away && animal.away) {
      away.textContent = TEXT.out(
        animal.away === "walk" ? TEXT.onWalk : TEXT.outOfCage,
        Math.ceil(animal.awayLeft),
      );
    }
    const water = body.querySelector<HTMLElement>('[data-bind="water"]');
    const tank = animal.habitat;
    if (water && tank instanceof Tank) {
      const t = tank.test;
      const ppm = (v: number) => v.toFixed(v < 10 ? 2 : 0);
      const text = `${TEXT.waterTest(ppm(t.ammonia), ppm(t.nitrite), ppm(t.nitrate))} ${tank.waterQuality < 0.8 ? TEXT.waterHigh : TEXT.waterSafe}.`;
      if (water.textContent !== text) water.textContent = text;
    }
    const age = body.querySelector<HTMLElement>('[data-bind="age"]');
    if (age) age.textContent = ageText(animal.age);
    for (const need of animal.needs) {
      const row = body.querySelector<HTMLElement>(`[data-need="${need.id}"]`);
      if (!row) continue;
      const word = needStatus(need);
      const statusEl = row.querySelector<HTMLElement>(".need-status");
      if (statusEl && statusEl.textContent !== word) statusEl.textContent = word;
      row.dataset.level =
        need.level === "harm"
          ? need.severity > 0.5
            ? "3"
            : "2"
          : need.level === "notice"
            ? "1"
            : "0";
      const fill = row.querySelector<HTMLElement>(".fill");
      if (fill)
        fill.style.width = `${Math.min(100, (need.value / Math.max(1, need.high)) * 100).toFixed(1)}%`;
    }
  }
}

/** Names a control by what it does, so the same one can be found again after a redraw. */
function focusKeyOf(element: HTMLElement): string {
  const d = element.dataset;
  return [
    element.tagName,
    d.action ?? "",
    d.value ?? "",
    d.id ?? "",
    d.item ?? "",
    d.kind ?? "",
    d.breed ?? "",
    element.getAttribute("name") ?? "",
  ].join("|");
}
