import { Raycaster, Vector2, Vector3 } from "three";
import { FOODS } from "./content/shop/catalog.ts";
import { CameraGestures, type PointerTool } from "./input/cameraGestures.ts";
import { OrbitCamera } from "./render/camera.ts";
import { deviceLevel, lowerDeviceLevel } from "./render/benchmark.ts";
import { QUALITY, type QualityLevel, pickQuality, stepDown } from "./render/quality.ts";
import { GameRenderer } from "./render/renderer.ts";
import { GameScene } from "./render/scene.ts";
import type { HabitatView } from "./render/views/habitatView.ts";
import { HomeMapView } from "./render/views/homeMapView.ts";
import { createHabitatView } from "./render/views/index.ts";
import { decode, encode, fromSave, toSave } from "./save/codec.ts";
import { type Settings, loadSettings, saveSettings } from "./save/settings.ts";
import { deleteSave, keepAside, readSave, writeSave } from "./save/storage.ts";
import { Clock } from "./sim/clock.ts";
import { FrameTimer } from "./sim/frameTimer.ts";
import type { HabitatKind } from "./sim/habitats/habitat.ts";
import { type Cell, freeCells } from "./sim/home/home.ts";
import { createNewGame } from "./sim/newGame.ts";
import type { World } from "./sim/world.ts";
import type { BuildMode } from "./ui/build.ts";
import type { ControlOverlay } from "./ui/control.ts";
import { isTouch } from "./ui/touch.ts";
import type { FirstLaunch, LaunchHost } from "./ui/firstLaunch.ts";
import type { PetLookScreen } from "./ui/petLook.ts";
import type { Tour, TourSignal } from "./ui/tour.ts";
import type { DevOverlay } from "./ui/devOverlay.ts";
import type { PlayerRef } from "../shared/protocol.ts";
import { hasDeviceAccount } from "./net/device.ts";
import type { GameAudio } from "./audio/audio.ts";
import { cue, petCue, setAudio } from "./audio/cue.ts";
// Listens from the start, so Settings knows about a version downloaded in the background.
import "./pwa/update.ts";
import type { Online, OnlineEvent } from "./net/online.ts";
import type { FriendsPanel } from "./ui/friendsPanel.ts";
import type { VisitBar } from "./ui/visit.ts";
import { Hud, type Sheet, type Tool } from "./ui/hud.ts";
import { MapLabels } from "./ui/mapLabels.ts";
import type { Panel } from "./ui/panel.ts";
import { SignLayer } from "./ui/signs.ts";
import { FAIL_TEXT, ONLINE_TEXT, TEXT } from "./text/ui.ts";

const DEV = process.env.NODE_ENV !== "production";
/** Real seconds between automatic saves while playing (it also saves on hide, close and purchases). */
const AUTOSAVE_SECONDS = 20;
/** How long the camera flies toward a cell before the habitat opens (ms). */
const FLY_MS = 380;
/** The angle a floating habitat (cage, tank) opens from: the front, a little to the side (radians). */
const FRONT_YAW = 0.35;
/** How many free cells the map offers when a new habitat is ready. */
const ADD_SPOTS = 3;
/** How often to look for the game's server again while it can't be reached (ms). */
const PROBE_MS = 60_000;

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("index.html needs a <canvas id=game>");
canvas.setAttribute("aria-label", TEXT.gameView);

/**
 * The online server's address. Production builds take it from LOFI_SERVER at
 * build time (none: no online features). Dev builds use the one set in the debug
 * panel (remembered), else a local server on port 8787.
 */
function serverUrl(): string {
  if (process.env.NODE_ENV !== "production") {
    try {
      return localStorage.getItem("lo-fi:server") ?? "http://localhost:8787";
    } catch {
      return "http://localhost:8787";
    }
  }
  return process.env.LOFI_SERVER ?? "";
}
const SERVER = serverUrl();

// Settings: this device's own, kept apart from the save.
let settings: Settings = loadSettings();
const systemReduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const reduceMotion = (): boolean => settings.reduceMotion ?? systemReduceMotion.matches;
function applySettings(): void {
  const root = document.documentElement;
  root.classList.toggle("reduce-motion", reduceMotion());
  root.dataset.motion = reduceMotion() ? "reduce" : "full";
  root.dataset.text = settings.text;
  camera.instant = reduceMotion();
  audio?.setVolumes(settings.music, settings.effects);
  if (!audio && gestured && (settings.music > 0 || settings.effects > 0)) startAudio();
}

// ---------- Sound (made in code; silent until the player's first touch, click or key) ----------

let audio: GameAudio | null = null;
let audioContext: AudioContext | null = null;
let gestured = false;

/**
 * Starts sound. Browsers only let sound start inside a gesture, so the
 * context is made right here (synchronously); the sound code loads after.
 */
function startAudio(): void {
  if (audioContext || (settings.music === 0 && settings.effects === 0)) return;
  try {
    audioContext = new AudioContext({ latencyHint: "interactive" });
  } catch {
    return; // No Web Audio: the game plays silently.
  }
  const ctx = audioContext;
  void import("./audio/audio.ts").then(({ GameAudio }) => {
    audio = new GameAudio(ctx);
    setAudio(audio);
    audio.setVolumes(settings.music, settings.effects);
    // Sound can start on the first-launch screens, before the world exists:
    // the game loop tells it the time of day (see lastAudioSync).
  });
}

