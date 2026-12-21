import type { HabitatKind } from "../habitats/habitat.ts";

/**
 * Surfaces: a habitat's wallpaper and flooring, a yard's ground, a cage's
 * floor lining, a tank's substrate and background. Each slot has one surface
 * at a time; the first of each slot (content/surfaces/) is the free default.
 * Bought once in the shop, a surface can be used in every habitat it suits.
 */
export type SurfaceSlot = "wall" | "floor" | "ground" | "lining" | "substrate" | "background";

export type SurfaceData = {
  id: string;
  name: string;
  slot: SurfaceSlot;
  habitats: readonly HabitatKind[];
  /** Coins; 0 for the free default. */
  price: number;
  /** Two tones, deeper and lighter: names of palette colors (render/palette.ts). */
  colors: { deep: string; light: string };
  /** One true sentence about it, if there's something to know. */
  about?: string;
};

/** The slots each habitat kind has. */
export const SURFACE_SLOTS: Readonly<Record<HabitatKind, readonly SurfaceSlot[]>> = {
  house: ["wall", "floor"],
  yard: ["ground"],
  cage: ["lining"],
  tank: ["substrate", "background"],
};
