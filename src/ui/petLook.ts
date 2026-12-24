import { PET_OPTIONS } from "../content/animals/index.ts";
import type { PetSlot, PetSlotSpec, SlotGroup } from "../content/animals/options.ts";
import { PET_POSES, PetStage } from "../render/views/petStage.ts";
import type { Animal } from "../sim/entities/animal.ts";
import {
  type PetLook,
  cleanPetLook,
  petSlots,
  samePetLook,
  varietyLook,
} from "../sim/entities/petLook.ts";
import type { LookPart } from "../sim/player.ts";
import { LAUNCH_TEXT, PET_LOOK_TEXT } from "../text/ui.ts";
import type { LaunchHost } from "./firstLaunch.ts";
import { icon } from "./icons.ts";
import { colorSwatches, presetButton, styleChips } from "./lookChoices.ts";
import { escape } from "./panel.ts";

const T = PET_LOOK_TEXT;

/**
 * A pet's customization screen, opened from its panel: the pet on a turntable,
 * its breed's real varieties to start from, and its coat, markings, eyes and
 * what it wears to choose one by one. Works like the character screen
 * (firstLaunch.ts) and shares its styles. Lives in its own chunk, loaded only
 * when needed.
 */
export class PetLookScreen {
  #host: LaunchHost;
  #root: HTMLElement;
  #pet: Animal;
  #look: PetLook;
  #slots: [PetSlot, PetSlotSpec][];
  #groups: SlotGroup[];
  #group: SlotGroup;
  #stage: PetStage | null = null;
  #open = true;
  #resolve: ((look: PetLook | null) => void) | null = null;

  constructor(host: LaunchHost, pet: Animal, parent: HTMLElement = document.body) {
    this.#host = host;
    this.#pet = pet;
    this.#look = cleanPetLook(pet.breed.id, pet.look);
    this.#slots = petSlots(pet.breed.id);
    this.#groups = [...new Set(this.#slots.map(([, spec]) => spec.group))];
    this.#group = this.#groups[0] ?? "coat";
    this.#root = document.createElement("div");
    this.#root.className = "launch";
    this.#root.dataset.screen = "look";
    this.#root.addEventListener("click", (event) => this.#click(event));
    this.#root.addEventListener("keydown", (event) => this.#key(event));
    parent.append(this.#root);
  }

  /** Shows the screen. Resolves with the new look, or null if cancelled. */
  edit(): Promise<PetLook | null> {
    this.#render(true);
    this.#root.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    void PetStage.create(this.#pet, this.#look, this.#host.quality).then((stage) => {
      if (!this.#open) return stage.dispose();
      this.#stage = stage;
      // Something may have been picked while it loaded.
      stage.setLook(this.#look);
      this.#host.showStage(stage);
    });
    return new Promise((resolve) => {
      this.#resolve = resolve;
    });
  }

  /** The pet's stage, once it's there (main animates it). */
  get stage(): PetStage | null {
    return this.#stage;
  }

  #finish(look: PetLook | null): void {
    this.#open = false;
    this.#host.showStage(null);
    this.#stage?.dispose();
    this.#stage = null;
    this.#root.remove();
    this.#resolve?.(look);
  }

