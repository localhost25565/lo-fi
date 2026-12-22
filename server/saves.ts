import { gunzipSync } from "node:zlib";
import { checkName } from "../shared/nameFilter.ts";
import { BREEDS } from "../src/content/animals/index.ts";
import type { CloudMeta, SaveDownload, SaveUpload } from "../shared/protocol.ts";
import { fromSave } from "../src/save/codec.ts";
import { SAVE_VERSION, type SaveFile } from "../src/save/format.ts";
import { upgrade } from "../src/save/migrate.ts";
import type { Sql } from "./db.ts";
import { HttpError } from "./http.ts";

/** The largest save accepted, gzipped (a big game is a few tens of kilobytes). */
export const MAX_SAVE_BYTES = 256 * 1024;
/** The largest save accepted once unzipped. */
const MAX_JSON_BYTES = 4 * 1024 * 1024;

/** A save read and checked on the server. */
export type ReadSave = {
  bytes: Uint8Array;
  save: SaveFile;
  /** Game time in seconds. */
  time: number;
  /** Every pet's id in the save. */
  petIds: Set<string>;
};

/**
 * Reads a save as the game sends it (gzipped JSON, base64) and checks the game
 * itself can load it, with the game's own code. Anything else is refused.
 */
export function readSave(base64: string): ReadSave {
  if (typeof base64 !== "string" || base64.length > (MAX_SAVE_BYTES * 4) / 3 + 4) {
    throw new HttpError("save", "too big");
  }
  const bytes = new Uint8Array(Buffer.from(base64, "base64"));
  return readSaveBytes(bytes);
}

export function readSaveBytes(bytes: Uint8Array): ReadSave {
  if (bytes.length === 0 || bytes.length > MAX_SAVE_BYTES) throw new HttpError("save", "size");
  let save: SaveFile;
  try {
    // Stops unzipping at the limit: a small upload can unzip to hundreds of megabytes.
    const json = gunzipSync(bytes, { maxOutputLength: MAX_JSON_BYTES });
    const data = JSON.parse(new TextDecoder().decode(json)) as { v?: unknown };
    if (typeof data.v !== "number" || data.v > SAVE_VERSION) throw new Error("version");
    save = upgrade(data) as SaveFile;
    // Loading it the way the game does is the check: an unreadable save throws.
    fromSave(save);
  } catch {
    throw new HttpError("save", "unreadable");
  }
  const time = typeof save.time === "number" && Number.isFinite(save.time) ? save.time : 0;
  return { bytes, save, time, petIds: new Set(save.pets.map((pet) => pet.id)) };
}

type SaveRow = { version: number; trade_version: number; game_time: number; data?: Uint8Array };

function toMeta(row: SaveRow | undefined): CloudMeta {
  if (!row) return { version: 0, time: 0, tradeVersion: 0 };
  return { version: row.version, time: row.game_time, tradeVersion: row.trade_version };
}

/** A transaction, or the pool: anything that runs a query. */
type Query = Sql;

/**
 * Cloud saves: one save per player, versioned. A write names the version it
 * builds on (`base`) and is refused if the cloud has moved on, so two devices
 * can't overwrite each other unseen (shared/sync.ts decides what to do then).
 */
export class Saves {
  #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  async meta(playerId: string): Promise<CloudMeta> {
    const [row] = await this.#sql`SELECT version, trade_version, game_time FROM saves
      WHERE player_id = ${playerId}`;
    return toMeta(row as SaveRow | undefined);
  }

  async download(playerId: string): Promise<SaveDownload> {
    const [row] = await this.#sql`SELECT version, trade_version, game_time, data FROM saves
      WHERE player_id = ${playerId}`;
    if (!row) throw new HttpError("not-found", "save");
    const save = row as SaveRow;
    return { meta: toMeta(save), data: Buffer.from(save.data ?? []).toString("base64") };
  }

  async upload(playerId: string, upload: SaveUpload): Promise<CloudMeta> {
    const read = readSave(upload.data);
    return this.#sql.begin((tx) => this.write(tx, playerId, upload.base, read, false));
  }

  /** The cloud save as of now (not locked), or null. */
  async current(playerId: string): Promise<ReadSave | null> {
    const [row] = await this.#sql`SELECT data FROM saves WHERE player_id = ${playerId}`;
    return row ? readSaveBytes(new Uint8Array((row as SaveRow).data ?? [])) : null;
  }

  /**
   * The cloud save as of now, inside a transaction, locked until it ends.
   * Null when there is none.
   */
  async lock(tx: Query, playerId: string): Promise<(CloudMeta & { save: ReadSave }) | null> {
    const [row] = await tx`SELECT version, trade_version, game_time, data FROM saves
      WHERE player_id = ${playerId} FOR UPDATE`;
    if (!row) return null;
    const save = row as SaveRow;
    return { ...toMeta(save), save: readSaveBytes(new Uint8Array(save.data ?? [])) };
  }

  /**
   * Writes a save inside a transaction, if the cloud is still at `base`.
   * `trade`: the write comes with a trade, which wins any later conflict.
   */
  async write(
    tx: Query,
    playerId: string,
    base: number,
    read: ReadSave,
    trade: boolean,
  ): Promise<CloudMeta> {
    if (!Number.isInteger(base) || base < 0) throw new HttpError("bad-request", "base");
    const [row] = await tx`SELECT version, trade_version FROM saves
      WHERE player_id = ${playerId} FOR UPDATE`;
    const current = toMeta(row as SaveRow | undefined);
    if (current.version !== base) throw new HttpError("conflict");
    const version = current.version + 1;
    const tradeVersion = trade ? version : current.tradeVersion;
    await tx`INSERT INTO saves (player_id, version, trade_version, game_time, data, updated_at)
      VALUES (${playerId}, ${version}, ${tradeVersion}, ${read.time}, ${read.bytes}, now())
      ON CONFLICT (player_id) DO UPDATE SET version = EXCLUDED.version,
        trade_version = EXCLUDED.trade_version, game_time = EXCLUDED.game_time,
        data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`;
    return { version, time: read.time, tradeVersion };
  }

  /**
   * A player's home to visit, read only: their habitats and pets from the cloud
   * save, and only what the game needs to draw them. Names that don't pass the
   * name filter (it may have grown since) show the breed or home kind instead.
   */
  async home(playerId: string): Promise<unknown> {
    const [row] = await this.#sql`SELECT data FROM saves WHERE player_id = ${playerId}`;
    if (!row) return null;
    const { save } = readSaveBytes(new Uint8Array((row as SaveRow).data ?? []));
    return {
      v: save.v,
      random: 1,
      nextId: save.nextId,
      time: save.time,
      allowance: save.allowance,
      habitats: save.habitats.map((habitat) => {
        const { name, food: _food, ...rest } = habitat;
        return name && checkName(name).ok ? { ...rest, name } : rest;
      }),
      pets: save.pets.map((pet) => {
        const { medicine: _m, breedRest: _b, ...rest } = pet;
        return checkName(pet.name).ok ? rest : { ...rest, name: BREEDS[pet.breed]?.name ?? "Pet" };
      }),
    };
  }
}
