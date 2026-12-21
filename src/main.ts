import { Raycaster, Vector2, Vector3 } from "three";
import { FOODS } from "./content/shop/catalog.ts";
import { CameraGestures, type PointerTool } from "./input/cameraGestures.ts";
import { OrbitCamera } from "./render/camera.ts";
import { QUALITY, pickQuality } from "./render/quality.ts";
import { GameRenderer } from "./render/renderer.ts";
import { GameScene } from "./render/scene.ts";
import type { HabitatView } from "./render/views/habitatView.ts";
import { HomeMapView } from "./render/views/homeMapView.ts";
import { createHabitatView } from "./render/views/index.ts";
import { decode, encode, fromSave, toSave } from "./save/codec.ts";
import { type Settings, loadSettings, saveSettings } from "./save/settings.ts";
import { deleteSave, readSave, writeSave } from "./save/storage.ts";
import { Clock } from "./sim/clock.ts";
import { FrameTimer } from "./sim/frameTimer.ts";
import type { HabitatKind } from "./sim/habitats/habitat.ts";
import { type Cell, freeCells } from "./sim/home/home.ts";
import { createSandbox } from "./sim/sandbox.ts";
import type { World } from "./sim/world.ts";
import type { DevOverlay } from "./ui/devOverlay.ts";
import { Hud, type Tool } from "./ui/hud.ts";
import { MapLabels } from "./ui/mapLabels.ts";
import type { Panel } from "./ui/panel.ts";
import { SignLayer } from "./ui/signs.ts";
import { FAIL_TEXT, TEXT } from "./ui/text.ts";

const DEV = process.env.NODE_ENV !== "production";
/** Real seconds between automatic saves while playing (it also saves on hide, close and purchases). */
const AUTOSAVE_SECONDS = 20;
/** How long the camera flies toward a cell before the habitat opens (ms). */
const FLY_MS = 380;
/** How many free cells the map offers when a new habitat is ready. */
const ADD_SPOTS = 3;

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("index.html needs a <canvas id=game>");
const params = new URLSearchParams(location.search);

// Settings: this device's own, kept apart from the save.
let settings: Settings = loadSettings();
const systemReduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const reduceMotion = (): boolean => settings.reduceMotion ?? systemReduceMotion.matches;
function applySettings(): void {
  document.documentElement.classList.toggle("reduce-motion", reduceMotion());
  camera.instant = reduceMotion();
}

const level = pickQuality(
  location.search,
  matchMedia("(pointer: coarse)").matches,
  settings.graphics,
);
const quality = QUALITY[level];
const renderer = new GameRenderer(canvas, quality);
const camera = new OrbitCamera();
const scene = new GameScene(quality);
const gestures = new CameraGestures(canvas, camera);
applySettings();
systemReduceMotion.addEventListener("change", applySettings);

// ---------- Loading and saving (on this device) ----------

/** The saved game, or a new one. A save that can't be read is kept aside, never overwritten silently. */
async function loadWorld(): Promise<World> {
  if (DEV && params.has("new")) return createSandbox();
  try {
    const bytes = await readSave();
    if (bytes) return fromSave(await decode(bytes));
  } catch (error) {
    console.error("Could not load the save; starting a new game.", error);
    try {
      localStorage.setItem("lo-fi:unreadable-save", "1");
    } catch {
      // Nothing more to do.
    }
  }
  return createSandbox();
}

const world = await loadWorld();
/** Dev builds only: the save as loaded and as last saved, to check saving by hand. */
const devState = { loaded: DEV ? JSON.stringify(toSave(world)) : "", lastSaved: "" };
let saving: Promise<unknown> = Promise.resolve();
let lastSave = 0;
let startingOver = false;

/** Saves the game (one save at a time, in order). */
function save(): Promise<unknown> {
  if (startingOver) return saving;
  lastSave = performance.now();
  const snapshot = toSave(world);
  if (DEV) devState.lastSaved = JSON.stringify(snapshot);
  saving = saving
    .then(() => encode(snapshot))
    .then(writeSave)
    .catch((error) => console.error("Could not save.", error));
  return saving;
}

// ---------- Views: the home map and habitats ----------

