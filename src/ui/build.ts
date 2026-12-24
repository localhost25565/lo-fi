import { dragToClose } from "./dragClose.ts";
import { ITEMS, itemsFor } from "../content/items/index.ts";
import { surfacesFor } from "../content/surfaces/index.ts";
import type { PointerTool } from "../input/cameraGestures.ts";
import type { HabitatView } from "../render/views/habitatView.ts";
import type { Item } from "../sim/build/item.ts";
import { GRID_CELL, findSpot } from "../sim/build/placement.ts";
import { SURFACE_SLOTS } from "../sim/build/surface.ts";
import type { Habitat } from "../sim/habitats/habitat.ts";
import { type World, itemKey } from "../sim/world.ts";
import { icon } from "./icons.ts";
import { escape } from "./panel.ts";
import { FAIL_TEXT, TEXT, USE_TEXT } from "../text/ui.ts";

/** Upright phones and tablets: the tray docks to the bottom edge (style.css uses the same test). */
const isUpright = () =>
  matchMedia("(max-width: 759px), (max-width: 959px) and (min-height: 521px)").matches;

export type BuildHost = {
  world: World;
  view(): HabitatView | null;
  /** Where a screen point lands at a height in the habitat on screen (meters). */
  pick(x: number, y: number, height: number, out: { x: number; z: number }): boolean;
  /** The item under a screen point, if any. */
  pickItem(x: number, y: number): Item | null;
  toast(message: string): void;
  /** The layout changed: save. */
  changed(): void;
  /** The player tapped Done. */
  close(): void;
};

/** Labels for surface slots. */
const SLOT_NAME = TEXT.surfaceSlot;

/** Snapped angle steps when turning: grid items a quarter turn, free items an eighth. */
const QUARTER = Math.PI / 2;

/**
 * Build mode (its own chunk, loaded the first time Build is picked): a tray of
 * the player's things to place, the surfaces to choose, and the selected
 * item's actions (turn, put away). Drag an item to move it; it snaps to the
 * grid and turns coral where it can't go. Every change goes through the
 * world's own actions, so the placement rules are the simulation's.
 */
export class BuildMode {
  #host: BuildHost;
  #tray: HTMLElement;
  #selected: Item | null = null;
  #dragging = false;
  #grab = { x: 0, z: 0 };
  #point = { x: 0, z: 0 };
  #key = "";
  #problem = "";
  readonly tool: PointerTool;

