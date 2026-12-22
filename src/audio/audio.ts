import type { Kind } from "../sim/entities/breed.ts";
import type { WorldEvent } from "../sim/step.ts";
import { Random } from "../sim/random.ts";
import { Music } from "./music.ts";

/** Small variations so repeated sounds aren't identical. */
const jitter = new Random(7);

/**
 * Sound, all made in code with Web Audio: no audio files. Gentle UI sounds,
 * pet sounds, small chimes for good news and the music (audio/music.ts).
 *
 * Never needed to play: everything a sound says is also on screen. Nothing
 * plays until the player first touches, clicks or presses a key (browsers
 * require it, and nobody gets a surprise). Music and effects have their own
 * volumes (Settings); at 0 they make no sound at all.
 */

export type Effect =
  | "tap"
  | "open"
  | "close"
  | "toggle"
  | "coin"
  | "level"
  | "good"
  | "warn"
  | "sad"
  | "feed"
  | "scrub"
  | "brush"
  | "water"
  | "place";

/** The sound each kind of pet makes when picked up or doing its special move. */
export type PetSound = Kind;

export class GameAudio {
  #ctx: AudioContext;
  #music: Music;
  #musicGain: GainNode;
  #effects: GainNode;
  #noise: AudioBuffer;
  #musicVolume = 0;
  #effectsVolume = 0;
  #last = new Map<Effect | PetSound, number>();

  /** `ctx` is made in the player's first gesture (see main.ts): browsers only start sound from one. */
  constructor(ctx: AudioContext) {
    this.#ctx = ctx;
    // One second of white noise, shared by every noisy sound.
    this.#noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.#noise.getChannelData(0);
    let seed = 1;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
    this.#musicGain = ctx.createGain();
    this.#musicGain.connect(ctx.destination);
    this.#effects = ctx.createGain();
    this.#effects.connect(ctx.destination);
    this.#music = new Music(ctx, this.#musicGain, this.#noise);
  }

