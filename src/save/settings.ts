import { type QualityLevel, isQualityLevel } from "../render/quality.ts";

/**
 * This device's settings, kept apart from the save (never in cloud saves):
 * graphics level, sound, reduce motion and the joystick side. Stored in localStorage.
 */
export type Settings = {
  /** Null: picked automatically for this device. */
  graphics: QualityLevel | null;
  sound: boolean;
  /** Null: follow the system setting. */
  reduceMotion: boolean | null;
  /** Which side the joystick sits on when playing as a pet. */
  stick: "left" | "right";
};

const KEY = "lo-fi:settings";
const VERSION = 1;

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  graphics: null,
  sound: true,
  reduceMotion: null,
  stick: "left",
};

/** Reads settings from stored text, keeping only valid values (anything else is the default). */
export function parseSettings(text: string | null): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS };
  if (!text) return settings;
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    if (data.v !== VERSION) return settings;
    if (isQualityLevel(data.graphics)) settings.graphics = data.graphics;
    if (typeof data.sound === "boolean") settings.sound = data.sound;
    if (typeof data.reduceMotion === "boolean") settings.reduceMotion = data.reduceMotion;
    if (data.stick === "right") settings.stick = "right";
  } catch {
    // Unreadable settings: start from the defaults.
  }
  return settings;
}

/** Settings as stored text: only what differs from the defaults. */
export function stringifySettings(settings: Settings): string {
  const data: Record<string, unknown> = { v: VERSION };
  if (settings.graphics !== null) data.graphics = settings.graphics;
  if (!settings.sound) data.sound = false;
  if (settings.reduceMotion !== null) data.reduceMotion = settings.reduceMotion;
  if (settings.stick !== "left") data.stick = settings.stick;
  return JSON.stringify(data);
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, stringifySettings(settings));
  } catch {
    // Storage full or blocked: the settings still apply until the game closes.
  }
}
