import type { WorldJSON } from "../sim/world.ts";

/**
 * The save file's format. Every save carries its version number `v`; when the
 * format changes, SAVE_VERSION goes up and a step is added to MIGRATIONS
 * (save/migrate.ts) that turns a save of the version before into this one.
 */
export const SAVE_VERSION = 2;

/** Version 1 (core systems): the world's state, with no player yet. */
export type SaveV1 = { v: 1 } & Omit<WorldJSON, "player">;

/**
 * Version 2 (first launch): adds `player`, the player's in-game name, character
 * look and which onboarding steps and tips they've seen (defaults left out).
 */
export type SaveV2 = { v: 2 } & WorldJSON;

/** The save as the game uses it now. */
export type SaveFile = SaveV2;

/** A save of any version, before migrating: only its version number is known for sure. */
export type AnySave = { v: number; [field: string]: unknown };