function onGesture(): void {
  gestured = true;
  if (!audioContext) startAudio();
  else if (audioContext.state !== "running" && !document.hidden) void audio?.resume();
}
for (const type of ["pointerdown", "keydown", "touchend"] as const) {
  window.addEventListener(type, onGesture, { capture: true, passive: true });
}

// Every button gives a soft tap (tools a toggle); sounds are never needed to play.
document.addEventListener(
  "click",
  (event) => {
    const target = event.target instanceof Element ? event.target.closest("button") : null;
    if (!target || target.disabled) return;
    cue(target.closest(".bottom-bar") ? "toggle" : "tap");
  },
  { capture: true },
);

const coarsePointer = matchMedia("(pointer: coarse)").matches;
/** The graphics setting the device check picked (only checked when the player hasn't chosen one). */
const autoLevel = (): QualityLevel => deviceLevel(coarsePointer).level;
let level = pickQuality(settings.graphics, settings.graphics ? null : autoLevel());
let quality = QUALITY[level];
const renderer = new GameRenderer(canvas, quality);
// Still under 60 fps at the lowest resolution: on Auto, step the setting down (and remember it).
renderer.onStruggle = () => {
  if (settings.graphics !== null || level === "low") return;
  const lower = stepDown(level);
  lowerDeviceLevel(lower);
  setGraphics(lower);
};

/** Switches the graphics setting while playing; the habitat on screen is rebuilt at its detail. */
function setGraphics(next: QualityLevel): void {
  if (next === level) return;
  level = next;
  quality = QUALITY[next];
  renderer.setQuality(quality);
  scene.setQuality(quality);
  overlay?.setLabel(`quality: ${level}`);
  if (view && mode === "habitat") void openHabitat(view.habitat.id, true);
}
const camera = new OrbitCamera();
const scene = new GameScene(quality);
/** The product tour while it runs (its own chunk, loaded only when needed). */
let tour: Tour | null = null;
function tourSignal(signal: TourSignal): void {
  tour?.signal(signal);
}

// Turning and zooming also tell the tour the player has looked around.
const gestures = new CameraGestures(canvas, {
  orbit(dx, dy) {
    // The character stands on a turntable: it only spins, and the camera stays put.
    if (launch?.stage) return launch.stage.turn(dx);
    camera.orbit(dx, dy);
    tourSignal("look");
  },
  zoom(factor) {
    if (launch?.stage) return;
    camera.zoom(factor);
    tourSignal("look");
  },
});
applySettings();
systemReduceMotion.addEventListener("change", applySettings);

function resize(): void {
  const width = canvas?.clientWidth || innerWidth;
  const height = canvas?.clientHeight || innerHeight;
  renderer.resize(width, height, devicePixelRatio);
  camera.resize(width / height);
}
window.addEventListener("resize", resize);
resize();

// ---------- Loading and saving (on this device) ----------

/**
 * The saved game, or null for a new one. A save that can't be read is kept
 * aside, never overwritten silently.
 */
async function loadWorld(): Promise<World | null> {
  let bytes: Uint8Array | null = null;
  try {
    bytes = await readSave();
    if (bytes) return fromSave(await decode(bytes));
  } catch (error) {
    console.error("Could not load the save; starting a new game.", error);
    try {
      // The new game saves over it: keep the old one apart first (a newer game can read it).
      if (bytes) await keepAside(bytes);
      localStorage.setItem("lo-fi:unreadable-save", "1");
    } catch {
      // Nothing more to do.
    }
  }
  return null;
}

// ---------- First launch and the character screen ----------

/** The character stage on screen (first launch, or changing the look from Settings), or a pet's. */
let launch: FirstLaunch | PetLookScreen | null = null;

/** Frames the character in the space the screen's panel leaves free. */
function frameStage(): void {
  const stage = launch?.stage;
  if (!stage) return;
  const wide = innerWidth >= 760;
  const yaw = 0.32;
  camera.setYaw(yaw, true);
  if (wide) {
    // The panel is on the right: center the character in the rest.
    const distance = 2.7;
    const halfWidth = Math.tan((45 * Math.PI) / 360) * distance * (innerWidth / innerHeight);
    const free = (innerWidth - Math.min(440, innerWidth * 0.45)) / innerWidth;
    const shift = (1 - free) * halfWidth;
    const target = new Vector3(Math.cos(yaw) * shift, 0.78, -Math.sin(yaw) * shift);
    camera.frame(target, distance, 1.6, 4.5, true, 0, 0.14);
  } else {
    // The panel is at the bottom: the character stands in the top part.
    camera.frame(new Vector3(0, -0.43, 0), 4.5, 2.5, 6, true, 0, 0.14);
  }
}

const launchHost: LaunchHost = {
  quality,
  showStage(stage) {
    if (!stage) {
      scene.clear();
      return;
    }
    scene.show(stage);
    scene.setDaylight(1);
    frameStage();
    renderer.compile(scene.scene, camera.camera);
    renderer.shadowsChanged();
  },
};
window.addEventListener("resize", frameStage);

