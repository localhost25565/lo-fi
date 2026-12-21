import type { SurfaceData, SurfaceSlot } from "../../sim/build/surface.ts";
import type { HabitatKind } from "../../sim/habitats/habitat.ts";

/**
 * Surfaces, by slot: the first of each slot is the free default. Colors name
 * palette entries (src/render/palette.ts); prices in coins.
 */
const LIST: readonly SurfaceData[] = [
  {
    id: "creamWallpaper",
    name: "Cream",
    slot: "wall",
    habitats: ["house"],
    price: 0,
    colors: { deep: "wallpaperDeep", light: "wallpaper" },
  },
  {
    id: "sageWallpaper",
    name: "Sage",
    slot: "wall",
    habitats: ["house"],
    price: 20,
    colors: { deep: "sageDeep", light: "sage" },
  },
  {
    id: "skyWallpaper",
    name: "Sky",
    slot: "wall",
    habitats: ["house"],
    price: 20,
    colors: { deep: "skyWallDeep", light: "skyWall" },
  },
  {
    id: "roseWallpaper",
    name: "Rose",
    slot: "wall",
    habitats: ["house"],
    price: 20,
    colors: { deep: "roseWallDeep", light: "roseWall" },
  },
  {
    id: "oakFloor",
    name: "Oak",
    slot: "floor",
    habitats: ["house"],
    price: 0,
    colors: { deep: "floorWoodDeep", light: "floorWood" },
  },
  {
    id: "pineFloor",
    name: "Pine",
    slot: "floor",
    habitats: ["house"],
    price: 25,
    colors: { deep: "pineDeep", light: "pine" },
  },
  {
    id: "tileFloor",
    name: "Tiles",
    slot: "floor",
    habitats: ["house"],
    price: 30,
    colors: { deep: "tileDeep", light: "tile" },
    about: "Easy to clean.",
  },
  {
    id: "lawn",
    name: "Lawn",
    slot: "ground",
    habitats: ["yard"],
    price: 0,
    colors: { deep: "grassDeep", light: "grass" },
  },
  {
    id: "meadow",
    name: "Clover meadow",
    slot: "ground",
    habitats: ["yard"],
    price: 30,
    colors: { deep: "clover", light: "cloverLight" },
  },
  {
    id: "whitePaper",
    name: "White paper",
    slot: "lining",
    habitats: ["cage"],
    price: 0,
    colors: { deep: "sand", light: "paper" },
    about: "Plain paper is a safe lining that's easy to change.",
  },
  {
    id: "kraftPaper",
    name: "Brown paper",
    slot: "lining",
    habitats: ["cage"],
    price: 5,
    colors: { deep: "kraftDeep", light: "kraft" },
    about: "Plain paper is a safe lining that's easy to change.",
  },
  {
    id: "sand",
    name: "Sand",
    slot: "substrate",
    habitats: ["tank"],
    price: 0,
    colors: { deep: "sand", light: "gravel" },
  },
  {
    id: "gravel",
    name: "Gravel",
    slot: "substrate",
    habitats: ["tank"],
    price: 6,
    colors: { deep: "rockDeep", light: "rock" },
    about: "Smooth gravel: big enough that goldfish can't swallow it.",
  },
  {
    id: "darkGravel",
    name: "Dark gravel",
    slot: "substrate",
    habitats: ["tank"],
    price: 8,
    colors: { deep: "ink", light: "rockDeep" },
  },
  {
    id: "clearBack",
    name: "None",
    slot: "background",
    habitats: ["tank"],
    price: 0,
    colors: { deep: "glass", light: "glass" },
  },
  {
    id: "blueBack",
    name: "Blue",
    slot: "background",
    habitats: ["tank"],
    price: 5,
    colors: { deep: "waterDeep", light: "water" },
  },
  {
    id: "plantBack",
    name: "Plants",
    slot: "background",
    habitats: ["tank"],
    price: 8,
    colors: { deep: "leafDeep", light: "moss" },
  },
];

export const SURFACES: Readonly<Record<string, SurfaceData>> = Object.fromEntries(
  LIST.map((surface) => [surface.id, surface]),
);

export function surfaceData(id: string): SurfaceData {
  const found = SURFACES[id];
  if (!found) throw new Error(`No surface ${id}`);
  return found;
}

/** The surfaces for a slot in a kind of habitat; the first is the default. */
export function surfacesFor(kind: HabitatKind, slot: SurfaceSlot): SurfaceData[] {
  return LIST.filter((s) => s.slot === slot && s.habitats.includes(kind));
}

/** The free default for a slot in a kind of habitat. */
export function defaultSurface(kind: HabitatKind, slot: SurfaceSlot): SurfaceData {
  const first = surfacesFor(kind, slot)[0];
  if (!first) throw new Error(`No ${slot} surface for a ${kind}`);
  return first;
}