  constructor(parent: HTMLElement, host: BuildHost) {
    this.#host = host;
    this.#tray = document.createElement("section");
    this.#tray.className = "build-tray";
    this.#tray.setAttribute("aria-label", TEXT.build);
    this.#tray.hidden = true;
    parent.append(this.#tray);
    dragToClose(this.#tray, ".build-head", isUpright, () => this.#host.close());
    this.#tray.addEventListener("click", (event) => this.#click(event));
    window.addEventListener("keydown", (event) => this.#keydown(event));
    this.tool = {
      tap: (x, y) => this.#tap(x, y),
      dragStart: (x, y) => this.#dragStart(x, y),
      drag: (x, y) => this.#drag(x, y),
      dragEnd: () => this.#dragEnd(),
    };
  }

  get habitat(): Habitat | null {
    return this.#host.view()?.habitat ?? null;
  }

  get selected(): Item | null {
    return this.#selected;
  }

  get isOpen(): boolean {
    return !this.#tray.hidden;
  }

  open(): void {
    if (this.isOpen) return;
    this.#tray.hidden = false;
    document.body.classList.add("panel-open");
    this.#render(true);
  }

  close(): void {
    // Already closed (a side panel may have taken its place): leave the bars alone.
    if (this.isOpen) document.body.classList.remove("panel-open");
    this.#tray.hidden = true;
    this.#select(null);
  }

  /** Places one of the player's things at a free spot near the middle, and selects it. */
  place(itemId: string): boolean {
    const habitat = this.habitat;
    const data = ITEMS[itemId];
    if (!habitat || !data) return false;
    const spot = findSpot(habitat.room, habitat.layout.items, data, 0, habitat.spec.depth * 0.15);
    if (!spot) {
      this.#host.toast(FAIL_TEXT.full);
      return false;
    }
    const world = this.#host.world;
    const result = world.placeItem(habitat.id, itemId, spot.x, spot.z, spot.turn);
    if (!result.ok) {
      this.#host.toast(FAIL_TEXT[result.reason]);
      return false;
    }
    this.#select(result.value);
    this.#host.changed();
    this.#host.toast(TEXT.placeHint);
    return true;
  }

  /** Keeps the tray in step with what's owned and selected (call a few times a second). */
  update(): void {
    if (!this.#tray.hidden) this.#render(false);
    if (this.#selected && !this.habitat?.layout.items.includes(this.#selected)) this.#select(null);
  }

  dispose(): void {
    this.#tray.remove();
  }

  #select(item: Item | null): void {
    this.#selected = item;
    this.#problem = "";
    this.#host.view()?.showSelection(item, true);
    this.#render(true);
  }

  #tap(x: number, y: number): void {
    this.#select(this.#host.pickItem(x, y));
  }

  #dragStart(x: number, y: number): boolean {
    const item = this.#host.pickItem(x, y);
    if (!item) return false;
    if (item !== this.#selected) this.#select(item);
    if (!this.#host.pick(x, y, this.#height(item), this.#point)) return false;
    this.#grab.x = item.x - this.#point.x;
    this.#grab.z = item.z - this.#point.z;
    this.#dragging = true;
    return true;
  }

  #drag(x: number, y: number): void {
    const item = this.#selected;
    const habitat = this.habitat;
    if (!this.#dragging || !item || !habitat) return;
    if (!this.#host.pick(x, y, this.#height(item), this.#point)) return;
    const result = this.#host.world.moveItem(
      habitat.id,
      item.id,
      this.#point.x + this.#grab.x,
      this.#point.z + this.#grab.z,
      item.turn,
    );
    this.#problem = result.ok ? "" : FAIL_TEXT[result.reason];
    this.#host.view()?.showSelection(item, result.ok);
    this.#render(false);
  }

  #dragEnd(): void {
    if (!this.#dragging) return;
    this.#dragging = false;
    this.#problem = "";
    this.#host.view()?.showSelection(this.#selected, true);
    this.#host.changed();
    this.#render(false);
  }

  /**
   * The keyboard: arrows move the selected item a grid cell (a small step for
   * free items), R turns it, Delete puts it away.
   */
  #keydown(event: KeyboardEvent): void {
    const item = this.#selected;
    const habitat = this.habitat;
    if (!this.isOpen || !item || !habitat) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select")) return;
    const step =
      item.data.placement === "grid" ? GRID_CELL[habitat.kind] : GRID_CELL[habitat.kind] / 2;
    let dx = 0;
    let dz = 0;
    if (event.key === "ArrowLeft") dx = -step;
    else if (event.key === "ArrowRight") dx = step;
    else if (event.key === "ArrowUp") dz = -step;
    else if (event.key === "ArrowDown") dz = step;
    else if (event.key === "r" || event.key === "R") {
      this.#tray.querySelector<HTMLElement>("[data-build=turn]")?.click();
      event.preventDefault();
      return;
    } else if (event.key === "Delete" || event.key === "Backspace") {
      this.#tray.querySelector<HTMLElement>("[data-build=store]")?.click();
      event.preventDefault();
      return;
    } else return;
    event.preventDefault();
    const result = this.#host.world.moveItem(
      habitat.id,
      item.id,
      item.x + dx,
      item.z + dz,
      item.turn,
    );
    this.#problem = result.ok ? "" : FAIL_TEXT[result.reason];
    this.#host.view()?.showSelection(item, true);
    if (result.ok) this.#host.changed();
    this.#render(false);
  }

  /** Items are dragged at the height they sit (perches and hanging toys up in the cage). */
  #height(item: Item): number {
    return this.habitat?.itemY(item) ?? 0;
  }

  #click(event: MouseEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-build]");
    const habitat = this.habitat;
    if (!target || !habitat) return;
    const world = this.#host.world;
    const item = this.#selected;
    switch (target.dataset.build) {
      case "place":
        this.place(target.dataset.item ?? "");
        break;
      case "select": {
        const placed = habitat.layout.items.find((i) => i.id === target.dataset.id);
        if (placed) this.#select(placed);
        // Keep the keyboard in the tray, on the selected item's actions.
        this.#render(true);
        this.#tray.querySelector<HTMLElement>("[data-build=turn]")?.focus();
        return;
      }
      case "turn": {
        if (!item) break;
        const step = item.data.placement === "grid" ? QUARTER : QUARTER / 2;
        const result = world.moveItem(habitat.id, item.id, item.x, item.z, item.turn + step);
        if (result.ok) {
          this.#host.view()?.showSelection(item, true);
          this.#host.changed();
        } else {
          this.#host.toast(FAIL_TEXT[result.reason]);
        }
        break;
      }
      case "store": {
        if (!item) break;
        const result = world.storeItem(habitat.id, item.id);
        if (result.ok) {
          this.#host.toast(TEXT.stored(item.data.name));
          this.#select(null);
          this.#host.changed();
        }
        break;
      }
      case "deselect":
        this.#select(null);
        break;
      case "surface": {
        const id = target.dataset.surface ?? "";
        if (!world.ownsSurface(id)) {
          const bought = world.buySurface(id);
          if (!bought.ok) {
            this.#host.toast(FAIL_TEXT[bought.reason]);
            break;
          }
        }
        const result = world.setSurface(habitat.id, id);
        if (result.ok) this.#host.changed();
        else this.#host.toast(FAIL_TEXT[result.reason]);
        break;
      }
      case "done":
        this.#host.close();
        break;
    }
    this.#render(true);
  }

