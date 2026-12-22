import type { HabitatKind, HabitatPreset } from "../../sim/habitats/habitat.ts";
import { CONTENT_TEXT } from "../../text/content.ts";

/**
 * Habitat starting layouts: the items a new habitat comes with (content/items/)
 * and where pets sleep if no item offers a bed. Positions in meters from the
 * floor's center at the preset's own size; +z is the open front. A bigger size
 * spreads the layout out to fit. After that the layout is the player's to change
 * in build mode. Tank gear (heater, filter) is placed by the starter, not here.
 */

export const backyard: HabitatPreset = {
  id: "backyard",
  kind: "yard",
  name: CONTENT_TEXT.presets.backyard.name,
  size: "yard90",
  width: 10,
  depth: 9,
  height: 1.2,
  rest: { x: -3, y: 0, z: -2.4 },
  items: [
    { item: "dogHouse", x: -3.125, z: -3.875 },
    { item: "waterBowl", x: -1.75, z: -4 },
    { item: "tree", x: 3.2, z: -3.1 },
    { item: "bush", x: 4.1, z: -1.2 },
    { item: "bush", x: -4.2, z: 0.8 },
    { item: "rock", x: 3.6, z: 2.6 },
    { item: "dogBall", x: 1.2, z: 1.4 },
    { item: "chewRope", x: -1.4, z: 1.8, turn: 0.6 },
  ],
};

export const livingRoom: HabitatPreset = {
  id: "livingRoom",
  kind: "house",
  name: CONTENT_TEXT.presets.livingRoom.name,
  size: "room30",
  width: 6,
  depth: 5,
  height: 2.6,
  rest: { x: -0.9, y: 0, z: -1.7 },
  items: [
    { item: "catBed", x: -0.625, z: -2.2 },
    { item: "catTree", x: 2.125, z: -2.125 },
    { item: "litterBox", x: -2.44, z: -2.27 },
    { item: "waterBowl", x: 0.5, z: -2.25 },
    { item: "rug", x: 0.25, z: 0.125 },
    { item: "window", x: 0.25, z: -2.46 },
    { item: "catGrass", x: -2.6, z: 1.6 },
    { item: "catBall", x: 0.8, z: 0.9 },
  ],
};

export const aviary: HabitatPreset = {
  id: "aviary",
  kind: "cage",
  name: CONTENT_TEXT.presets.aviary.name,
  size: "cage1",
  width: 1.25,
  depth: 0.85,
  height: 1.5,
  rest: { x: 0.1, y: 1.12, z: -0.2 },
  items: [
    { item: "highPerch", x: 0.125, z: -0.205 },
    { item: "perch", x: -0.325, z: 0.115 },
    { item: "lowPerch", x: 0.35, z: -0.055 },
    { item: "seedDish", x: -0.375, z: 0.225 },
    { item: "waterDish", x: 0.375, z: 0.225 },
    { item: "swing", x: -0.125, z: -0.025 },
    { item: "ladder", x: 0.525, z: -0.275 },
    { item: "birdChew", x: 0.225, z: 0.175 },
  ],
};

export const bettaBowl: HabitatPreset = {
  id: "bettaBowl",
  kind: "tank",
  name: CONTENT_TEXT.presets.bettaBowl.name,
  size: "bowl5",
  width: 0.36,
  depth: 0.36,
  height: 0.3,
  rest: { x: 0.04, y: 0.06, z: -0.05 },
  items: [
    { item: "anubias", x: 0.06, z: -0.07 },
    { item: "pebble", x: -0.06, z: 0.05 },
    { item: "bettaLeaf", x: 0, z: -0.04 },
  ],
};

export const goldfishTank: HabitatPreset = {
  id: "goldfishTank",
  kind: "tank",
  name: CONTENT_TEXT.presets.goldfishTank.name,
  size: "tank125",
  width: 1.83,
  depth: 0.46,
  height: 0.53,
  rest: { x: -0.55, y: 0.1, z: -0.05 },
  items: [
    { item: "javaFern", x: -0.65, z: -0.12 },
    { item: "javaFern", x: 0.7, z: -0.1 },
    { item: "anubias", x: -0.45, z: 0.05 },
    { item: "stone", x: 0.45, z: -0.04 },
    { item: "pebble", x: -0.25, z: 0.08 },
    { item: "driftwood", x: 0.05, z: -0.12 },
    { item: "cave", x: -0.05, z: 0.08 },
  ],
};

/** Every preset, by id (saves store the id, never the layout). */
export const PRESETS: Readonly<Record<string, HabitatPreset>> = Object.fromEntries(
  [backyard, livingRoom, aviary, bettaBowl, goldfishTank].map((preset) => [preset.id, preset]),
);

/** The layout a new habitat of each kind starts from, and the name it gets. */
export const NEW_HABITAT: Readonly<Record<HabitatKind, { preset: string; name: string }>> = {
  house: { preset: "livingRoom", name: CONTENT_TEXT.presets.newHabitat.house.name },
  yard: { preset: "backyard", name: CONTENT_TEXT.presets.newHabitat.yard.name },
  cage: { preset: "aviary", name: CONTENT_TEXT.presets.newHabitat.cage.name },
  tank: { preset: "bettaBowl", name: CONTENT_TEXT.presets.newHabitat.tank.name },
};

export function preset(id: string): HabitatPreset {
  const found = PRESETS[id];
  if (!found) throw new Error(`No habitat preset ${id}`);
  return found;
}
