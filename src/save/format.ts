import type { WorldJSON } from "../sim/world.ts";

/**
 * The save file's format. Every save carries its version number `v`; when the
 * format changes, SAVE_VERSION goes up and a step is added to MIGRATIONS
 * (save/migrate.ts) that turns a save of the version before into this one.
 */
export const SAVE_VERSION = 1;

/** Version 1: the world's state, as World.toJSON() writes it. */
export type SaveV1 = { v: 1 } & WorldJSON;

/** The save as the game uses it now. */
export type SaveFile = SaveV1;

/** A save of any version, before migrating: only its version number is known for sure. */
export type AnySave = { v: number; [field: string]: unknown };
