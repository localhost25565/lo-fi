import { Raycaster, Vector2, Vector3 } from "three";
import { CameraGestures, type PointerTool } from "./input/cameraGestures.ts";
import { OrbitCamera } from "./render/camera.ts";
import { QUALITY, pickQuality } from "./render/quality.ts";
import { GameRenderer } from "./render/renderer.ts";
import { GameScene } from "./render/scene.ts";
import type { HabitatView } from "./render/views/habitatView.ts";
import { createHabitatView } from "./render/views/index.ts";
import { Clock } from "./sim/clock.ts";
import { createSandbox } from "./sim/sandbox.ts";
import type { DevOverlay } from "./ui/devOverlay.ts";
import { Hud, type Tool } from "./ui/hud.ts";
import { SignLayer } from "./ui/signs.ts";
import { TEXT } from "./ui/text.ts";

const DEV = process.env.NODE_ENV !== "production";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("index.html needs a <canvas id=game>");
const params = new URLSearchParams(location.search);

const level = pickQuality(location.search, matchMedia("(pointer: coarse)").matches);
const quality = QUALITY[level];
const renderer = new GameRenderer(canvas, quality);
const camera = new OrbitCamera();
const scene = new GameScene(quality);
const gestures = new CameraGestures(canvas, camera);

// The prototype starts from a fixed, seeded sandbox with all eight animals (saving comes later).
const world = createSandbox();
const firstHabitat =
  world.habitats[DEV ? Number(params.get("habitat") ?? 0) : 0] ?? world.habitats[0];
if (!firstHabitat) throw new Error("the sandbox has no habitats");

let view: HabitatView | null = null;
let opening = false;
let speed = DEV ? Math.max(1, Number(params.get("speed") ?? 1)) : 1;
let clock = new Clock({ maxStepsPerFrame: 5 * speed });
const signs = new SignLayer(document.body);

const hud = new Hud(document.body, world, firstHabitat, {
  selectTool,
  openHabitat: (id) => void openHabitat(id),
});

// Tools: what a tap or drag does on the habitat.
const raycaster = new Raycaster();
const ndc = new Vector2();
const hit = new Vector3();
function pickFloor(x: number, y: number): boolean {
  if (!view || !canvas) return false;
  ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera.camera);
  return view.pick(raycaster.ray, hit);
}

const scrubber = document.createElement("div");
scrubber.className = "scrubber";
scrubber.hidden = true;
document.body.append(scrubber);
const lastScrub = new Vector3();
let scrubbing = false;
let dirtAtStart = 0;

const tools: Record<Tool, PointerTool> = {
  feed: {
    tap(x, y) {
      if (!view || !pickFloor(x, y)) return;
      if (!world.feed(view.habitat.id, hit.x, hit.z)) hud.toast(TEXT.plentyOfFood);
    },
    dragStart: () => false,
    drag() {},
    dragEnd() {},
  },
  clean: {
    tap() {},
    // With Clean selected, every one-finger drag scrubs (two fingers still turn and zoom).
    dragStart(x, y) {
      if (!view) return false;
      scrubbing = false;
      dirtAtStart = view.habitat.dirt;
      this.drag(x, y);
      return true;
    },
    drag(x, y) {
      scrubber.hidden = false;
      scrubber.style.transform = `translate(${x}px, ${y}px)`;
      if (!view || !pickFloor(x, y)) {
        scrubbing = false;
        return;
      }
      if (scrubbing) world.clean(view.habitat.id, hit.distanceTo(lastScrub));
      lastScrub.copy(hit);
      scrubbing = true;
    },
    dragEnd() {
      scrubber.hidden = true;
      if (view && dirtAtStart > 0.05 && view.habitat.dirt === 0) hud.toast(TEXT.cleanDone);
      scrubbing = false;
    },
  },
};

function selectTool(tool: Tool | null): void {
  gestures.tool = tool ? tools[tool] : null;
  canvas?.classList.toggle("tool-feed", tool === "feed");
  canvas?.classList.toggle("tool-clean", tool === "clean");
  hud.setTool(tool);
}

/** Opens a habitat: loads its view (and its animals' model code) on demand, then frames it. */
async function openHabitat(id: string): Promise<void> {
  const habitat = world.habitat(id);
  if (!habitat || opening || view?.habitat === habitat) return;
  opening = true;
  document.body.classList.add("loading");
  try {
    const next = await createHabitatView(habitat, quality);
    view?.dispose();
    signs.clear();
    view = next;
    scene.show(next);
    const { target, distance, minDistance, maxDistance } = next.framing;
    camera.frame(target, distance, minDistance, maxDistance, true, next.displayWidth);
    scene.setDaylight(world.daylight);
    renderer.compile(scene.scene, camera.camera);
    renderer.shadowsChanged();
    hud.setHabitat(habitat);
  } finally {
    opening = false;
    document.body.classList.remove("loading");
  }
}

function resize(): void {
  const width = canvas?.clientWidth || innerWidth;
  const height = canvas?.clientHeight || innerHeight;
  renderer.resize(width, height, devicePixelRatio);
  camera.resize(width / height);
}
window.addEventListener("resize", resize);
resize();

// Dev builds only: the overlay and the speed control are their own chunks, left out of production.
let overlay: DevOverlay | null = null;
if (process.env.NODE_ENV !== "production") {
  void import("./ui/devOverlay.ts").then(({ DevOverlay }) => {
    overlay = new DevOverlay(document.body, `quality: ${level}`);
  });
  void import("./ui/devTools.ts").then(({ DevTools }) => {
    new DevTools(document.body, speed, (next) => {
      speed = next;
      clock = Clock.fromJSON(clock.toJSON(), { maxStepsPerFrame: 5 * speed });
    });
  });
}

const step = (dt: number): void => world.step(dt);

let last = -1;
function frame(now: number): void {
  const elapsed = last < 0 ? 0 : Math.min(0.25, (now - last) / 1000);
  last = now;

  clock.advance(elapsed * speed, step);
  if (world.events.length > 0) hud.readEvents(world.events);
  scene.setDaylight(world.daylight);
  view?.update(clock.alpha, elapsed, now / 1000, world.daylight);
  camera.update(Math.min(elapsed, 0.1));
  // Pets move all the time, so the one shadow map is redrawn every frame.
  renderer.shadowsChanged();
  renderer.render(scene.scene, camera.camera);
  signs.update(view, camera.camera, canvas?.clientWidth ?? 0, canvas?.clientHeight ?? 0);
  hud.update(now);

  overlay?.frame(now, performance.now() - now, renderer.stats);
  requestAnimationFrame(frame);
}

void openHabitat(firstHabitat.id).then(() => requestAnimationFrame(frame));
