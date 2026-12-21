import { CameraGestures } from "./input/cameraGestures.ts";
import { OrbitCamera } from "./render/camera.ts";
import { QUALITY, pickQuality } from "./render/quality.ts";
import { GameRenderer } from "./render/renderer.ts";
import { TestScene } from "./render/scene.ts";
import { Clock } from "./sim/clock.ts";
import { Random } from "./sim/random.ts";
import type { DevOverlay } from "./ui/devOverlay.ts";

/** Seed for the test scene, so it looks the same on every load. */
const SCENE_SEED = 20261221;

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("index.html needs a <canvas id=game>");

const level = pickQuality(location.search, matchMedia("(pointer: coarse)").matches);
const quality = QUALITY[level];
const renderer = new GameRenderer(canvas, quality);
const view = new OrbitCamera();
const world = new TestScene(quality, new Random(SCENE_SEED));
const clock = new Clock();
new CameraGestures(canvas, view);

function resize(): void {
  const width = canvas?.clientWidth || innerWidth;
  const height = canvas?.clientHeight || innerHeight;
  renderer.resize(width, height, devicePixelRatio);
  view.resize(width / height);
}
window.addEventListener("resize", resize);
resize();
renderer.compile(world.scene, view.camera);

// Dev builds only: the overlay is its own chunk and is left out of production builds.
let overlay: DevOverlay | null = null;
if (process.env.NODE_ENV !== "production") {
  void import("./ui/devOverlay.ts").then(({ DevOverlay }) => {
    overlay = new DevOverlay(document.body, `quality: ${level}`);
  });
}

// Nothing to simulate yet: the sim steps are where world.step(dt) will run.
const step = (_dt: number): void => {};

let last = -1;
function frame(now: number): void {
  const elapsed = last < 0 ? 0 : (now - last) / 1000;
  last = now;

  clock.advance(elapsed, step);
  view.update(Math.min(elapsed, 0.1));
  // Draw between the last two steps, so motion is smooth at any frame rate.
  if (world.update(clock.time + clock.alpha * clock.step)) renderer.shadowsChanged();
  renderer.render(world.scene, view.camera);

  overlay?.frame(now, performance.now() - now, renderer.stats);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
