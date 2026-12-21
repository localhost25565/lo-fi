/**
 * Dev-only model gallery (`bun run gallery`): every animal side by side,
 * turning slowly, cycling through idle, move, eat, sleep and sick, at the
 * graphics setting in the URL (?quality=low|medium|high). Never in the
 * production build. `?breed=husky` shows one breed close up; `?action=sleep`
 * and `?state=sick` hold one pose.
 */
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  Vector3,
} from "three";
import { BREEDS, LOOKS } from "../content/animals/index.ts";
import { OrbitCamera } from "../render/camera.ts";
import { CameraGestures } from "../input/cameraGestures.ts";
import { palette } from "../render/palette.ts";
import { QUALITY, pickQuality } from "../render/quality.ts";
import { GameRenderer } from "../render/renderer.ts";
import { AnimalView } from "../render/views/animalView.ts";
import type { Action } from "../sim/entities/animal.ts";
import { Animal } from "../sim/entities/animal.ts";
import type { LifeState } from "../sim/entities/entity.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("no canvas");
const params = new URLSearchParams(location.search);
const quality = QUALITY[pickQuality(location.search, false)];
const renderer = new GameRenderer(canvas, quality);
const scene = new Scene();
scene.background = new Color(palette.skyDay);
scene.add(new HemisphereLight(palette.skyDay, palette.groundBounce, 1.6));
const sun = new DirectionalLight(palette.sunlight, 2.2);
sun.position.set(3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
for (const side of ["left", "bottom"] as const) sun.shadow.camera[side] = -4;
for (const side of ["right", "top"] as const) sun.shadow.camera[side] = 4;
scene.add(sun);
const floor = new Mesh(
  new PlaneGeometry(20, 20),
  new MeshStandardMaterial({ color: palette.cream, roughness: 1 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const only = params.get("breed");
const ids = Object.keys(BREEDS).filter((id) => !only || id === only);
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
camera.frame(new Vector3(0, 0.5, 0), ids.length > 1 ? 7 : 2.2, 1, 20, true);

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
