import { type QualityLevel, isQualityLevel } from "../render/quality.ts";

/** Text size on top of the browser's own: the game's text is in rem, so both add up. */
export type TextSize = "default" | "large" | "larger";
export const TEXT_SIZES: readonly TextSize[] = ["default", "large", "larger"];

/**
 * This device's settings, kept apart from the save (never in cloud saves):
 * graphics level, music and effects volume, reduce motion, text size and the
 * joystick side. Stored in localStorage.
 */
export type Settings = {
  /** Null: picked automatically for this device. */
  graphics: QualityLevel | null;
  /** Music volume, 0 (off) to 1. */
  music: number;
  /** Sound effects volume (taps, pets, chimes), 0 (off) to 1. */
  effects: number;
  /** Null: follow the system setting. */
  reduceMotion: boolean | null;
  text: TextSize;
  /** Which side the joystick sits on when playing as a pet. */
  stick: "left" | "right";
};

const KEY = "lo-fi:settings";
const VERSION = 1;

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  graphics: null,
  music: 0.5,
  effects: 0.7,
  reduceMotion: null,
  text: "default",
  stick: "left",
};

/** A volume from 0 to 1 in steps of a tenth, or null if it isn't one. */
function volume(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(Math.min(1, Math.max(0, value)) * 10) / 10;
}

/** Reads settings from stored text, keeping only valid values (anything else is the default). */
export function parseSettings(text: string | null): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS };
  if (!text) return settings;
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    if (data.v !== VERSION) return settings;
    if (isQualityLevel(data.graphics)) settings.graphics = data.graphics;
    // Before separate volumes, sound was on or off: off keeps both silent.
    if (data.sound === false) settings.music = settings.effects = 0;
    settings.music = volume(data.music) ?? settings.music;
    settings.effects = volume(data.effects) ?? settings.effects;
    if (typeof data.reduceMotion === "boolean") settings.reduceMotion = data.reduceMotion;
    if (TEXT_SIZES.includes(data.text as TextSize)) settings.text = data.text as TextSize;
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
  if (settings.music !== DEFAULT_SETTINGS.music) data.music = settings.music;
  if (settings.effects !== DEFAULT_SETTINGS.effects) data.effects = settings.effects;
  if (settings.reduceMotion !== null) data.reduceMotion = settings.reduceMotion;
  if (settings.text !== "default") data.text = settings.text;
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