let view: HabitatView | null = null;
let opening = false;
const map = new HomeMapView(quality.detail);
let mode: "start" | "map" | "habitat" = "start";
let speed = DEV ? Math.max(1, Number(params.get("speed") ?? 1)) : 1;
let clock = new Clock({ maxStepsPerFrame: 5 * speed });
const timer = new FrameTimer();
const signs = new SignLayer(document.body);
const labels = new MapLabels(document.body, (key) => {
  if (key.startsWith("h:")) void openHabitat(key.slice(2));
  else if (key.startsWith("a:")) {
    const [q, r] = key.slice(2).split(",").map(Number);
    hud.openAdd({ q: q ?? 0, r: r ?? 0 });
  }
});

const panels = {
  shop: () =>
    import("./ui/shop.ts").then(
      ({ ShopPanel }) =>
        new ShopPanel(world, {
          habitat: () => view?.habitat ?? null,
          toast: (message) => hud.toast(message),
          changed,
          close: () => hud.closeSheet(),
        }),
    ),
  settings: () =>
    import("./ui/settingsPanel.ts").then(
      ({ SettingsPanel }) =>
        new SettingsPanel({
          settings: () => settings,
          change(next) {
            settings = next;
            saveSettings(settings);
            applySettings();
          },
          toast: (message) => hud.toast(message),
          startOver() {
            startingOver = true;
            void saving.then(deleteSave).finally(() => location.reload());
          },
        }),
    ),
} satisfies Record<string, () => Promise<Panel>>;

const hud = new Hud(document.body, world, {
  selectTool,
  openHabitat: (id) => void openHabitat(id),
  goHome: showMap,
  addHabitat,
  changed,
  loadPanel: (kind) => panels[kind](),
});

/** Something changed through the HUD: save, and redraw a habitat that was rebuilt. */
function changed(habitatId?: string): void {
  void save();
  if (habitatId && view?.habitat.id === habitatId) void openHabitat(habitatId, true);
  if (mode === "map") syncMap();
}

function addHabitat(kind: HabitatKind, cell: Cell): void {
  const result = world.addNewHabitat(kind, cell);
  if (!result.ok) {
    hud.toast(FAIL_TEXT[result.reason]);
    return;
  }
  void save();
  syncMap();
  void openHabitat(result.value.id);
}

/** Free cells to add a habitat in, while one is ready. */
function addCells(): Cell[] {
  // A few nearby spots to choose from (nearest the center first), not every free cell.
  return world.progress.habitatsReady > 0 ? freeCells(world.usedCells).slice(0, ADD_SPOTS) : [];
}

function syncMap(): void {
  map.sync(world.habitats, addCells());
}

/** The home map: every habitat drawn simply. */
function showMap(): void {
  if (mode === "map" || opening) return;
  mode = "map";
  view?.dispose();
  view = null;
  signs.clear();
  selectTool(null);
  syncMap();
  scene.show(map);
  const { target, distance, minDistance, maxDistance } = map.framing;
  camera.onZoomOut = null;
  camera.frame(target, distance, minDistance, maxDistance, false, map.displayWidth, 0.95, false);
  renderer.shadowsChanged();
  labels.visible = true;
  gestures.tool = mapTool;
  hud.setHabitat(null);
}

/**
 * Opens a habitat: the camera flies toward its cell, then its full view loads
 * (with its animals' model code, on demand) and is framed. Pinch out to go back.
 */
async function openHabitat(id: string, rebuild = false): Promise<void> {
  const habitat = world.habitat(id);
  if (!habitat || opening || (!rebuild && view?.habitat === habitat)) return;
  opening = true;
  document.body.classList.add("loading");
  try {
    if (mode === "map" && !reduceMotion()) {
      camera.frame(HomeMapView.center(habitat.cell).setY(0.5), 5, 3, 40, false, 0);
      await new Promise((resolve) => setTimeout(resolve, FLY_MS));
    }
    const next = await createHabitatView(habitat, quality);
    view?.dispose();
    signs.clear();
    view = next;
    mode = "habitat";
    labels.visible = false;
    gestures.tool = null;
    scene.show(next);
    if (!rebuild) {
      const { target, distance, minDistance, maxDistance } = next.framing;
      camera.frame(
        focusOnPets(next, target),
        distance,
        minDistance,
        maxDistance,
        true,
        next.displayWidth,
        0.42,
      );
    }
    camera.onZoomOut = showMap;
    scene.setDaylight(world.daylight);
    renderer.compile(scene.scene, camera.camera);
    renderer.shadowsChanged();
    hud.setHabitat(habitat);
  } finally {
    opening = false;
    document.body.classList.remove("loading");
  }
}

