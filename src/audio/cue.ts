import type { Effect, GameAudio, PetSound } from "./audio.ts";

/**
 * Plays sounds from anywhere in the UI without loading the sound code: until
 * sound has started (the player's first touch, click or key) these do nothing.
 */

let audio: GameAudio | null = null;

export function setAudio(next: GameAudio | null): void {
  audio = next;
}

export function cue(effect: Effect, gap?: number): void {
  audio?.play(effect, gap);
}

export function petCue(kind: PetSound): void {
  audio?.pet(kind);
}
