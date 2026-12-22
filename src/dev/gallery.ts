/**
 * Dev-only model gallery (`bun run gallery`): every animal side by side,
 * turning slowly, cycling through idle, move, eat, sleep and sick, at the
 * graphics setting in the URL (?quality=low|high). Never in the
 * production build. `?breed=husky` shows one breed close up; `?action=sleep`
 * and `?state=sick` hold one pose. `?item=catTree` shows one item instead
 * (several: `?item=catTree,sofa`). `?mood=-1` shows an unhappy pet, `?mood=1` a happy one.
 */
import { Group, Mesh, MeshStandardMaterial, PlaneGeometry, Scene, Vector3 } from "three";
import { BREEDS, LOOKS } from "../content/animals/index.ts";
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
const ids = itemIds.length > 0 ? [] : Object.keys(BREEDS).filter((id) => !only || id === only);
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
// Show every animal at a similar size: each is scaled to about 1 unit long.
const views: { view: AnimalView; turntable: Group }[] = [];
const camera = new OrbitCamera();
new CameraGestures(canvas, camera);
const spacing = 1.4;
for (const [i, id] of ids.entries()) {
  const breed = BREEDS[id];
  const look = LOOKS[id];
  if (!breed || !look) continue;
  const animal = new Animal(`g${i}`, breed.name, breed, "curious");
  const view = await AnimalView.create(animal, quality.detail);
  if (params.has("mood")) view.moodOverride = Number(params.get("mood"));
  const turntable = new Group();
  const size = breed.kind === "fish" ? 1.3 / breed.length : 1 / breed.length;
  turntable.scale.setScalar(size);
  turntable.position.set(
    (i % 4) * spacing - 1.5 * spacing * (ids.length > 1 ? 1 : 0),
    breed.kind === "fish" ? 0.5 : 0,
    Math.floor(i / 4) * spacing * 1.2 - (ids.length > 4 ? 0.6 : 0),
  );
  turntable.add(view.mesh);
  scene.add(turntable);
  views.push({ view, turntable });
}
// `?zoom=2` looks closer (one breed only), `&focus=0.8` aims higher.
const zoom = Number(params.get("zoom") ?? 1);
const focus = Number(params.get("focus") ?? 0.5);
camera.frame(new Vector3(0, focus, 0), (ids.length > 1 ? 7 : 2.2) / zoom, 0.3, 20, true);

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

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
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
  camera.update(dt);
  renderer.shadowsChanged();
  renderer.render(scene, camera.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