  #render(force: boolean): void {
    const habitat = this.habitat;
    if (!habitat) return;
    const world = this.#host.world;
    const item = this.#selected;
    const owned = itemsFor(habitat.kind).filter((d) => world.inventory.count(itemKey(d.id)) > 0);
    const surfaceKey = SURFACE_SLOTS[habitat.kind].map((slot) => habitat.surface(slot).id);
    const key = `${item?.id}:${item?.turn}:${this.#problem}:${world.wallet.coins}:${owned.map((d) => `${d.id}${world.inventory.count(itemKey(d.id))}`).join()}:${surfaceKey.join()}:${habitat.layout.items.length}`;
    if (!force && key === this.#key) return;
    this.#key = key;
    const done = `<button type="button" class="primary small" data-build="done">${TEXT.done}</button>`;
    if (item) {
      const uses = [...new Set((item.data.offers ?? []).map((o) => USE_TEXT[o.action]))];
      this.#tray.innerHTML = `<div class="build-head"><h2>${escape(item.data.name)}<small>${escape(this.#problem || (uses.length ? `${TEXT.offers}: ${uses.join(", ").toLowerCase()}` : TEXT.placeHint))}</small></h2>${done}</div>
        <div class="build-actions">
          <button type="button" data-build="turn">${icon("rotateCw")}<span>${TEXT.rotate}</span></button>
          <button type="button" data-build="store">${icon("archive")}<span>${TEXT.store}</span></button>
          <button type="button" data-build="deselect">${icon("check")}<span>${TEXT.done}</span></button>
        </div>
        <p class="field-note build-keys">${TEXT.buildKeys}</p>`;
      return;
    }
    const things = owned
      .map(
        (
          data,
        ) => `<li><button type="button" class="thing" data-build="place" data-item="${data.id}">
          <strong>${escape(data.name)}</strong><small>× ${world.inventory.count(itemKey(data.id))}</small></button></li>`,
      )
      .join("");
    const surfaces = SURFACE_SLOTS[habitat.kind]
      .map((slot) => {
        const current = habitat.surface(slot).id;
        const chips = surfacesFor(habitat.kind, slot)
          .map((surface) => {
            const have = world.ownsSurface(surface.id);
            const label = have ? "" : ` · ${surface.price}`;
            return `<button type="button" class="surface-chip" data-build="surface" data-surface="${surface.id}" aria-pressed="${surface.id === current}">${escape(surface.name)}${label ? `<small>${icon("banknote")}${surface.price}</small>` : ""}</button>`;
          })
          .join("");
        return `<div class="build-row"><span class="build-label">${SLOT_NAME[slot]}</span><div class="surface-chips">${chips}</div></div>`;
      })
      .join("");
    // Everything placed here, as buttons: selecting works without a pointer too.
    const placed = habitat.layout.items
      .map(
        (placedItem) =>
          `<li><button type="button" class="thing" data-build="select" data-id="${escape(placedItem.id)}"><strong>${escape(placedItem.data.name)}</strong></button></li>`,
      )
      .join("");
    this.#tray.innerHTML = `<div class="build-head"><h2>${TEXT.yourThings}<small>${TEXT.buildHint}</small></h2>${done}</div>
      ${things ? `<ul class="things">${things}</ul>` : `<p class="field-note">${TEXT.noThings}</p>`}
      ${placed ? `<div class="build-row"><span class="build-label">${TEXT.placedHere}</span><ul class="things">${placed}</ul></div>` : ""}
      ${surfaces}`;
  }
}