/** Frames toward where the pets are (across the habitat), so they aren't lost at the edge on phones. */
function focusOnPets(next: HabitatView, target: Vector3): Vector3 {
  const pets = next.habitat.animals.filter((a) => a.alive);
  if (pets.length === 0) return target;
  let x = 0;
  for (const pet of pets) x += pet.position.x;
  x = (x / pets.length) * next.scale;
  const half = next.displayWidth * 0.25;
  return target.clone().setX(Math.max(-half, Math.min(half, x * 0.6)));
}

// ---------- Tools: what a tap or drag does ----------

const raycaster = new Raycaster();
const ndc = new Vector2();
const hit = new Vector3();
function setRay(x: number, y: number): void {
  if (!canvas) return;
  ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera.camera);
}
function pickFloor(x: number, y: number): boolean {
  if (!view) return false;
  setRay(x, y);
  return view.pick(raycaster.ray, hit);
}

/** On the map: tap a cell to fly in, or a free cell to add a habitat. */
const mapTool: PointerTool = {
  tap(x, y) {
    if (opening) return;
    setRay(x, y);
    const target = map.pick(raycaster.ray.origin, raycaster.ray.direction);
    if (target?.type === "habitat") void openHabitat(target.id);
    else if (target?.type === "add") hud.openAdd(target.cell);
  },
  dragStart: () => false,
  drag() {},
  dragEnd() {},
};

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
      const result = world.feed(view.habitat.id, hit.x, hit.z);
      if (result === "full") hud.toast(TEXT.plentyOfFood);
      else if (result === "no-pets") hud.toast(TEXT.noPetsToFeed);
      else if (result === "no-food") {
        const kind = world.foodKind(view.habitat);
        if (kind) hud.toast(TEXT.outOfFood(FOODS[kind].name));
      }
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
  if (mode === "habitat") gestures.tool = tool ? tools[tool] : null;
  canvas?.classList.toggle("tool-feed", tool === "feed");
  canvas?.classList.toggle("tool-clean", tool === "clean");
  hud.setTool(tool);
}

function resize(): void {
  const width = canvas?.clientWidth || innerWidth;
  const height = canvas?.clientHeight || innerHeight;
  renderer.resize(width, height, devicePixelRatio);
  camera.resize(width / height);
}
window.addEventListener("resize", resize);
resize();

// ---------- Pausing while closed ----------

// Nothing happens while the game is hidden or closed: time stops, and the game is saved.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    timer.pause();
    void save();
  } else {
    timer.resume();
  }
});
window.addEventListener("pagehide", () => {
  timer.pause();
  void save();
});
window.addEventListener("pageshow", () => {
  if (!document.hidden) timer.resume();
});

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
  // For checking the game by hand: ?xp=2000 adds care XP once, to see level unlocks (dev only).
  const xp = Number(params.get("xp") ?? 0);
  if (xp > 0) world.progress.earn(xp);
  (window as unknown as { lofi: unknown }).lofi = {
    world,
    save,
    devState,
    camera,
    view: () => view,
  };
}

const step = (dt: number): void => world.step(dt);
let lastMapSync = 0;

function frame(now: number): void {
  const elapsed = timer.tick(now);

  clock.advance(elapsed * speed, step);
  if (world.events.length > 0) hud.readEvents(world.events);
  scene.setDaylight(world.daylight);
  const width = canvas?.clientWidth ?? 0;
  const height = canvas?.clientHeight ?? 0;
  if (mode === "habitat") {
    view?.update(clock.alpha, elapsed, now / 1000, world.daylight);
  } else {
    if (now - lastMapSync > 500) {
      lastMapSync = now;
      syncMap();
    }
    map.update(now / 1000, reduceMotion());
    labels.update(world, map, camera.camera, width, height);
  }
  camera.update(Math.min(elapsed || 1 / 60, 0.1));
  // Pets move all the time, so the one shadow map is redrawn every frame.
  renderer.shadowsChanged();
  renderer.render(scene.scene, camera.camera);
  signs.update(mode === "habitat" ? view : null, camera.camera, width, height);
  hud.update(now);
  if (!timer.paused && now - lastSave > AUTOSAVE_SECONDS * 1000) void save();

  overlay?.frame(now, performance.now() - now, renderer.stats);
  requestAnimationFrame(frame);
}

const startHabitat = DEV ? world.habitats[Number(params.get("habitat") ?? -1)] : undefined;
lastSave = performance.now();
if (startHabitat) await openHabitat(startHabitat.id);
else showMap();
requestAnimationFrame(frame);