  /** Music and effects volume, 0 (off) to 1. */
  setVolumes(music: number, effects: number): void {
    const now = this.#ctx.currentTime;
    this.#musicVolume = music;
    this.#effectsVolume = effects;
    // Volume feels even when it follows a curve (a square law).
    this.#musicGain.gain.setTargetAtTime(music * music, now, 0.1);
    this.#effects.gain.setTargetAtTime(effects * effects, now, 0.05);
    if (music > 0 && !this.#music.playing && this.#ctx.state === "running") this.#music.start();
    if (music === 0) this.#music.stop();
  }

  setDaylight(daylight: number): void {
    this.#music.setDaylight(daylight);
  }

  /** The game is hidden or shown: sound sleeps with it. */
  setHidden(hidden: boolean): void {
    if (hidden) {
      this.#music.stop();
      void this.#ctx.suspend();
    } else {
      void this.resume();
    }
  }

  /** Starts sound again (from a gesture, on browsers that suspend it). */
  async resume(): Promise<void> {
    if (this.#ctx.state !== "running") await this.#ctx.resume().catch(() => undefined);
    if (this.#musicVolume > 0 && this.#ctx.state === "running") this.#music.start();
  }

  /** Plays an effect. The same one can't stack up faster than `gap` seconds. */
  play(effect: Effect, gap = 0.06): void {
    if (!this.#ready(effect, gap)) return;
    const t = this.#ctx.currentTime;
    switch (effect) {
      case "tap":
        this.#blip(t, 1100, 880, 0.05, 0.07, "sine");
        break;
      case "toggle":
        this.#blip(t, 760, 760, 0.06, 0.06, "triangle");
        break;
      case "open":
        this.#blip(t, 620, 620, 0.08, 0.06, "sine");
        this.#blip(t + 0.06, 930, 930, 0.1, 0.06, "sine");
        break;
      case "close":
        this.#blip(t, 930, 930, 0.07, 0.05, "sine");
        this.#blip(t + 0.05, 620, 620, 0.09, 0.05, "sine");
        break;
      case "place":
        this.#blip(t, 300, 180, 0.09, 0.12, "sine");
        break;
      case "coin":
        this.#bell(t, 1319, 0.08, 0.35);
        this.#bell(t + 0.08, 1760, 0.08, 0.5);
        break;
      case "good":
        this.#bell(t, 784, 0.07, 0.4);
        this.#bell(t + 0.1, 988, 0.07, 0.4);
        this.#bell(t + 0.2, 1175, 0.07, 0.6);
        break;
      case "level":
        this.#bell(t, 523, 0.08, 0.4);
        this.#bell(t + 0.11, 659, 0.08, 0.4);
        this.#bell(t + 0.22, 784, 0.08, 0.4);
        this.#bell(t + 0.33, 1047, 0.08, 0.9);
        break;
      case "warn":
        // A gentle "hm?": two soft low notes, never an alarm.
        this.#blip(t, 440, 440, 0.16, 0.07, "triangle");
        this.#blip(t + 0.17, 349, 349, 0.24, 0.07, "triangle");
        break;
      case "sad":
        this.#bell(t, 659, 0.05, 0.9);
        this.#bell(t + 0.45, 587, 0.05, 0.9);
        this.#bell(t + 0.9, 523, 0.05, 1.6);
        break;
      case "feed":
        // Kibble pattering into a bowl: a few tiny ticks.
        for (let i = 0; i < 5; i++) this.#tick(t + i * 0.035 + jitter.next() * 0.02, 3200, 0.05);
        break;
      case "scrub":
        this.#swish(t, 1400, 0.12, 0.05);
        break;
      case "brush":
        this.#swish(t, 5200, 0.1, 0.035);
        break;
      case "water":
        for (let i = 0; i < 6; i++) this.#bubble(t + i * 0.09 + jitter.next() * 0.04);
        break;
    }
  }

  /** Gentle cues for what just happened in the game (the messages on screen say the same). */
  events(events: readonly WorldEvent[]): void {
    for (const event of events) {
      if (event.type === "allowance") this.play("coin");
      else if (event.type === "level") this.play("level");
      else if (event.type === "born" || event.type === "grownUp") this.play("good");
      else if (event.type === "state") {
        if (event.state === "dead") this.play("sad", 2);
        else if (event.state === "sick" || event.state === "dying") this.play("warn", 2);
        else if (event.state === "healthy") this.play("good", 1);
      } else if (event.type === "sign" && event.low && event.level >= 2) this.play("warn", 4);
    }
  }

  /** A pet's own sound: a soft "boof", a little "mew", a chirp or a blub. */
  pet(kind: PetSound): void {
    if (!this.#ready(kind, 0.4)) return;
    const t = this.#ctx.currentTime;
    if (kind === "dog") this.#voice(t, [190, 150], 0.16, 650, 0.12);
    else if (kind === "cat") this.#voice(t, [560, 760, 520], 0.38, 1500, 0.07);
    else if (kind === "bird") {
      this.#blip(t, 2600, 3900, 0.06, 0.05, "sine");
      this.#blip(t + 0.09, 3000, 4300, 0.07, 0.05, "sine");
    } else {
      this.#bubble(t);
      this.#bubble(t + 0.12);
    }
  }

  #ready(name: Effect | PetSound, gap: number): boolean {
    if (this.#effectsVolume === 0 || this.#ctx.state !== "running") return false;
    const now = this.#ctx.currentTime;
    if (now - (this.#last.get(name) ?? -1) < gap) return false;
    this.#last.set(name, now);
    return true;
  }

  #envelope(at: number, level: number, length: number): GainNode {
    const gain = this.#ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
    gain.connect(this.#effects);
    return gain;
  }

  /** A short tone gliding from one pitch to another. */
  #blip(
    at: number,
    from: number,
    to: number,
    length: number,
    level: number,
    type: OscillatorType,
  ): void {
    const osc = this.#ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(this.#envelope(at, level, length));
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** A soft chime. */
  #bell(at: number, frequency: number, level: number, length: number): void {
    const ctx = this.#ctx;
    const carrier = ctx.createOscillator();
    carrier.frequency.value = frequency;
    const mod = ctx.createOscillator();
    mod.frequency.value = frequency * 3.5;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(frequency * 0.4, at);
    depth.gain.exponentialRampToValueAtTime(1, at + length * 0.5);
    mod.connect(depth).connect(carrier.frequency);
    carrier.connect(this.#envelope(at, level, length));
    carrier.start(at);
    mod.start(at);
    carrier.stop(at + length + 0.02);
    mod.stop(at + length + 0.02);
  }

  #noiseSource(at: number, length: number): AudioBufferSourceNode {
    const source = this.#ctx.createBufferSource();
    source.buffer = this.#noise;
    source.start(at, jitter.next() * 0.8, length + 0.02);
    return source;
  }

  #tick(at: number, frequency: number, level: number): void {
    const band = this.#ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = frequency * (0.8 + jitter.next() * 0.4);
    band.Q.value = 6;
    this.#noiseSource(at, 0.03)
      .connect(band)
      .connect(this.#envelope(at, level, 0.03));
  }

  #swish(at: number, frequency: number, length: number, level: number): void {
    const band = this.#ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.setValueAtTime(frequency * 0.7, at);
    band.frequency.linearRampToValueAtTime(frequency * 1.3, at + length);
    band.Q.value = 1.2;
    this.#noiseSource(at, length)
      .connect(band)
      .connect(this.#envelope(at, level, length));
  }

  #bubble(at: number): void {
    const start = 280 + jitter.next() * 200;
    this.#blip(at, start, start * 2.6, 0.07, 0.05, "sine");
  }

  /** A pet voice: a buzzy tone through a soft "mouth" filter, its pitch moving through `pitches`. */
  #voice(
    at: number,
    pitches: readonly number[],
    length: number,
    mouth: number,
    level: number,
  ): void {
    const ctx = this.#ctx;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    const step = length / Math.max(1, pitches.length - 1);
    osc.frequency.setValueAtTime(pitches[0] ?? 300, at);
    for (let i = 1; i < pitches.length; i++) {
      osc.frequency.linearRampToValueAtTime(pitches[i] ?? 300, at + i * step);
    }
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(mouth * 0.6, at);
    filter.frequency.linearRampToValueAtTime(mouth, at + length * 0.4);
    filter.frequency.linearRampToValueAtTime(mouth * 0.5, at + length);
    filter.Q.value = 4;
    osc.connect(filter).connect(this.#envelope(at, level, length + 0.05));
    osc.start(at);
    osc.stop(at + length + 0.1);
  }
}
