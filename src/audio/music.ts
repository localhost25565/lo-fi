import { Random } from "../sim/random.ts";

/**
 * Lo-fi music made while playing, never from audio files: warm electric-piano
 * chords, a round bass, a soft swung beat and now and then a few melody notes,
 * through a gentle filter with a faint vinyl crackle. Calm, but with enough
 * movement that it doesn't lull anyone to sleep (84 beats a minute, swung).
 * It plays a new arrangement of the same progressions each time round, and
 * at night the beat steps back.
 */

const BPM = 84;
const BEAT = 60 / BPM;
/** How far ahead notes are scheduled (s), and how often the scheduler wakes (ms). */
const AHEAD = 0.3;
const TICK_MS = 100;
/** Swing: the off-beat eighth comes this much of a beat late. */
const SWING = 0.12;

/** MIDI note number to frequency. */
function hz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** Chords as MIDI notes (voiced around middle C), with the bass root. */
type Chord = { root: number; notes: readonly number[] };

// F major: Fmaj9, Em7, Dm9, Cmaj7 / Bbmaj7, Am7, Gm9, C9 (sus).
const VERSE: readonly Chord[] = [
  { root: 41, notes: [57, 60, 64, 67] },
  { root: 40, notes: [55, 59, 62, 64] },
  { root: 38, notes: [53, 57, 60, 64] },
  { root: 36, notes: [55, 59, 62, 64] },
];
const BRIDGE: readonly Chord[] = [
  { root: 46, notes: [57, 62, 65, 69] },
  { root: 45, notes: [55, 60, 64, 67] },
  { root: 43, notes: [53, 58, 62, 65] },
  { root: 36, notes: [55, 58, 62, 65] },
];
/** F major pentatonic, for the melody. */
const MELODY = [72, 74, 77, 79, 81, 84] as const;

export class Music {
  #ctx: AudioContext;
  #out: GainNode;
  #drums: GainNode;
  #keys: GainNode;
  #noise: AudioBuffer;
  #crackle: AudioBufferSourceNode | null = null;
  #random = new Random(20_241);
  #timer: ReturnType<typeof setInterval> | null = null;
  /** Next sixteenth to schedule, and when it plays (context time). */
  #step = 0;
  #nextTime = 0;
  #section: readonly Chord[] = VERSE;
  #melodyLast = 2;

