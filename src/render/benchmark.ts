import { Matrix4, Quaternion, Vector3 } from "three";
import { type QualityLevel, isQualityLevel, levelForSpeed } from "./quality.ts";

/**
 * The device check: a short burst of the kind of work a frame does (posing
 * skeletons: matrix math), timed once on this device. It picks the starting
 * graphics setting when the player hasn't chosen one. The result stays on
 * the device (localStorage) and is never sent anywhere, so it runs once, and
 * again only when the game steps it down for holding less than 60 fps.
 */

const KEY = "lo-fi:device";
/** Bumped when the levels changed (three became two), so every device checks again. */
const VERSION = 2;
/** Bones posed in the check: a few habitats' worth of pets. */
const BONES = 30_000;
const ROUNDS = 3;

type Stored = { v: number; level: QualityLevel; ms: number };

/** Times the check's fixed work: the best of a few rounds, in milliseconds. */
export function measure(now: () => number = () => performance.now()): number {
  const matrix = new Matrix4();
  const parent = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3(1, 1, 1);
  const axis = new Vector3(0, 1, 0);
  let best = Infinity;
  let sink = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const start = now();
    parent.identity();
    for (let i = 0; i < BONES; i++) {
      rotation.setFromAxisAngle(axis, i * 0.001);
      position.set(i * 0.01, 0.5, -i * 0.01);
      matrix.compose(position, rotation, scale);
      parent.multiply(matrix);
      sink += parent.elements[12] ?? 0;
    }
    best = Math.min(best, now() - start);
  }
  // Keep the work from being optimized away.
  if (sink === 42) console.debug(sink);
  return best;
}

function read(): Stored | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Stored> | null;
    if (data?.v === VERSION && isQualityLevel(data.level)) {
      return { v: VERSION, level: data.level, ms: Number(data.ms) || 0 };
    }
  } catch {
    // Unreadable: check again.
  }
  return null;
}

function write(level: QualityLevel, ms: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: VERSION, level, ms: Math.round(ms * 10) / 10 }));
  } catch {
    // Storage blocked: the check just runs again next time.
  }
}

/** The level for this device: from an earlier check, or a new one now (a few milliseconds). */
export function deviceLevel(coarsePointer: boolean): { level: QualityLevel; ms: number } {
  const stored = read();
  if (stored) return stored;
  const ms = measure();
  const level = levelForSpeed(ms, coarsePointer);
  write(level, ms);
  return { level, ms };
}

/** Remembers a lower level for this device (it couldn't hold 60 fps); used from the next start. */
export function lowerDeviceLevel(level: QualityLevel): void {
  write(level, read()?.ms ?? 0);
}
