import type { HabitatJSON } from "../sim/habitats/habitat.ts";
import type { WorldJSON } from "../sim/world.ts";

/**
 * The save file's format. Every save carries its version number `v`; when the
 * format changes, SAVE_VERSION goes up and a step is added to MIGRATIONS
 * (save/migrate.ts) that turns a save of the version before into this one.
 */
export const SAVE_VERSION = 3;

/** Version 1 (core systems): the world's state, with no player yet. */
export type SaveV1 = { v: 1 } & Omit<WorldJSON, "player">;

/**
 * Version 2 (first launch): adds `player`, the player's in-game name, character
 * look and which onboarding steps and tips they've seen (defaults left out).
 */
export type SaveV2 = { v: 2 } & Omit<WorldJSON, "habitats"> & {
    habitats: (Omit<HabitatJSON, "items" | "surfaces" | "water"> & {
      heater?: boolean;
      filter?: boolean;
    })[];
  };

/**
 * Version 3 (deeper animals): each habitat saves its layout, the items placed
 * in it (toys and decor, tank gear included, a ball's motion while it rolls)
 * and surfaces other than the defaults; tanks save their water chemistry.
 * A tank's `heater` and `filter` flags became placed items.
 * Since the online phase it may also hold `received`, the trades already
 * received, and each pet its `look`, the slots the player changed (both
 * optional, so older version 3 saves load as they are).
 */
export type SaveV3 = { v: 3 } & WorldJSON;

/** The save as the game uses it now. */
export type SaveFile = SaveV3;

/** A save of any version, before migrating: only its version number is known for sure. */
export type AnySave = { v: number; [field: string]: unknown };