  constructor(ctx: AudioContext, destination: AudioNode, noise: AudioBuffer) {
    this.#ctx = ctx;
    this.#noise = noise;
    // Warmth: everything through a soft low-pass and a gentle compressor.
    const warm = ctx.createBiquadFilter();
    warm.type = "lowpass";
    warm.frequency.value = 4200;
    warm.Q.value = 0.4;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20;
    glue.ratio.value = 3;
    glue.attack.value = 0.02;
    glue.release.value = 0.3;
    this.#out = ctx.createGain();
    this.#out.gain.value = 0;
    this.#out.connect(warm).connect(glue).connect(destination);
    this.#drums = ctx.createGain();
    this.#drums.connect(this.#out);
    this.#keys = ctx.createGain();
    this.#keys.gain.value = 0.9;
    // Keys breathe a little (a slow tremolo), like an old electric piano.
    const tremolo = ctx.createOscillator();
    const depth = ctx.createGain();
    tremolo.frequency.value = 4.2;
    depth.gain.value = 0.08;
    tremolo.connect(depth).connect(this.#keys.gain);
    tremolo.start();
    this.#keys.connect(this.#out);
  }

  get playing(): boolean {
    return this.#timer !== null;
  }

  /** Fades in and starts scheduling. */
  start(): void {
    if (this.#timer) return;
    const now = this.#ctx.currentTime;
    this.#out.gain.cancelScheduledValues(now);
    this.#out.gain.setValueAtTime(this.#out.gain.value, now);
    this.#out.gain.linearRampToValueAtTime(0.55, now + 2.5);
    this.#nextTime = now + 0.1;
    this.#startCrackle();
    this.#timer = setInterval(() => this.#schedule(), TICK_MS);
    this.#schedule();
  }

  /** Fades out and stops scheduling. */
  stop(): void {
    if (!this.#timer) return;
    clearInterval(this.#timer);
    this.#timer = null;
    const now = this.#ctx.currentTime;
    this.#out.gain.cancelScheduledValues(now);
    this.#out.gain.setValueAtTime(this.#out.gain.value, now);
    this.#out.gain.linearRampToValueAtTime(0, now + 0.6);
    this.#crackle?.stop(now + 0.7);
    this.#crackle = null;
  }

  /** Daylight 0 (night) to 1 (day): the beat steps back at night. */
  setDaylight(daylight: number): void {
    this.#drums.gain.setTargetAtTime(0.35 + 0.65 * daylight, this.#ctx.currentTime, 2);
  }

  #startCrackle(): void {
    const ctx = this.#ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.#noise;
    source.loop = true;
    source.playbackRate.value = 0.5;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2400;
    band.Q.value = 0.7;
    const level = ctx.createGain();
    level.gain.value = 0.012;
    source.connect(band).connect(level).connect(this.#out);
    source.start();
    this.#crackle = source;
  }

  #schedule(): void {
    const ctx = this.#ctx;
    // Fell behind (the tab slept): start again from now rather than catch up.
    if (this.#nextTime < ctx.currentTime - 0.2) this.#nextTime = ctx.currentTime + 0.05;
    while (this.#nextTime < ctx.currentTime + AHEAD) {
      this.#play(this.#step, this.#nextTime);
      this.#step++;
      this.#nextTime += BEAT / 4;
    }
  }

  /** One sixteenth: 16 a bar, a chord a bar, four bars a section. */
  #play(step: number, at: number): void {
    const random = this.#random;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    if (inBar === 0 && bar % 4 === 0) {
      // Sections: verse, verse, bridge, verse.
      this.#section = bar % 16 === 8 ? BRIDGE : VERSE;
    }
    const chord = this.#section[bar % 4] ?? VERSE[0];
    if (!chord) return;
    // Off-beat eighths come a little late: the swing.
    const time = at + (inBar % 4 === 2 ? SWING * BEAT : 0);

    // Keys: the chord on beat one, and a softer push before beat three now and then.
    if (inBar === 0) this.#chord(chord, time, 0.11, BEAT * 3.2);
    if (inBar === 7 && random.chance(0.45)) this.#chord(chord, time, 0.06, BEAT * 1.2);

    // Bass: root on one, a fifth or the root again before three.
    if (inBar === 0) this.#bass(chord.root, time, BEAT * 1.6);
    if (inBar === 10) this.#bass(chord.root + (random.chance(0.4) ? 7 : 0), time, BEAT * 0.8);
    if (inBar === 14 && random.chance(0.3)) this.#bass(chord.root + 12, time, BEAT * 0.4);

    // Beat: kick on one and the "and" of two, snare on two and four, swung hats.
    if (inBar === 0 || inBar === 6 || (inBar === 9 && random.chance(0.35))) this.#kick(time);
    if (inBar === 4 || inBar === 12) this.#snare(time);
    if (inBar % 2 === 0) this.#hat(time, inBar % 4 === 0 ? 0.05 : 0.032);

    // Melody: a few notes some bars, resting others, stepping around the scale.
    if (bar % 2 === 1 && inBar % 2 === 0 && random.chance(0.32)) {
      const move = random.pick([-2, -1, -1, 1, 1, 2] as const);
      this.#melodyLast = Math.max(0, Math.min(MELODY.length - 1, this.#melodyLast + move));
      this.#bell(MELODY[this.#melodyLast] ?? 72, time, 0.05);
    }
  }

  #chord(chord: Chord, at: number, level: number, length: number): void {
    // A slight strum, low to high.
    for (let i = 0; i < chord.notes.length; i++) {
      this.#epiano(chord.notes[i] ?? 60, at + i * 0.012, level, length);
    }
  }

  /** An electric piano note: a round tone with a bell-like touch at the start. */
  #epiano(note: number, at: number, level: number, length: number): void {
    const ctx = this.#ctx;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.012);
    gain.gain.setTargetAtTime(level * 0.45, at + 0.05, 0.4);
    gain.gain.setTargetAtTime(0, at + length, 0.25);
    const body = ctx.createOscillator();
    body.type = "sine";
    body.frequency.value = hz(note);
    // Tine: a quiet overtone that fades fast.
    const tine = ctx.createOscillator();
    tine.type = "sine";
    tine.frequency.value = hz(note) * 4;
    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(0.25, at);
    tineGain.gain.setTargetAtTime(0, at, 0.08);
    // A touch of detune between chords keeps it from sounding too clean.
    body.detune.value = (this.#random.next() - 0.5) * 8;
    body.connect(gain);
    tine.connect(tineGain).connect(gain);
    gain.connect(this.#keys);
    const end = at + length + 1.2;
    body.start(at);
    tine.start(at);
    body.stop(end);
    tine.stop(end);
  }

  #bass(note: number, at: number, length: number): void {
    const ctx = this.#ctx;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = hz(note);
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.32, at + 0.015);
    gain.gain.setTargetAtTime(0.2, at + 0.05, 0.2);
    gain.gain.setTargetAtTime(0, at + length, 0.08);
    osc.connect(low).connect(gain).connect(this.#out);
    osc.start(at);
    osc.stop(at + length + 0.5);
  }

  #kick(at: number): void {
    const ctx = this.#ctx;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(110, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.42, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.32);
    osc.connect(gain).connect(this.#drums);
    osc.start(at);
    osc.stop(at + 0.35);
  }

  /** A soft, brushed snare: filtered noise with a little body. */
  #snare(at: number): void {
    const ctx = this.#ctx;
    const noise = this.#noiseBurst(at, 0.18);
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1800;
    band.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    noise.connect(band).connect(gain).connect(this.#drums);
  }

  #hat(at: number, level: number): void {
    const ctx = this.#ctx;
    const noise = this.#noiseBurst(at, 0.05);
    const high = ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 7000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.045);
    noise.connect(high).connect(gain).connect(this.#drums);
  }

  /** A soft bell for the melody: a sine with a gentle FM shimmer. */
  #bell(note: number, at: number, level: number): void {
    const ctx = this.#ctx;
    const carrier = ctx.createOscillator();
    carrier.frequency.value = hz(note);
    const mod = ctx.createOscillator();
    mod.frequency.value = hz(note) * 2;
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(hz(note) * 0.6, at);
    modGain.gain.setTargetAtTime(0, at, 0.15);
    mod.connect(modGain).connect(carrier.frequency);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.01);
    gain.gain.setTargetAtTime(0, at + 0.05, 0.35);
    carrier.connect(gain).connect(this.#out);
    carrier.start(at);
    mod.start(at);
    carrier.stop(at + 1.6);
    mod.stop(at + 1.6);
  }

  #noiseBurst(at: number, length: number): AudioBufferSourceNode {
    const source = this.#ctx.createBufferSource();
    source.buffer = this.#noise;
    // A different stretch of the noise each time.
    source.start(at, this.#random.range(0, 0.8), length + 0.02);
    return source;
  }
}
