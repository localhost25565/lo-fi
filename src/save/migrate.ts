import { type AnySave, SAVE_VERSION, type SaveFile } from "./format.ts";

/** Turns a save of version `n` into version `n + 1`. */
export type Migration = (save: AnySave) => AnySave;

/**
 * Migration steps, by the version they start from: MIGRATIONS[1] turns a
 * version 1 save into version 2. Steps are never changed once shipped; a new
 * format adds one.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  /**
   * 1 → 2: saves gain a `player`. A version 1 game was started before first
   * launch existed, so its player has no name, the default look and hasn't
   * seen the tour: the game asks for a name and a look when it loads (not a
   * favorite kind: their pets are already home), then shows the tour.
   */
  1: (save) => {
    const { player: _none, ...rest } = save;
    return { ...rest, v: 2 };
  },
};

export class SaveError extends Error {}

/**
 * Brings a save of any older version up to date, one step at a time. A save
 * from a newer game (a later version than this one knows) is refused rather
 * than guessed at, so it's never damaged.
 */
export function migrate(
  data: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  current: number = SAVE_VERSION,
): AnySave {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new SaveError("save: not a save");
  }
  let save = data as AnySave;
  if (!Number.isInteger(save.v) || save.v < 1) throw new SaveError("save: no version");
  if (save.v > current) throw new SaveError(`save: version ${save.v} is newer than this game`);
  while (save.v < current) {
    const step = migrations[save.v];
    if (!step) throw new SaveError(`save: no way to update version ${save.v}`);
    const next = step(save);
    if (next.v !== save.v + 1) throw new SaveError(`save: step from ${save.v} gave ${next.v}`);
    save = next;
  }
  return save;
}

/** Migrates and checks a save is one this game can load. */
export function upgrade(data: unknown): SaveFile {
  const save = migrate(data);
  if (
    !Array.isArray(save.habitats) ||
    !Array.isArray(save.pets) ||
    typeof save.random !== "number"
  ) {
    throw new SaveError("save: missing parts");
  }
  return save as unknown as SaveFile;
}
