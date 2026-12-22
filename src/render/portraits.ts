import {
  DirectionalLight,
  HemisphereLight,
  NeutralToneMapping,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { BREEDS, LOOKS } from "../content/animals/index.ts";
import { STARTERS, STARTER_KINDS } from "../content/starters.ts";
import type { Kind } from "../sim/entities/breed.ts";
import { instantiate } from "./kit/rig.ts";
import { materials } from "./materials.ts";
import { palette } from "./palette.ts";
import { loadModelModule } from "./views/animalView.ts";

/** Portrait size in pixels: twice the size it's shown at, so it stays sharp. */
const WIDTH = 360;
const HEIGHT = 240;
/** Empty space kept around the pet, as a share of the picture. */
const MARGIN = 0.05;

/**
 * How each kind poses: how far it turns from facing the viewer (radians), how
 * much of its height shows (from the top down; less than 1 is a close-up that
 * runs off the bottom edge).
 */
const POSES: Readonly<Record<Kind, { turn: number; show: number }>> = {
  cat: { turn: 0.45, show: 0.62 },
  dog: { turn: 0.45, show: 0.55 },
  bird: { turn: 0.7, show: 0.8 },
  fish: { turn: 1.15, show: 1 },
};

/**
 * Draws a small picture of each kind of starting pet from the game's own
 * models, on a see-through background, calling `ready` with an image URL as
 * each is done. Uses its own short-lived drawing context, released at the end.
 */
export async function drawPortraits(ready: (kind: Kind, url: string) => void): Promise<void> {
  const loaded = await Promise.all(
    STARTER_KINDS.map(async (kind) => {
      const breed = BREEDS[STARTERS[kind][0]?.breed ?? ""];
      const look = breed && LOOKS[breed.id];
      if (!breed || !look) throw new Error(`no starting breed for ${kind}`);
      return { kind, breed, look, module: await loadModelModule(breed.id) };
    }),
  );
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  try {
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new Scene();
    const sun = new DirectionalLight(palette.sunlight, 2.8);
    sun.position.set(2, 5, 9);
    const fill = new DirectionalLight(palette.fillLight, 1);
    fill.position.set(-6, 3, 4);
    scene.add(new HemisphereLight(palette.skyTop, palette.groundBounce, 1.5), sun, fill);

    const camera = new OrthographicCamera();
    camera.position.set(0, 1.4, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    for (const { kind, breed, look, module } of loaded) {
      const model = module.buildModel(look, 1);
      const { mesh, bones } = instantiate(model, [
        materials.animal,
        materials.gloss,
        materials.sheer,
      ]);
      mesh.frustumCulled = false;
      mesh.rotation.y = POSES[kind].turn;
      scene.add(mesh);
      module.createAnimator(bones, look, breed).update({
        dt: 1,
        time: 1,
        action: "idle",
        speed: 0,
        state: "healthy",
        height: 0,
        seed: 0,
        mood: 1,
      });
      mesh.updateMatrixWorld(true);

      // Frame what the camera sees of the pet, down to the share of its height shown.
      const seen: Vector3[] = [];
      let top = -Infinity;
      let floor = Infinity;
      for (let i = 0; i < model.geometry.getAttribute("position").count; i++) {
        const point = mesh.getVertexPosition(i, new Vector3());
        point.applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        seen.push(point);
        top = Math.max(top, point.y);
        floor = Math.min(floor, point.y);
      }
      const { show } = POSES[kind];
      const bottom = top - (top - floor) * show;
      let left = Infinity;
      let right = -Infinity;
      for (const point of seen) {
        if (point.y < bottom) continue;
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
      }
      const aspect = WIDTH / HEIGHT;
      const height = Math.max(top - bottom, (right - left) / aspect) / (1 - MARGIN * 2);
      const middle = (left + right) / 2;
      camera.left = middle - (height * aspect) / 2;
      camera.right = middle + (height * aspect) / 2;
      // A close-up runs off the bottom edge; a whole pet sits in the middle.
      camera.bottom = show < 1 ? bottom : (top + bottom - height) / 2;
      camera.top = camera.bottom + height;
      camera.updateProjectionMatrix();

      renderer.render(scene, camera);
      ready(kind, renderer.domElement.toDataURL());
      mesh.removeFromParent();
      mesh.skeleton.dispose();
      model.geometry.dispose();
      // Let the screen draw between pets, so typing a name never stutters.
      await new Promise((resolve) => setTimeout(resolve));
    }
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
