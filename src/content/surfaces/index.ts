import type { SurfaceData, SurfaceSlot } from "../../sim/build/surface.ts";
import type { HabitatKind } from "../../sim/habitats/habitat.ts";
import { CONTENT_TEXT } from "../../text/content.ts";

/**
 * Surfaces, by slot: the first of each slot is the free default. Colors name
 * palette entries (src/render/palette.ts); prices in coins.
 */
const LIST: readonly SurfaceData[] = [
  {
    id: "creamWallpaper",
    name: CONTENT_TEXT.surfaces.creamWallpaper.name,
    slot: "wall",
    habitats: ["house"],
    price: 0,
    colors: { deep: "wallpaperDeep", light: "wallpaper" },
  },
  {
    id: "sageWallpaper",
    name: CONTENT_TEXT.surfaces.sageWallpaper.name,
    slot: "wall",
    habitats: ["house"],
    price: 20,
    colors: { deep: "sageDeep", light: "sage" },
  },
  {
    id: "skyWallpaper",
    name: CONTENT_TEXT.surfaces.skyWallpaper.name,
    slot: "wall",
    habitats: ["house"],
    price: 20,
    colors: { deep: "skyWallDeep", light: "skyWall" },
  },
  {
    id: "roseWallpaper",
    name: CONTENT_TEXT.surfaces.roseWallpaper.name,
    slot: "wall",
    habitats: ["house"],
    price: 20,
    colors: { deep: "roseWallDeep", light: "roseWall" },
  },
  {
    id: "oakFloor",
    name: CONTENT_TEXT.surfaces.oakFloor.name,
    slot: "floor",
    habitats: ["house"],
    price: 0,
    colors: { deep: "floorWoodDeep", light: "floorWood" },
  },
  {
    id: "pineFloor",
    name: CONTENT_TEXT.surfaces.pineFloor.name,
    slot: "floor",
    habitats: ["house"],
    price: 25,
    colors: { deep: "pineDeep", light: "pine" },
  },
  {
    id: "tileFloor",
    name: CONTENT_TEXT.surfaces.tileFloor.name,
    slot: "floor",
    habitats: ["house"],
    price: 30,
    colors: { deep: "tileDeep", light: "tile" },
    about: CONTENT_TEXT.surfaces.tileFloor.about,
  },
  {
    id: "lawn",
    name: CONTENT_TEXT.surfaces.lawn.name,
    slot: "ground",
    habitats: ["yard"],
    price: 0,
    colors: { deep: "grassDeep", light: "grass" },
  },
  {
    id: "meadow",
    name: CONTENT_TEXT.surfaces.meadow.name,
    slot: "ground",
    habitats: ["yard"],
    price: 30,
    colors: { deep: "clover", light: "cloverLight" },
  },
  {
    id: "whitePaper",
    name: CONTENT_TEXT.surfaces.whitePaper.name,
    slot: "lining",
    habitats: ["cage"],
    price: 0,
    colors: { deep: "sand", light: "paper" },
    about: CONTENT_TEXT.surfaces.whitePaper.about,
  },
  {
    id: "kraftPaper",
    name: CONTENT_TEXT.surfaces.kraftPaper.name,
    slot: "lining",
    habitats: ["cage"],
    price: 5,
    colors: { deep: "kraftDeep", light: "kraft" },
    about: CONTENT_TEXT.surfaces.kraftPaper.about,
  },
  {
    id: "sand",
    name: CONTENT_TEXT.surfaces.sand.name,
    slot: "substrate",
    habitats: ["tank"],
    price: 0,
    colors: { deep: "sand", light: "gravel" },
  },
  {
    id: "gravel",
    name: CONTENT_TEXT.surfaces.gravel.name,
    slot: "substrate",
    habitats: ["tank"],
    price: 6,
    colors: { deep: "rockDeep", light: "rock" },
    about: CONTENT_TEXT.surfaces.gravel.about,
  },
  {
    id: "darkGravel",
    name: CONTENT_TEXT.surfaces.darkGravel.name,
    slot: "substrate",
    habitats: ["tank"],
    price: 8,
    colors: { deep: "ink", light: "rockDeep" },
  },
  {
    id: "clearBack",
    name: CONTENT_TEXT.surfaces.clearBack.name,
    slot: "background",
    habitats: ["tank"],
    price: 0,
    colors: { deep: "glass", light: "glass" },
  },
  {
    id: "blueBack",
    name: CONTENT_TEXT.surfaces.blueBack.name,
    slot: "background",
    habitats: ["tank"],
    price: 5,
    colors: { deep: "waterDeep", light: "water" },
  },
  {
    id: "plantBack",
    name: CONTENT_TEXT.surfaces.plantBack.name,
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
