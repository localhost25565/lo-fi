import type { DayNightOptions } from "../sim/clock.ts";
import { World } from "../sim/world.ts";
import { SAVE_VERSION, type SaveFile } from "./format.ts";
import { upgrade } from "./migrate.ts";

/** The save for a world: its state plus the format's version. */
export function toSave(world: World): SaveFile {
  return { v: SAVE_VERSION, ...world.toJSON() };
}

/** Loads a save of any known version into a world. */
export function fromSave(data: unknown, dayNight?: DayNightOptions): World {
  const { v: _version, ...state } = upgrade(data);
  return World.fromJSON(state, dayNight);
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const output = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

/** JSON, gzipped with the built-in CompressionStream, ready to store or send. */
export async function encode(save: unknown): Promise<Uint8Array> {
  const json = new TextEncoder().encode(JSON.stringify(save));
  return pipe(json, new CompressionStream("gzip"));
}

/** Unzips and parses stored bytes (not yet migrated). */
export async function decode(bytes: Uint8Array): Promise<unknown> {
  const json = await pipe(bytes, new DecompressionStream("gzip"));
  return JSON.parse(new TextDecoder().decode(json));
}