/** Draws the character stage before the game exists (first launch only). */
function launchLoop(now: number): void {
  if (!launch) return;
  const elapsed = Math.min(0.1, (now - lastLaunchFrame) / 1000);
  lastLaunchFrame = now;
  launch.stage?.update(now / 1000, reduceMotion());
  camera.update(elapsed);
  renderer.shadowsChanged();
  renderer.render(scene.scene, camera.camera);
  requestAnimationFrame(launchLoop);
}
let lastLaunchFrame = performance.now();

/** A fresh seed for a new game (the browser picks it; the game itself only uses the seeded random). */
function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

/**
 * First launch: the name, a favorite kind of pet and the character, then a
 * new game with one pet of that kind. A save from before first launch keeps
 * its pets and only asks for the name and look.
 */
async function firstLaunch(old: World | null): Promise<World> {
  document.body.classList.add("launching");
  const { FirstLaunch } = await import("./ui/firstLaunch.ts");
  launch = new FirstLaunch(launchHost);
  const screens = launch;
  requestAnimationFrame(launchLoop);
  const result = await screens.run(!old, old?.player.name, old?.player.look);
  launch = null;
  document.body.classList.remove("launching");
  if (old) {
    old.player.setName(result.name);
    old.player.look = result.look;
    return old;
  }
  return createNewGame({
    seed: newSeed(),
    kind: result.kind ?? "cat",
    name: result.name,
    look: result.look,
  });
}

/** The online client, once loaded (declared early: saving reads it mid-trade). */
let online: Online | null = null;
const loaded = await loadWorld();
const isNewGame = !loaded || !loaded.player.name;
const world = isNewGame ? await firstLaunch(loaded) : loaded;
/** Dev builds only: the save as loaded and as last saved, to check saving by hand. */
const devState = { loaded: DEV ? JSON.stringify(toSave(world)) : "", lastSaved: "" };
let saving: Promise<unknown> = Promise.resolve();
let lastSave = 0;
let startingOver = false;

/**
 * Replaces this device's game with another save (the cloud's) and restarts.
 * Nothing saves over it on the way out.
 */
async function replaceSave(bytes: Uint8Array, reason: "newer" | "linked"): Promise<void> {
  startingOver = true;
  await saving;
  await writeSave(bytes);
  try {
    sessionStorage.setItem("lo-fi:notice", reason);
  } catch {
    // No message after the restart, that's all.
  }
  location.reload();
}

/** Erases this device's game and restarts at first launch. */
function startOver(): void {
  startingOver = true;
  void saving.then(deleteSave).finally(() => location.reload());
}

/** Saves the game (one save at a time, in order). */
function save(): Promise<unknown> {
  if (startingOver) return saving;
  lastSave = performance.now();
  // Mid-trade, the game as it was before the goods left (see Online.heldSave).
  const snapshot = online?.heldSave ?? toSave(world);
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
let mode: "start" | "map" | "habitat" | "character" = "start";
/** Game speed: always 1, except from the debug panel. */
let speed = 1;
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
          place: (itemId) => void startBuild(itemId),
        }),
    ),
  settings: () =>
    import("./ui/settingsPanel.ts").then(
      ({ SettingsPanel }) =>
        new SettingsPanel({
          settings: () => settings,
          change(next) {
            const graphicsBefore = settings.graphics;
            settings = next;
            saveSettings(settings);
            applySettings();
            if (next.graphics !== graphicsBefore) {
              const target = next.graphics ?? autoLevel();
              // Smoothed edges (antialiasing) can only change when the game starts.
              const restart = QUALITY[target].antialias !== renderer.startedAntialias;
              setGraphics(target);
              hud.toast(restart ? TEXT.graphicsRestart : TEXT.graphicsApplied);
            }
          },
          toast: (message) => hud.toast(message),
          startOver,
          restart: () => void save().finally(() => location.reload()),
          playerName: () => world.player.name,
          rename(name) {
            const check = world.player.setName(name);
            if (check.ok) {
              void save();
              void online?.rename(check.name).then((result) => {
                if (!result.ok && result.reason === "name") hud.toast(ONLINE_TEXT.cantReach);
              });
            }
            return check;
          },
          onlineAvailable: () => onlineAvailable,
          onlineAccount: () => void openOnlineAccount(),
          editCharacter: () => void editCharacter(),
          replayTour: () => {
            world.player.replayTour();
            void save();
            hud.closeSheet();
            void startTour();
          },
        }),
    ),
  friends: () =>
    Promise.all([loadOnline(), import("./ui/friendsPanel.ts")]).then(
      ([client, { FriendsPanel }]) => {
        friendsPanel = new FriendsPanel({
          online: client,
          world,
          toast: (message) => hud.toast(message),
          visit: (player, save) => void startVisit(player, save),
          changed: () => changed(view?.habitat.id),
        });
        return friendsPanel;
      },
    ),
} satisfies Record<string, () => Promise<Panel>>;

