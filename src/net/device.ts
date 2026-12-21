/**
 * What this device keeps about its online account, in localStorage (never in
 * the save, so it isn't in cloud saves): the login token, and the cloud
 * version and game time it last matched.
 */
export type DeviceAccount = {
  token: string;
  /** The cloud save version this device last matched. */
  base: number;
  /** Game time then. */
  syncedTime: number;
};

const KEY = "lo-fi:online";

export function loadDevice(): DeviceAccount | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<DeviceAccount> | null;
    if (!data || typeof data.token !== "string" || !data.token) return null;
    return {
      token: data.token,
      base: Number.isInteger(data.base) ? (data.base as number) : 0,
      syncedTime: typeof data.syncedTime === "number" ? data.syncedTime : -1,
    };
  } catch {
    return null;
  }
}

export function saveDevice(account: DeviceAccount | null): void {
  try {
    if (account) localStorage.setItem(KEY, JSON.stringify(account));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: online works until the game closes.
  }
}

/** Whether this device has an online account (cheap: no network, no online code). */
export function hasDeviceAccount(): boolean {
  return loadDevice() !== null;
}
