/**
 * Cloud saves: when to send this device's game up and when to take the cloud's.
 * The save on the device is the source of truth while offline; the cloud keeps
 * a copy so the same game follows the player across devices. Plain logic, used
 * by the game; the server keeps the versions.
 *
 * Every cloud save has a version that goes up by one with each write. A device
 * remembers the version it last matched (`base`) and the game time it had then.
 *
 * **The rule for conflicts,** when both this device and the cloud changed since
 * they last matched:
 *
 * 1. **A trade always wins.** If the cloud save holds a trade this device hasn't
 *    seen (a pet given or received, on another device or in a request whose
 *    answer was lost), the cloud save is kept, so nothing is copied or lost.
 * 2. **Otherwise the game played longer wins:** whichever has more game time.
 *    Game time only runs while someone plays, so it measures play, not clocks.
 *    On a tie the cloud wins.
 */

/** The cloud save's version info, as the server reports it. */
export type CloudMeta = {
  /** 0: no cloud save yet. */
  version: number;
  /** Game time (seconds) in the cloud save. */
  time: number;
  /** The version of the last write that came with a trade (0: none). */
  tradeVersion: number;
};

/** What this device knows: the version it last matched, and its game time then and now. */
export type LocalSync = {
  base: number;
  /** Game time when this device last matched the cloud. */
  syncedTime: number;
  /** Game time now. */
  time: number;
};

export type SyncAction = "none" | "upload" | "download";

/** Decides what to do so the device and the cloud hold the same game. */
export function decideSync(local: LocalSync, cloud: CloudMeta): SyncAction {
  const changedHere = local.time !== local.syncedTime;
  // No cloud save yet, or the cloud is behind what this device saw (restored from a backup).
  if (cloud.version === 0 || cloud.version < local.base) return "upload";
  if (cloud.version === local.base) return changedHere ? "upload" : "none";
  // The cloud moved on since this device last matched it.
  if (!changedHere) return "download";
  if (cloud.tradeVersion > local.base) return "download";
  return local.time > cloud.time ? "upload" : "download";
}