const hud = new Hud(document.body, world, {
  selectTool,
  openHabitat: (id) => void openHabitat(id),
  goHome: () => (visit ? leaveVisit() : showMap()),
  addHabitat,
  changed,
  loadPanel: (kind) => panels[kind](),
  opened: (kind: Sheet["kind"] | "none") => tourSignal(`sheet:${kind}`),
  tipsAllowed: () => !tour,
  control: (id) => void takeControl(id),
  customize: (id) => void editPet(id),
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
  if (mode === "map" || opening || launch) return;
  mode = "map";
  releaseControl();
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
  tourSignal("home");
}

/**
 * Opens a habitat: the camera flies toward its cell, then its full view loads
 * (with its animals' model code, on demand) and is framed. Pinch out to go back.
 */
async function openHabitat(id: string, rebuild = false): Promise<void> {
  const habitat = (visit?.world ?? world).habitat(id);
  if (!habitat || opening || (!rebuild && view?.habitat === habitat)) return;
  opening = true;
  document.body.classList.add("loading");
  try {
    if (mode === "map" && !reduceMotion()) {
      camera.frame(HomeMapView.center(habitat.cell).setY(0.5), 5, 3, 40, false, 0);
      await new Promise((resolve) => setTimeout(resolve, FLY_MS));
    }
    const next = await createHabitatView(habitat, quality);
    if (!rebuild) releaseControl();
    view?.dispose();
    signs.clear();
    view = next;
    mode = "habitat";
    labels.visible = false;
    gestures.tool = visit ? viewTool : currentTool ? tools[currentTool] : lookTool;
    scene.show(next);
    if (!rebuild) {
      const { target, distance, minDistance, maxDistance } = next.framing;
      if (next.floating) camera.setYaw(FRONT_YAW, true);
      camera.frame(
        next.floating ? target : focusOnPets(next, target),
        distance,
        minDistance,
        maxDistance,
        true,
        next.frameWidth,
        0.42,
        !next.floating,
      );
    }
    camera.onZoomOut = visit ? leaveVisit : showMap;
    scene.setDaylight(world.daylight);
    renderer.compile(scene.scene, camera.camera);
    renderer.shadowsChanged();
    if (!visit) hud.setHabitat(habitat);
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

/** Visiting a friend: look only (drag to turn, pinch to zoom); taps do nothing. */
const viewTool: PointerTool = {
  tap() {},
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

/** No tool: tap a pet to play as it, or flick a ball or a swing. */
const lookTool: PointerTool = {
  tap(x, y) {
    if (!view) return;
    setRay(x, y);
    const animal = view.pickAnimal(raycaster.ray);
    if (world.controlled) {
      // Tapping the pet again hands it back.
      if (animal === world.controlled) releaseControl();
      return;
    }
    if (animal) {
      void takeControl(animal.id);
      return;
    }
    const item = view.pickItem(raycaster.ray);
    const body = item?.body;
    if (!item || !body) return;
    // Away from the camera, harder in a bigger home.
    const dir = raycaster.ray.direction;
    const length = Math.hypot(dir.x, dir.z) || 1;
    const push = Math.max(0.4, Math.min(3, view.habitat.spec.width * 0.35));
    if (body.spec.type === "hinge") {
      world.pushItem(view.habitat.id, item.id, (dir.x / length) * 3, 0);
    } else {
      world.pushItem(view.habitat.id, item.id, (dir.x / length) * push, (dir.z / length) * push);
    }
  },
  dragStart: () => false,
  drag() {},
  dragEnd() {},
};

let brushing: { id: string; before: number } | null = null;
const lastBrush = new Vector3();
let brushPicked = false;

/** Picks the point under the finger at a pet's height (brush strokes move over its back). */
function pickAtPet(x: number, y: number, height: number): boolean {
  if (!view) return false;
  setRay(x, y);
  return view.pickAt(raycaster.ray, height, hit);
}

let build: BuildMode | null = null;
let currentTool: Tool | null = null;

/** Build mode's code, loaded the first time it's needed. */
async function loadBuild(): Promise<BuildMode> {
  if (build) return build;
  const { BuildMode } = await import("./ui/build.ts");
  build = new BuildMode(document.body, {
    world,
    view: () => view,
    pick(x, y, height, out) {
      if (!view) return false;
      setRay(x, y);
      if (!view.pickAt(raycaster.ray, height, hit)) return false;
      out.x = hit.x;
      out.z = hit.z;
      return true;
    },
    pickItem(x, y) {
      if (!view) return null;
      setRay(x, y);
      return view.pickItem(raycaster.ray);
    },
    toast: (message) => hud.toast(message),
    changed: () => {
      cue("place");
      void save();
    },
    close: () => selectTool(null),
  });
  return build;
}

/** Opens Build, placing a just-bought item if given. */
async function startBuild(itemId?: string): Promise<void> {
  if (!view) {
    hud.toast(TEXT.boughtItem(itemId ?? ""));
    return;
  }
  const builder = await loadBuild();
  selectTool("build");
  builder.open();
  if (itemId) builder.place(itemId);
}

const tools: Record<Tool, PointerTool> = {
  build: {
    tap: (x, y) => build?.tool.tap(x, y),
    dragStart: (x, y) => build?.tool.dragStart(x, y) ?? false,
    drag: (x, y) => build?.tool.drag(x, y),
    dragEnd: () => build?.tool.dragEnd(),
  },
  brush: {
    tap() {},
    // A drag that starts on a pet with a coat brushes it; elsewhere it turns the camera.
    dragStart(x, y) {
      if (!view) return false;
      setRay(x, y);
      const animal = view.pickAnimal(raycaster.ray);
      const need = animal?.need("grooming");
      if (!animal || !need) return false;
      brushing = { id: animal.id, before: need.value };
      brushPicked = false;
      this.drag(x, y);
      return true;
    },
    drag(x, y) {
      scrubber.hidden = false;
      scrubber.style.transform = `translate(${x}px, ${y}px)`;
      const animal = brushing ? world.animal(brushing.id) : undefined;
      if (!animal) return;
      const height = animal.position.y + animal.breed.length * animal.size * 0.35;
      if (!pickAtPet(x, y, height)) {
        brushPicked = false;
        return;
      }
      if (brushPicked) {
        world.brush(animal.id, hit.distanceTo(lastBrush));
        cue("brush", 0.16);
      }
      lastBrush.copy(hit);
      brushPicked = true;
    },
    dragEnd() {
      scrubber.hidden = true;
      const animal = brushing ? world.animal(brushing.id) : undefined;
      const need = animal?.need("grooming");
      if (animal && need && brushing && brushing.before < 0.95 && need.value >= 1) {
        hud.toast(TEXT.brushed(animal.name));
        void save();
      }
      brushing = null;
    },
  },
  feed: {
    tap(x, y) {
      if (!view || !pickFloor(x, y)) return;
      const result = world.feed(view.habitat.id, hit.x, hit.z);
      if (result === "fed") {
        cue("feed");
        tourSignal("fed");
      } else if (result === "full") hud.toast(TEXT.plentyOfFood);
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
      if (scrubbing) {
        world.clean(view.habitat.id, hit.distanceTo(lastScrub));
        cue("scrub", 0.14);
      }
      lastScrub.copy(hit);
      scrubbing = true;
    },
    dragEnd() {
      scrubber.hidden = true;
      if (scrubbing) tourSignal("scrubbed");
      if (view && dirtAtStart > 0.05 && view.habitat.dirt === 0) hud.toast(TEXT.cleanDone);
      scrubbing = false;
    },
  },
};

function selectTool(tool: Tool | null): void {
  if (tool && world.controlled) releaseControl();
  const was = currentTool;
  currentTool = tool;
  if (mode === "habitat") gestures.tool = tool ? tools[tool] : lookTool;
  canvas?.classList.toggle("tool-feed", tool === "feed");
  canvas?.classList.toggle("tool-clean", tool === "clean" || tool === "brush");
  if (tool === "build" && was !== "build") {
    void loadBuild().then((builder) => {
      if (currentTool === "build") builder.open();
    });
  } else if (tool !== "build" && was === "build") {
    build?.close();
  }
  hud.setTool(tool);
  tourSignal(`tool:${tool ?? "none"}`);
}

// ---------- Keyboard: every tool and the camera work without a pointer ----------

/** A tool used from the keyboard (E): feeds, scrubs or brushes a little each press (hold to keep going). */
function useToolByKey(tool: Tool): void {
  if (!view) return;
  const habitat = view.habitat;
  if (tool === "feed") {
    // Near the pets (or the middle), a little to one side each time so portions don't stack.
    const pets = habitat.animals.filter((a) => a.alive && !a.away);
    let x = 0;
    let z = 0;
    for (const pet of pets) {
      x += pet.position.x / pets.length;
      z += pet.position.z / pets.length;
    }
    const spread = Math.min(habitat.spec.width, habitat.spec.depth) * 0.15;
    const angle = habitat.food.filter((f) => f.active).length * 2.4;
    const result = world.feed(
      habitat.id,
      x + Math.cos(angle) * spread,
      z + Math.sin(angle) * spread,
    );
    if (result === "fed") {
      cue("feed");
      tourSignal("fed");
    } else if (result === "full") hud.toast(TEXT.plentyOfFood);
    else if (result === "no-pets") hud.toast(TEXT.noPetsToFeed);
    else if (result === "no-food") {
      const kind = world.foodKind(habitat);
      if (kind) hud.toast(TEXT.outOfFood(FOODS[kind].name));
    }
  } else if (tool === "clean") {
    const before = habitat.dirt;
    world.clean(habitat.id, 0.6);
    cue("scrub", 0.14);
    tourSignal("scrubbed");
    if (before > 0 && habitat.dirt === 0) hud.toast(TEXT.cleanDone);
  } else if (tool === "brush") {
    const pet = habitat.animals.find((a) => a.alive && (a.need("grooming")?.value ?? 1) < 0.999);
    if (!pet) {
      hud.toast(TEXT.noBrushing);
      return;
    }
    world.brush(pet.id, 0.5);
    cue("brush", 0.16);
    if ((pet.need("grooming")?.value ?? 0) >= 1) {
      hud.toast(TEXT.brushed(pet.name));
      void save();
    }
  }
}

// iPhones ignore the page's no-zoom setting: stop their pinch here (style.css stops the double tap).
document.addEventListener("gesturestart", (event) => event.preventDefault());

window.addEventListener("keydown", (event) => {
  const target = event.target;
  if (target instanceof HTMLElement && target.closest("input, textarea, select")) return;
  if (world.controlled || launch || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (
    (key === "e" || key === "E") &&
    mode === "habitat" &&
    currentTool &&
    currentTool !== "build"
  ) {
    event.preventDefault();
    useToolByKey(currentTool);
    return;
  }
  // The camera: arrows turn it (unless a control has focus), + and - zoom.
  const onPage = !(target instanceof HTMLElement) || target === document.body || target === canvas;
  if (mode === "character" || (build?.selected && mode === "habitat")) return;
  const step = 0.06;
  if (onPage && key === "ArrowLeft") camera.orbit(-step, 0);
  else if (onPage && key === "ArrowRight") camera.orbit(step, 0);
  else if (onPage && key === "ArrowUp") camera.orbit(0, step);
  else if (onPage && key === "ArrowDown") camera.orbit(0, -step);
  else if (key === "+" || key === "=") camera.zoom(1 / 1.15);
  else if (key === "-" || key === "_") camera.zoom(1.15);
  else return;
  event.preventDefault();
  tourSignal("look");
});

// ---------- Playing as a pet ----------

let control: ControlOverlay | null = null;
const follow = new Vector3();
/** Where the camera looked from before the player took a pet: it turns back on leaving. */
let yawBeforeControl = 0;

/** The player takes control of a pet in the habitat on screen. */
async function takeControl(id: string): Promise<void> {
  const animal = world.animal(id);
  if (!view || !animal || animal.habitat !== view.habitat) return;
  const result = world.control(id);
  if (!result.ok) {
    hud.toast(FAIL_TEXT[result.reason]);
    return;
  }
  if (currentTool) selectTool(null);
  if (!control) {
    const { ControlOverlay } = await import("./ui/control.ts");
    control = new ControlOverlay(document.body, {
      leave: releaseControl,
      special: () => {
        const pet = world.controlled;
        world.special();
        // A hungry, tired or sick pet can't do its trick: no happy sound either.
        if (pet && !pet.controlLimit && pet.specialLeft <= 0) petCue(pet.breed.kind);
      },
    });
  }
  if (world.controlled !== animal) return;
  yawBeforeControl = camera.yaw;
  control.show(animal, isTouch() ? settings.stick : "left");
  // Small phones have no room for the hint beside the controls: say it once.
  if (innerWidth <= 420 && !tour) hud.toast(control.hint);
  petCue(animal.breed.kind);
  hud.setControlling(true);
  document.body.classList.add("controlling");
  camera.onZoomOut = null;
  tourSignal("controlled");
}

/** Hands the pet back to its own choices, and frames the habitat again. */
function releaseControl(): void {
  if (!control?.active && !world.controlled) return;
  world.release();
  control?.hide();
  hud.setControlling(false);
  document.body.classList.remove("controlling");
  if (view && mode === "habitat") {
    const { target, distance, minDistance, maxDistance } = view.framing;
    camera.frame(
      target,
      distance,
      minDistance,
      maxDistance,
      false,
      view.frameWidth,
      0.42,
      !view.floating,
    );
    // Following the pet swung the camera round, maybe behind a wall: turn back.
    camera.setYaw(yawBeforeControl);
    camera.onZoomOut = showMap;
  }
  void save();
  tourSignal("released");
}

/** Steers the pet from the stick (relative to the camera) and keeps the camera behind it. */
function updateControl(dt: number): void {
  if (!control?.active) return;
  const animal = world.controlled;
  if (!animal || !view || animal.habitat !== view.habitat) {
    releaseControl();
    return;
  }
  control.update();
  const { x, y } = control.input;
  const yaw = camera.yaw;
  // Up on the stick is away from the camera; right is the camera's right.
  world.steer(Math.cos(yaw) * x - Math.sin(yaw) * y, -Math.sin(yaw) * x - Math.cos(yaw) * y);
  const length = animal.breed.length * animal.size;
  follow.set(animal.position.x, animal.position.y + length * 0.5, animal.position.z);
  view.toDisplay(follow);
  const distance = Math.max(2.2, Math.min(9, length * view.scale * 5));
  // Low behind small pets; under water in a tank, nearly level.
  const pitch = view.habitat.kind === "tank" ? 0.12 : length < 0.4 ? 0.22 : 0.32;
  const moving = Math.hypot(x, y) > 0.2 && y > -0.5;
  camera.follow(follow, distance, pitch, animal.heading + Math.PI, moving ? 1.4 : 0, dt);
}

// ---------- Pausing while closed ----------

// Nothing happens while the game is hidden or closed: time stops, and the game is saved.
document.addEventListener("visibilitychange", () => {
  audio?.setHidden(document.hidden);
  if (document.hidden) {
    timer.pause();
    void save();
  } else {
    timer.resume();
    online?.wake();
    if (!onlineAvailable) void probeServer();
  }
});
window.addEventListener("online", () => {
  online?.wake();
  if (!onlineAvailable) void probeServer();
});
window.addEventListener("pagehide", () => {
  timer.pause();
  void save();
});
window.addEventListener("pageshow", () => {
  if (!document.hidden) timer.resume();
});

// Dev builds only: the debug panel and the stats overlay are their own chunks, left out of production.
let overlay: DevOverlay | null = null;
if (process.env.NODE_ENV !== "production") {
  void Promise.all([import("./ui/debugPanel.ts"), import("./ui/devOverlay.ts")]).then(
    ([{ DebugPanel }, { DevOverlay }]) => {
      new DebugPanel(document.body, {
        world,
        habitat: () => (mode === "habitat" && !visit ? (view?.habitat ?? null) : null),
        open(id) {
          if (visit) leaveVisit();
          void openHabitat(id);
        },
        home: () => (visit ? leaveVisit() : showMap()),
        speed: () => speed,
        setSpeed(next) {
          speed = next;
          clock = Clock.fromJSON(clock.toJSON(), { maxStepsPerFrame: 5 * speed });
        },
        showStats(show) {
          overlay?.dispose();
          overlay = show ? new DevOverlay(document.body, `quality: ${level}`) : null;
        },
        newGame: startOver,
        async testWorld() {
          const { createSandbox } = await import("./sim/sandbox.ts");
          const sandbox = createSandbox();
          sandbox.player.setName("Tester");
          sandbox.player.skipTour();
          startingOver = true;
          await saving;
          await writeSave(await encode(toSave(sandbox)));
          location.reload();
        },
        server: () => SERVER,
        setServer(url) {
          if (url) localStorage.setItem("lo-fi:server", url);
          else localStorage.removeItem("lo-fi:server");
          void save().finally(() => location.reload());
        },
      });
    },
  );
  (window as unknown as { lofi: unknown }).lofi = {
    world,
    save,
    devState,
    camera,
    view: () => view,
    online: () => online,
  };
}

const step = (dt: number): void => {
  world.step(dt);
  // A friend's home keeps living while visited (a copy: nothing is saved or sent).
  if (visit) {
    visit.world.step(dt);
    visit.world.events.length = 0;
  }
};
let lastMapSync = 0;
let lastAudioSync = -Infinity;
let lastBuildSync = 0;
let lastBadge = 0;

let lastFrame = 0;
const timings = { sim: 0, scene: 0, draw: 0 };

function frame(now: number): void {
  const elapsed = timer.tick(now);
  if (!document.hidden) renderer.frameTime(now - lastFrame);
  lastFrame = now;
  // Dev builds: how long the simulation, the scene update and the draw take (for the overlay).
  const t0 = overlay ? performance.now() : 0;

  clock.advance(elapsed * speed, step);
  const t1 = overlay ? performance.now() : 0;
  if (world.events.length > 0) {
    audio?.events(world.events);
    hud.readEvents(world.events);
  }
  if (mode !== "character") scene.setDaylight(world.daylight);
  if (audio && now - lastAudioSync > 1000) {
    lastAudioSync = now;
    audio.setDaylight(world.daylight);
  }
  const width = canvas?.clientWidth ?? 0;
  const height = canvas?.clientHeight ?? 0;
  if (mode === "character") {
    launch?.stage?.update(now / 1000, reduceMotion());
  } else if (mode === "habitat") {
    view?.update(clock.alpha, elapsed, now / 1000, world.daylight);
    updateControl(Math.min(elapsed || 1 / 60, 0.1));
    if (build && now - lastBuildSync > 250) {
      lastBuildSync = now;
      build.update();
    }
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
  const t2 = overlay ? performance.now() : 0;
  renderer.render(scene.scene, camera.camera);
  const t3 = overlay ? performance.now() : 0;
  signs.update(mode === "habitat" ? view : null, camera.camera, width, height);
  hud.update(now);
  if (online && now - lastBadge > 500) {
    lastBadge = now;
    hud.setBadge(onlineBadge(online));
  }
  tour?.update(now);
  if (!timer.paused && now - lastSave > AUTOSAVE_SECONDS * 1000) void save();

  if (overlay) {
    timings.sim = t1 - t0;
    timings.scene = t2 - t1;
    timings.draw = t3 - t2;
    overlay.frame(now, performance.now() - t0, renderer.stats, timings);
  }
  requestAnimationFrame(frame);
}

// ---------- Onboarding: the tour ----------

/** The first habitat with a living pet: where the tour (and a new game) starts. */
function firstHome(): string | undefined {
  return world.habitats.find((h) => h.animals.some((a) => a.alive))?.id;
}

/** Starts (or carries on) the tour in the player's first home, unless it's done. */
async function startTour(): Promise<void> {
  if (tour || world.player.tourStep === null) return;
  const home = firstHome();
  if (!home) return;
  await openHabitat(home);
  const { Tour } = await import("./ui/tour.ts");
  tour = new Tour({
    player: world.player,
    pet() {
      const pet = view?.habitat.animals.find((a) => a.alive);
      return pet ? { name: pet.name, breed: pet.breed.name } : null;
    },
    changed: () => void save(),
    done: () => {
      tour = null;
    },
  });
}

/** The character screen from Settings: the game waits on the map behind it. */
async function editCharacter(): Promise<void> {
  if (launch) return;
  hud.closeSheet();
  const { FirstLaunch } = await import("./ui/firstLaunch.ts");
  launch = new FirstLaunch(launchHost);
  const screens = launch;
  mode = "character";
  labels.visible = false;
  gestures.tool = null;
  document.body.classList.add("launching");
  const look = await screens.edit(world.player.name, world.player.look);
  launch = null;
  document.body.classList.remove("launching");
  if (look) {
    world.player.look = look;
    void save();
  }
  showMap();
}

/** A pet's customization screen, from its panel. Afterwards, back to the habitat it lives in. */
async function editPet(id: string): Promise<void> {
  const pet = world.animal(id);
  const home = world.habitats.find((h) => pet && h.animals.includes(pet));
  if (!pet || !home || launch || opening) return;
  hud.closeSheet();
  const { PetLookScreen } = await import("./ui/petLook.ts");
  if (launch || opening) return;
  const screen = new PetLookScreen(launchHost, pet);
  launch = screen;
  releaseControl();
  const yaw = camera.yaw;
  mode = "character";
  labels.visible = false;
  gestures.tool = null;
  document.body.classList.add("launching");
  const look = await screen.edit();
  launch = null;
  document.body.classList.remove("launching");
  if (look) {
    const result = world.setPetLook(id, look);
    if (result.ok) void save();
    else hud.toast(FAIL_TEXT[result.reason]);
  }
  view?.dispose();
  view = null;
  camera.setYaw(yaw, true);
  await openHabitat(home.id);
}

// ---------- Online (only when the game's server can be reached) ----------

let onlineAvailable = false;
let friendsPanel: FriendsPanel | null = null;
let probeTimer: ReturnType<typeof setTimeout> | null = null;
let probing = false;

/** The online client's code, loaded the first time it's needed. */
async function loadOnline(): Promise<Online> {
  if (online) return online;
  const { Online } = await import("./net/online.ts");
  online ??= new Online(SERVER, { world, save, replace: replaceSave, notify: onlineEvent });
  return online;
}

/** Looks for the server; online parts appear only when it answers. Quiet when it doesn't. */
async function probeServer(): Promise<void> {
  // One look at a time: overlapping looks would each leave a timer, and the loops would pile up.
  if (!SERVER || onlineAvailable || probing) return;
  probing = true;
  if (probeTimer) clearTimeout(probeTimer);
  probeTimer = null;
  const ok = await fetch(`${SERVER.replace(/\/+$/, "")}/health`, {
    signal: AbortSignal.timeout(4000),
  }).then(
    (response) => response.ok,
    () => false,
  );
  probing = false;
  if (!ok) {
    probeTimer = setTimeout(() => void probeServer(), PROBE_MS);
    return;
  }
  onlineAvailable = true;
  hud.setOnline(true);
  if (hasDeviceAccount()) void loadOnline().then((client) => client.start());
}

/** Offers and friend requests waiting for the player. */
function onlineBadge(client: Online): number {
  const me = client.account?.id;
  let count = client.friends.requests.filter((r) => r.direction === "in").length;
  for (const trade of client.trades) if (trade.status === "pending" && trade.to?.id === me) count++;
  return count;
}

function onlineEvent(event: OnlineEvent): void {
  void import("./ui/friendsPanel.ts").then(({ goodsText }) => {
    if (event.type === "received") {
      const what = goodsText(event.delivery.goods);
      hud.toast(
        event.delivery.reason === "trade" ? ONLINE_TEXT.received(what) : ONLINE_TEXT.returned(what),
      );
      changed(view?.habitat.id);
    } else if (event.type === "waiting") {
      for (const pet of event.delivery.goods.pets) hud.toast(ONLINE_TEXT.waitingHome(pet.name));
    } else if (event.type === "offer") {
      hud.toast(ONLINE_TEXT.offerArrived(event.from));
    } else if (event.type === "request") {
      hud.toast(ONLINE_TEXT.requestArrived(event.from));
    }
  });
}

/** From Settings: the online account (link a device, blocked players, delete). */
async function openOnlineAccount(): Promise<void> {
  hud.closeSheet();
  await hud.openFriends();
  friendsPanel?.show("account");
}

// ---------- Visiting a friend's home (read only) ----------

let visit: { world: World; player: PlayerRef; bar: VisitBar } | null = null;

async function startVisit(player: PlayerRef, data: unknown): Promise<void> {
  let guest: World;
  try {
    guest = fromSave(data);
  } catch (error) {
    console.error("Could not open a friend's home.", error);
    hud.toast(FAIL_TEXT.unknown);
    return;
  }
  const first = guest.habitats[0];
  if (!first || launch) return;
  hud.closeSheet();
  releaseControl();
  selectTool(null);
  const { VisitBar } = await import("./ui/visit.ts");
  visit?.bar.dispose();
  visit = {
    world: guest,
    player,
    bar: new VisitBar(document.body, guest, player.name, {
      open: (id) => void openHabitat(id),
      leave: leaveVisit,
    }),
  };
  document.body.classList.add("visiting");
  await openHabitat(first.id);
}

function leaveVisit(): void {
  if (!visit) return;
  visit.bar.dispose();
  visit = null;
  document.body.classList.remove("visiting");
  showMap();
}

lastSave = performance.now();
// A new game is saved at once, so a reload never asks again.
if (isNewGame) void save();
if (world.player.tourStep !== null) await startTour();
else showMap();
requestAnimationFrame(frame);

// A message carried over a restart (the game was replaced by the cloud's).
try {
  const notice = sessionStorage.getItem("lo-fi:notice");
  sessionStorage.removeItem("lo-fi:notice");
  if (notice === "newer") hud.toast(ONLINE_TEXT.newerGame);
  else if (notice === "linked") hud.toast(ONLINE_TEXT.linked);
} catch {
  // Nothing to show.
}
void probeServer();
