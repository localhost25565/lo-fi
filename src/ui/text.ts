import type { Animal } from "../sim/entities/animal.ts";
import type { Kind } from "../sim/entities/breed.ts";
import type { LifeState } from "../sim/entities/entity.ts";
import type { Need, NeedId } from "../sim/entities/need.ts";
import type { Habitat, HabitatKind } from "../sim/habitats/habitat.ts";
import { Tank } from "../sim/habitats/tank.ts";
import type { IconName } from "./icons.ts";

/** Every piece of player-facing text lives here, so it can be translated later. */

export const TEXT = {
  feed: "Feed",
  clean: "Clean",
  pets: "Pets",
  home: "Home",
  close: "Close",
  back: "Back",
  health: "Health",
  needs: "Needs",
  about: "About",
  careGuide: "Care guide",
  personality: "Personality",
  age: "Age",
  habitats: "Your home",
  noPets: "No pets here.",
  plentyOfFood: "That's plenty of food for now.",
  feedHint: "Tap to drop a little food. Not too much!",
  cleanHint: "Drag to scrub it clean.",
  cleanDone: "Sparkling clean.",
  inMemory: "In memory",
};

export const NEED_NAME: Record<NeedId, string> = {
  food: "Food",
  rest: "Rest",
  clean: "Clean home",
  water: "Clean water",
  warmth: "Warmth",
  exercise: "Exercise",
  company: "Company",
  space: "Space",
};

export const NEED_ICON: Record<NeedId, IconName> = {
  food: "drumstick",
  rest: "bed",
  clean: "sparkles",
  water: "droplets",
  warmth: "thermometer",
  exercise: "zap",
  company: "users",
  space: "maximize",
};

export const KIND_ICON: Record<Kind, IconName> = {
  dog: "dog",
  cat: "cat",
  bird: "bird",
  fish: "fish",
};
export const HABITAT_ICON: Record<HabitatKind, IconName> = {
  house: "house",
  yard: "fence",
  cage: "bird",
  tank: "fish",
};

/** Low and high words for each need: [harm low, notice low, fine, notice high, harm high]. */
const NEED_WORDS: Record<NeedId, [string, string, string, string, string]> = {
  food: ["Hungry", "Getting hungry", "Fed", "Full", "Overfed"],
  rest: ["Exhausted", "Tired", "Rested", "Rested", "Rested"],
  clean: ["Dirty home", "Getting dirty", "Clean", "Clean", "Clean"],
  water: ["Dirty water", "Water getting dirty", "Clean water", "Clean water", "Clean water"],
  warmth: ["Too cold", "A bit cold", "Just right", "A bit warm", "Too warm"],
  exercise: ["Restless", "Wants a run", "Exercised", "Exercised", "Exercised"],
  company: ["Lonely", "A bit lonely", "Has company", "Has company", "Has company"],
  space: ["Cramped", "Cramped", "Roomy", "Roomy", "Roomy"],
};

/** A need's status in a word or two ("Getting hungry", "Overfed"). */
export function needStatus(need: Need): string {
  const words = NEED_WORDS[need.id];
  if (need.value < need.low) return words[0];
  if (need.value > need.high) return words[4];
  if (need.isLow) return words[1];
  if (need.isHigh) return words[3];
  return words[2];
}

/** The short word shown in a pet's sign bubble. */
export function signWord(animal: Animal): string {
  const state = animal.state;
  if (state === "dying") return "Dying";
  if (state === "sick" && !animal.signNeed) return "Sick";
  const need = animal.signNeed ? animal.need(animal.signNeed) : undefined;
  return need ? needStatus(need) : STATE_NAME[state];
}

export const STATE_NAME: Record<LifeState, string> = {
  healthy: "Healthy",
  unhappy: "Unhappy",
  sick: "Sick",
  dying: "Dying: needs help now",
  dead: "Passed away",
};

/** "Kiwi", "Kiwi and Pip", "Earl, Kiwi and Pip". */
export function nameList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Verbs and pronouns for one pet or several. */
function grammar(count: number) {
  const one = count === 1;
  return {
    is: one ? "is" : "are",
    has: one ? "has" : "have",
    needs: one ? "needs" : "need",
    it: one ? "it" : "they",
  };
}

/** What a calm message says when a new sign appears (for one pet or several at once). */
export function signMessage(names: readonly string[], need: NeedId, low: boolean): string {
  const who = nameList(names);
  const g = grammar(names.length);
  switch (need) {
    case "food":
      return low
        ? `${who} ${g.is} getting hungry.`
        : `${who} ${g.has} eaten too much. Feed less next time.`;
    case "rest":
      return `${who} ${g.is} tired.`;
    case "clean":
      return `${who}'s home needs cleaning.`;
    case "water":
      return `${who}'s water is getting dirty.`;
    case "warmth":
      return low ? `${who} ${g.is} too cold.` : `${who} ${g.is} too warm.`;
    case "exercise":
      return `${who} ${g.needs} to run about.`;
    case "company":
      return `${who} ${g.is} lonely.`;
    case "space":
      return `${who} ${g.is} cramped.`;
  }
}

/** What a calm message says when pets' state changes, with what's causing it. */
export function stateMessage(
  names: readonly string[],
  state: LifeState,
  why: string,
): string | null {
  const who = nameList(names);
  const g = grammar(names.length);
  switch (state) {
    case "sick":
      return `${who} ${g.is} sick${why ? ` from ${why}` : ""}. Fix the cause and ${g.it} will get better.`;
    case "dying":
      return `${who} ${g.is} dying${why ? ` from ${why}` : ""}. ${g.it === "it" ? "It needs" : "They need"} help now.`;
    case "dead":
      return `${who} ${g.has} died${why ? `, from ${why}` : ""}. Pets depend on us for everything.`;
    case "healthy":
      return `${who} ${g.is} healthy again.`;
    case "unhappy":
      return null;
  }
}

/** What harmed a pet, in words ("not enough food", "too much food", "dirty water"). */
export function causeText(animal: Animal): string {
  const id = animal.cause;
  if (!id) return "";
  if (id === "food")
    return animal.food.value > animal.food.high * 0.9 ? "too much food" : "not enough food";
  if (id === "warmth")
    return (animal.need("warmth")?.value ?? 0.5) > 0.5
      ? "water that's too warm"
      : "water that's too cold";
  return CAUSE[id];
}

const CAUSE: Record<NeedId, string> = {
  food: "the wrong amount of food",
  rest: "not enough rest",
  clean: "a dirty home",
  water: "dirty water",
  warmth: "the wrong water temperature",
  exercise: "not enough exercise",
  company: "loneliness",
  space: "too little space",
};

/** A habitat's size, in its own units ("90 m²", "5 gal (19 L)"). */
export function habitatSize(habitat: Habitat): string {
  if (habitat instanceof Tank) {
    const gear = [habitat.gear.heater ? "heater" : "", habitat.gear.filter ? "filter" : ""].filter(
      Boolean,
    );
    return `${habitat.tankSize.gallons} gal (${habitat.tankSize.liters} L)${gear.length ? ` · ${gear.join(", ")}` : ""}`;
  }
  return `${habitat.size.toLocaleString("en", { maximumFractionDigits: 2 })} m²`;
}

/** The in-game clock, "8:24 AM". */
export function clockText(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const suffix = h < 12 ? "AM" : "PM";
  return `${h % 12 === 0 ? 12 : h % 12}:${m.toString().padStart(2, "0")} ${suffix}`;
}

export function ageText(days: number): string {
  const d = Math.floor(days);
  return d === 1 ? "1 day" : `${d} days`;
}