  /** Draws the screen; `enter` plays its entrance. */
  #render(enter = false): void {
    const breedId = this.#pet.breed.id;
    const presets = (PET_OPTIONS[breedId]?.varieties ?? [])
      .map((variety, i) => {
        const look = varietyLook(breedId, variety, this.#look);
        const colors = Object.values(variety.look);
        // Four squares: its first colors, going round again if it has fewer.
        const four = [0, 1, 2, 3].map((n) => colors[n % colors.length] ?? "");
        return presetButton(i, variety.name, four, samePetLook(look, this.#look));
      })
      .join("");
    const tabs = this.#groups
      .map(
        (group) =>
          `<button type="button" role="tab" data-action="group" data-group="${group}" aria-selected="${group === this.#group}">${T.groups[group]}</button>`,
      )
      .join("");
    const slots = this.#slots.filter(([, spec]) => spec.group === this.#group);
    const panel = slots.map(([id, spec]) => this.#slot(id, spec, slots.length > 1)).join("");
    this.#root.innerHTML = `<button type="button" class="pose-button" data-action="pose" aria-label="${LAUNCH_TEXT.changePose}">${icon("pawPrint")}<span>${LAUNCH_TEXT.changePose}</span></button>
      <p class="visually-hidden" data-pose-status aria-live="polite"></p>
      <div class="launch-card${enter ? " entering" : ""}" role="region" aria-labelledby="launch-title">
      <h1 id="launch-title">${escape(T.title(this.#pet.name))}</h1>
      <p class="launch-note">${T.note}</p>
      <h3>${T.varieties}</h3><div class="presets varieties">${presets}</div>
      ${this.#groups.length > 1 ? `<div class="segmented slot-tabs" role="tablist">${tabs}</div>` : ""}
      <div class="slot-panel" role="tabpanel">${panel}</div>
      <div class="launch-footer launch-actions"><button type="button" class="secondary" data-action="cancel">${LAUNCH_TEXT.cancel}</button><button type="button" class="primary" data-action="save" data-autofocus>${LAUNCH_TEXT.save}</button></div></div>`;
  }

  /** One thing to change: a row with its name beside its colors, or styles and colors one above the other. */
  #slot(id: PetSlot, spec: PetSlotSpec, named: boolean): string {
    const part = this.#look[id] as LookPart;
    const none = spec.styles.find((style) => style.id === "none");
    const worn = part.style !== "none";
    if (spec.styles.length > 2) {
      const colors = worn
        ? `<h3>${LAUNCH_TEXT.color}</h3>${colorSwatches(spec.colors, part.color, { slot: id })}`
        : "";
      const safety = spec.worn
        ? `<p class="field-note">${icon("heart")} ${escape(spec.worn)}</p>`
        : "";
      return `<h3>${LAUNCH_TEXT.style}</h3>${styleChips(spec.styles, part.style, id)}${colors}${safety}`;
    }
    const swatches = colorSwatches(spec.colors, worn ? part.color : null, {
      slot: id,
      label: spec.name,
      ...(none ? { without: none.name } : {}),
    });
    return named
      ? `<div class="look-row"><span>${escape(spec.name)}</span>${swatches}</div>`
      : `<h3>${LAUNCH_TEXT.color}</h3>${swatches}`;
  }

  #click(event: MouseEvent): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!target) return;
    const { action, id = "", group, index } = target.dataset;
    const slot = target.dataset.slot as PetSlot;
    if (action === "save") this.#finish(this.#look);
    else if (action === "cancel") this.#finish(null);
    else if (action === "pose") this.#nextPose();
    else if (action === "group") {
      this.#group = group as SlotGroup;
      this.#redraw(`[data-group="${group}"]`);
    } else if (action === "preset") {
      const variety = PET_OPTIONS[this.#pet.breed.id]?.varieties[Number(index)];
      if (variety) this.#change(varietyLook(this.#pet.breed.id, variety, this.#look));
      this.#redraw(`[data-index="${index}"]`);
    } else if (action === "style" || action === "color" || action === "without") {
      const spec = this.#slots.find(([other]) => other === slot)?.[1];
      const part = this.#look[slot];
      if (!spec || !part) return;
      // Picking a color for something it doesn't have puts it on.
      const style =
        action !== "color"
          ? id
          : part.style === "none"
            ? (spec.styles.find((other) => other.id !== "none")?.id ?? part.style)
            : part.style;
      const color = action === "color" ? id : part.color;
      this.#change({ ...this.#look, [slot]: { style, color } });
      this.#redraw(`[data-action="${action}"][data-slot="${slot}"][data-id="${id}"]`);
    }
  }

  /** Arrow keys turn the pet, Escape cancels. */
  #key(event: KeyboardEvent): void {
    if (event.key === "Escape") return this.#finish(null);
    const step = event.key === "ArrowLeft" ? -0.08 : event.key === "ArrowRight" ? 0.08 : 0;
    if (!step || !this.#stage) return;
    this.#stage.turn(step);
    event.preventDefault();
  }

  #change(look: PetLook): void {
    this.#look = look;
    this.#stage?.setLook(look);
  }

  /** Draws the choices again, scrolled where they were and with the same one in focus. */
  #redraw(focus: string): void {
    const scroll = this.#root.querySelector(".launch-card")?.scrollTop ?? 0;
    this.#render();
    const card = this.#root.querySelector(".launch-card");
    if (card) card.scrollTop = scroll;
    this.#root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }

  /** The next pose in turn (and says which, for screen readers). */
  #nextPose(): void {
    if (!this.#stage) return;
    const index = PET_POSES.indexOf(this.#stage.pose);
    const pose = PET_POSES[(index + 1) % PET_POSES.length] ?? "idle";
    this.#stage.setPose(pose);
    const status = this.#root.querySelector("[data-pose-status]");
    if (status) status.textContent = T.poses[pose];
  }
}
