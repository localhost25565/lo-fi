/**
 * Dev-only model gallery (`bun run gallery`): every animal side by side,
 * turning slowly, cycling through idle, move, eat, sleep and sick, at the
 * graphics setting in the URL (?quality=low|high). Never in the
 * production build. `?breed=husky` shows one breed close up; `?action=sleep`
 * and `?state=sick` hold one pose. `?item=catTree` shows one item instead
 * (several: `?item=catTree,sofa`). `?mood=-1` shows an unhappy pet, `?mood=1` a happy one.
 * `?people=1` shows characters in a range of looks instead (`&only=3` one of
 * them, `&pose=wave` a pose). `?after=5` starts five seconds in, so poses have
 * settled even where the page isn't drawing (a hidden browser tab).
 * `?varieties=1` shows every variety of the breeds; `&look=` changes any slot
 * of the pets shown (`&look=collar:tag/clothRed,bandana:dots/clothNavy`), and
 * `&baby=1` shows them newly born.
 */
import { Group, Mesh, MeshStandardMaterial, PlaneGeometry, Scene, Vector3 } from "three";
import { BREEDS, LOOKS, PET_OPTIONS } from "../content/animals/index.ts";
import type { Variety } from "../content/animals/options.ts";
import { OrbitCamera } from "../render/camera.ts";
import { CameraGestures } from "../input/cameraGestures.ts";
import { Lighting } from "../render/lighting.ts";
import { itemData } from "../content/items/index.ts";
import { materials } from "../render/materials.ts";
import { palette } from "../render/palette.ts";
import { QUALITY, pickQuality, storedLevel } from "../render/quality.ts";
import { GameRenderer } from "../render/renderer.ts";
import { AnimalView } from "../render/views/animalView.ts";
import { buildItem } from "../render/views/decor.ts";
import type { Action } from "../sim/entities/animal.ts";
import { Animal } from "../sim/entities/animal.ts";
import { varietyLook } from "../sim/entities/petLook.ts";
import { LOOK_PRESETS } from "../content/character.ts";
import { CHARACTER_POSES, type CharacterPose } from "../render/animation/characterAnimator.ts";
import { CharacterStage } from "../render/views/characterStage.ts";
import type { CharacterLook } from "../sim/player.ts";
import { Random } from "../sim/random.ts";
import type { LifeState } from "../sim/entities/entity.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("no canvas");
const params = new URLSearchParams(location.search);
const quality = QUALITY[pickQuality(storedLevel(params.get("quality")))];
const renderer = new GameRenderer(canvas, quality);
const scene = new Scene();
// The same light as the game, aimed at the middle of the gallery.
const lighting = new Lighting(scene, quality);
lighting.aim(new Vector3(0, 0.5, 0), 4);
const floor = new Mesh(
  new PlaneGeometry(20, 20),
  new MeshStandardMaterial({ color: palette.cream, roughness: 1 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const only = params.get("breed");
const itemIds = (params.get("item") ?? "").split(",").filter(Boolean);
const people = params.has("people");
const ids =
  itemIds.length > 0 || people ? [] : Object.keys(BREEDS).filter((id) => !only || id === only);
for (const [i, id] of itemIds.entries()) {
  const parts = buildItem(itemData(id), {
    detail: quality.detail,
    random: new Random(7),
    water: false,
    headroom: 3,
  });
  const turntable = new Group();
  turntable.position.x = (i - (itemIds.length - 1) / 2) * 1.6;
  for (const [list, material] of [
    [[...parts.smooth, ...parts.moving.smooth], materials.smooth],
    [[...parts.faceted, ...parts.moving.faceted], materials.faceted],
  ] as const) {
    for (const geometry of list) {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      turntable.add(mesh);
    }
  }
  turntable.rotation.y = Number(params.get("angle") ?? 0);
  scene.add(turntable);
}
/** Looks that between them wear every part. */
const CAST: readonly CharacterLook[] = [
  ...LOOK_PRESETS,
  ...(
    [
      "skinLight body|hairAuburn short|clothNavy cap|clothCharcoal none|clothYellow tee|clothJeans shorts|clothWhite sneakers",
      "skinFair body|hairBrown curly|clothNavy none|clothCharcoal round|clothRed hoodie|clothJeans pants|clothRed sneakers",
      "skinDeep body|hairBlack buzz|clothNavy none|clothCharcoal none|clothYellow longSleeve|clothTeal pants|clothKhaki sneakers",
      "skinLight body|hairBrown bob|clothNavy none|clothCharcoal none|clothYellow longSleeve|clothTeal pants|clothKhaki boots",
      "skinFair body|hairBlonde bun|clothNavy none|clothCharcoal none|clothPink tee|clothJeans skirt|clothPink sneakers",
      "skinBrown body|hairDarkBrown ponytail|clothNavy none|clothRed square|clothLilac tank|clothNavy shorts|clothBrown boots",
      "skinTan body|hairBlack long|clothRed beanie|clothCharcoal none|clothSky hoodie|clothCharcoal skirt|clothCharcoal boots",
      "skinLight body|hairGrey curly|clothGreen cap|clothNavy round|clothWhite longSleeve|clothBrown pants|clothGreen sneakers",
    ] as const
  ).map((line) => {
    const slots = ["skin", "hair", "hat", "glasses", "top", "bottoms", "shoes"] as const;
    const parts = line.split("|").map((part) => part.split(" "));
    return Object.fromEntries(
      slots.map((slot, i) => [slot, { color: parts[i]?.[0], style: parts[i]?.[1] }]),
    ) as CharacterLook;
  }),
];
const stages: CharacterStage[] = [];
if (people) {
  const cast = params.has("only") ? [CAST[Number(params.get("only"))] ?? CAST[0]] : CAST;
  for (const [i, look] of cast.entries()) {
    const stage = new CharacterStage(quality);
    const started = performance.now();
    stage.setLook(look as CharacterLook);
    console.log(`character ${i}: ${(performance.now() - started).toFixed(0)} ms`);
    const pose = params.get("pose") as CharacterPose | null;
    stage.setPose(pose && CHARACTER_POSES.includes(pose) ? pose : "relaxed");
    const across = Math.ceil(cast.length / 2);
    if (cast.length > 1) {
      stage.root.position.x = ((i % across) - (across - 1) / 2) * 1.15;
      stage.root.position.z = i < across ? -1.1 : 0.9;
    }
    stage.turn(Number(params.get("angle") ?? 0) / Math.PI);
    scene.add(stage.root);
    stages.push(stage);
  }
}
// Show every animal at a similar size: each is scaled to about 1 unit long.
const views: { view: AnimalView; turntable: Group }[] = [];
/** What each pet shown is: a breed, and one of its varieties (none: as the breed comes). */
const shown = ids.flatMap((id): { id: string; variety?: Variety }[] => {
  const varieties = PET_OPTIONS[id]?.varieties ?? [];
  if (params.has("varieties")) return varieties.map((variety) => ({ id, variety }));
  return [{ id }];
});
const changes = Object.fromEntries(
  (params.get("look") ?? "")
    .split(",")
    .filter(Boolean)
    .map((part) => part.split(":")),
) as Record<string, string>;
const camera = new OrbitCamera();
new CameraGestures(canvas, camera);
const spacing = 1.4;
for (const [i, { id, variety }] of shown.entries()) {
  const breed = BREEDS[id];
  const look = LOOKS[id];
  if (!breed || !look) continue;
  const animal = new Animal(
    `g${i}`,
    breed.name,
    breed,
    "curious",
    params.has("baby") ? { age: 0 } : {},
  );
  if (variety) animal.look = varietyLook(id, variety, animal.look);
  const parts = Object.entries(changes).map(([slot, part]) => {
    const [style, color] = part.split("/");
    return [slot, { style, color }];
  });
  animal.look = { ...animal.look, ...Object.fromEntries(parts) };
  const started = performance.now();
  const view = await AnimalView.create(animal, quality.detail);
  console.log(`${id}: ${(performance.now() - started).toFixed(0)} ms`);
  if (params.has("mood")) view.moodOverride = Number(params.get("mood"));
  const turntable = new Group();
  const size = breed.kind === "fish" ? 1.3 / breed.length : 1 / breed.length;
  turntable.scale.setScalar(size);
  turntable.position.set(
    (i % 4) * spacing - 1.5 * spacing * (shown.length > 1 ? 1 : 0),
    breed.kind === "fish" ? 0.5 : 0,
    Math.floor(i / 4) * spacing * 1.2 - (shown.length > 4 ? 0.6 : 0),
  );
  turntable.add(view.mesh);
  scene.add(turntable);
  views.push({ view, turntable });
}
// `?zoom=2` looks closer (one breed only), `&focus=0.8` aims higher.
const zoom = Number(params.get("zoom") ?? 1);
const focus = Number(params.get("focus") ?? 0.5);
const distance = shown.length > 1 || (people && !params.has("only")) ? 7 : 2.2;
// `&tilt=0.05` looks from eye level.
camera.frame(
  new Vector3(0, focus, 0),
  distance / zoom,
  0.3,
  20,
  true,
  0,
  Number(params.get("tilt") ?? 0.42),
);

const cycle: { action: Action; state: LifeState; speed: number }[] = [
  { action: "idle", state: "healthy", speed: 0 },
  { action: "move", state: "healthy", speed: 1 },
  { action: "eat", state: "healthy", speed: 0 },
  { action: "sleep", state: "healthy", speed: 0 },
  { action: "idle", state: "sick", speed: 0 },
];
const fixedAction = params.get("action") as Action | null;
const fixedState = params.get("state") as LifeState | null;
const turn = params.get("turn") !== "0";
const angle = Number(params.get("angle") ?? 0);
for (const { turntable } of views) turntable.rotation.y = angle;

function resize(): void {
  renderer.resize(innerWidth, innerHeight, devicePixelRatio);
  camera.resize(innerWidth / innerHeight);
}
addEventListener("resize", resize);
resize();

/** Moves every animal on by `dt` seconds. */
function step(dt: number, now: number): void {
  const pose = cycle[Math.floor(now / 3000) % cycle.length] ?? cycle[0];
  for (const { view, turntable } of views) {
    const animal = view.animal;
    animal.action = fixedAction ?? pose?.action ?? "idle";
    animal.speed = animal.action === "move" ? animal.breed.speed.walk * 1.5 : 0;
    Object.defineProperty(animal, "state", {
      value: fixedState ?? pose?.state ?? "healthy",
      configurable: true,
    });
    if (turn) turntable.rotation.y += dt * 0.4;
    view.update(1, dt, now / 1000);
  }
}

let last = performance.now();
for (let t = -Number(params.get("after") ?? 0); t < 0; t += 1 / 30) step(1 / 30, last + t * 1000);
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  step(dt, now);
  for (const stage of stages) stage.update(now / 1000, params.has("still"));
  camera.update(dt);
  renderer.shadowsChanged();
  renderer.render(scene, camera.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
