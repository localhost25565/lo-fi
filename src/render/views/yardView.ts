import { type BufferGeometry, RingGeometry, Vector3 } from "three";
import type { Habitat } from "../../sim/habitats/habitat.ts";
import type { Random } from "../../sim/random.ts";
import { type Detail, paintGradient, varyFaces } from "../kit/paint.ts";
import { bush, pineTree, rock, roundedBox } from "../kit/shapes.ts";
import { materials } from "../materials.ts";
import { palette, surfaceColors } from "../palette.ts";
import type { QualitySettings } from "../quality.ts";
import { type Framing, HabitatView } from "./habitatView.ts";

/** A fenced backyard: grass, a fence all round, trees outside it. */
export class YardView extends HabitatView {
  constructor(habitat: Habitat, quality: QualitySettings) {
    super(habitat, quality, 10);
  }

  get framing(): Framing {
    return {
      target: new Vector3(0, 0.5, 0.6),
      distance: 8.5,
      minDistance: 6,
      maxDistance: 24,
      shadowExtent: 9,
    };
  }

  get indoor(): boolean {
    return false;
  }

  protected buildScenery(detail: Detail, random: Random): void {
    const { width, depth } = this.habitat.spec;
    // The lawn: rings of soft patches rather than one fan of long slivers,
    // with a gentle roll so it isn't perfectly flat outside the fence.
    const radius = Math.max(width, depth) * 1.1;
    const ground = new RingGeometry(0.001, radius, 14 + detail * 6, 4 + detail * 2).toNonIndexed();
    ground.rotateX(-Math.PI / 2);
    const lawn = ground.getAttribute("position");
    for (let i = 0; i < lawn.count; i++) {
      const x = lawn.getX(i);
      const z = lawn.getZ(i);
      const out = Math.max(0, Math.hypot(x, z) - Math.max(width, depth) * 0.6);
      lawn.setY(i, out * 0.04 * (1 + Math.sin(x * 0.7) * Math.cos(z * 0.6)));
    }
    ground.computeVertexNormals();
    const grass = surfaceColors(this.habitat.surface("ground").colors);
    paintGradient(ground, { bottom: grass.top, top: grass.top });
    varyFaces(ground, 0.035, () => random.next());
    this.addMerged([ground], materials.faceted, { cast: false, receive: true });

    // Fence: posts and two rails on every side, lower in front so the yard stays in view.
    const fence: BufferGeometry[] = [];
    const sides: [Vector3, Vector3, number][] = [
      [new Vector3(-width / 2, 0, -depth / 2), new Vector3(width / 2, 0, -depth / 2), 1],
      [new Vector3(-width / 2, 0, -depth / 2), new Vector3(-width / 2, 0, depth / 2), 1],
      [new Vector3(width / 2, 0, -depth / 2), new Vector3(width / 2, 0, depth / 2), 1],
      [new Vector3(-width / 2, 0, depth / 2), new Vector3(width / 2, 0, depth / 2), 0.55],
    ];
    const wood = { bottom: palette.cream, top: palette.white };
    for (const [from, to, height] of sides) {
      const length = from.distanceTo(to);
      const posts = Math.round(length / 1.1);
      for (let i = 0; i <= posts; i++) {
        const p = from.clone().lerp(to, i / posts);
        fence.push(roundedBox(0.12, height, 0.12, 0.03, 0, wood).translate(p.x, 0, p.z));
      }
      const mid = from.clone().lerp(to, 0.5);
      const alongX = Math.abs(to.x - from.x) > Math.abs(to.z - from.z);
      for (const y of [height * 0.35, height * 0.8]) {
        const rail = alongX
          ? roundedBox(length, 0.07, 0.05, 0.02, 0, wood)
          : roundedBox(0.05, 0.07, length, 0.02, 0, wood);
        fence.push(rail.translate(mid.x, y, mid.z));
      }
    }
    this.addMerged(fence, materials.smooth);

    // Trees and bushes outside the fence, behind and to the sides.
    const nature: BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const angle = Math.PI + (i / 8) * Math.PI + random.range(-0.15, 0.15);
      const x = Math.cos(angle) * (width * 0.72 + random.range(0, 1.2));
      const z = Math.sin(angle) * (depth * 0.7 + random.range(0, 1.2));
      const piece =
        i % 3 === 1
          ? bush(random.range(0.6, 0.9), detail, random)
          : i % 4 === 0
            ? rock(0.5, detail, random)
            : pineTree(random.range(3, 4.4), detail, random);
      piece.rotateY(random.range(0, Math.PI * 2));
      nature.push(piece.translate(x, 0, z));
    }
    this.addMerged(nature, materials.faceted);
  }
}
