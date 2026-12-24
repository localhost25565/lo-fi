import {
  Bone,
  BufferAttribute,
  type BufferGeometry,
  type Material,
  Skeleton,
  SkinnedMesh,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** A bone of a model's skeleton: its name, parent (index, -1 for the root) and rest position in model space. */
export type BoneSpec = { name: string; parent: number; x: number; y: number; z: number };

/** How a vertex follows the skeleton: up to four bones and their weights, which add up to 1. */
export type Skin = (
  x: number,
  y: number,
  z: number,
) => readonly (readonly [bone: number, weight: number])[];

/** A built model: one geometry (matte group 0, glossy group 1, see-through group 2 if any) and its skeleton, shared by every pet of a breed. */
export type RigModel = {
  geometry: BufferGeometry;
  bones: readonly BoneSpec[];
  /** Height of the top of the model, for placing signs above it. */
  height: number;
  /** What it can wear, fitted to it and moving with its bones, by slot and style (null: nothing). */
  wear?: (slot: string, style: string) => BufferGeometry | null;
};

/**
 * Builds a skinned model from kit parts. Each part follows one bone rigidly or
 * blends between bones (`chain`), so bodies bend smoothly and tails trail.
 * Everything merges into one geometry with two groups (matte and glossy), so a
 * pet costs two draw calls whatever it's made of.
 */
export class RigBuilder {
  readonly bones: BoneSpec[] = [];
  #matte: BufferGeometry[] = [];
  #gloss: BufferGeometry[] = [];
  #sheer: BufferGeometry[] = [];

  bone(name: string, parent: number, x: number, y: number, z: number): number {
    this.bones.push({ name, parent, x, y, z });
    return this.bones.length - 1;
  }

  /**
   * Adds a painted part, following one bone or blending by `skin`: matte,
   * glossy (`true`), or slightly see-through (`"sheer"`, fins). A part that
   * `skinGeometry` has already been through keeps what it worked out.
   */
  add(geometry: BufferGeometry, skin: number | Skin, glossy: boolean | "sheer" = false): void {
    if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
    if (!geometry.getAttribute("color"))
      throw new Error("RigBuilder: paint parts before adding them");
    // Skinned while vertices are still shared, so each is worked out once.
    if (!geometry.getAttribute("skinIndex")) skinGeometry(geometry, skin);
    for (const name of Object.keys(geometry.attributes)) {
      if (!KEPT_ATTRIBUTES.has(name)) geometry.deleteAttribute(name);
    }
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    (glossy === "sheer" ? this.#sheer : glossy ? this.#gloss : this.#matte).push(part);
    if (part !== geometry) geometry.dispose();
  }

  build(): RigModel {
    const matte = mergeGeometries(this.#matte);
    const gloss = this.#gloss.length > 0 ? mergeGeometries(this.#gloss) : null;
    const sheer = this.#sheer.length > 0 ? mergeGeometries(this.#sheer) : null;
    if (!matte || (sheer && !gloss)) throw new Error("RigBuilder: could not merge parts");
    const groups = [matte, gloss, sheer].filter((group) => group !== null);
    const geometry = mergeGeometries(groups, true);
    if (!geometry) throw new Error("RigBuilder: could not merge groups");
    for (const part of [...this.#matte, ...this.#gloss, ...this.#sheer, ...groups]) part.dispose();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return { geometry, bones: this.bones, height: geometry.boundingBox?.max.y ?? 0 };
  }
}

const KEPT_ATTRIBUTES = new Set(["position", "normal", "color", "skinIndex", "skinWeight"]);

/** Works out which bones each vertex follows, and how much. */
export function skinGeometry(geometry: BufferGeometry, skin: number | Skin): void {
  const position = geometry.getAttribute("position");
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const follows =
      typeof skin === "number"
        ? ([[skin, 1]] as const)
        : skin(position.getX(i), position.getY(i), position.getZ(i));
    follows.forEach(([bone, weight], k) => {
      indices[i * 4 + k] = bone;
      weights[i * 4 + k] = weight;
    });
  }
  geometry.setAttribute("skinIndex", new BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(weights, 4));
}

/**
 * Blends between bones along one axis: `stops` are positions along the axis
 * (in order) and the bone at each. Between two stops a vertex blends from one
 * bone to the next, so the shape bends smoothly at every joint.
 */
export function chain(axis: "x" | "y" | "z", stops: readonly { at: number; bone: number }[]): Skin {
  const decreasing = (stops.at(-1)?.at ?? 0) < (stops[0]?.at ?? 0);
  return (x, y, z) => {
    const value = axis === "x" ? x : axis === "y" ? y : z;
    const first = stops[0];
    if (!first) return [[0, 1]];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i] as { at: number; bone: number };
      const b = stops[i + 1] as { at: number; bone: number };
      const inside = decreasing ? value <= a.at && value >= b.at : value >= a.at && value <= b.at;
      if (inside) {
        const t = (value - a.at) / (b.at - a.at || 1);
        const next = t * t * (3 - 2 * t);
        return [
          [a.bone, 1 - next],
          [b.bone, next],
        ];
      }
    }
    const beforeFirst = decreasing ? value > first.at : value < first.at;
    const last = stops.at(-1) as { at: number; bone: number };
    return [[beforeFirst ? first.bone : last.bone, 1]];
  };
}

/** Makes a pet's own skinned mesh from a shared model (the geometry and materials are shared). */
export function instantiate(
  model: RigModel,
  materials: Material[],
): { mesh: SkinnedMesh; bones: Bone[] } {
  const mesh = new SkinnedMesh(model.geometry, materials);
  const bones: Bone[] = [];
  for (const spec of model.bones) {
    const bone = new Bone();
    bone.name = spec.name;
    const parent = spec.parent >= 0 ? model.bones[spec.parent] : undefined;
    bone.position.set(
      spec.x - (parent?.x ?? 0),
      spec.y - (parent?.y ?? 0),
      spec.z - (parent?.z ?? 0),
    );
    const parentBone = spec.parent >= 0 ? bones[spec.parent] : undefined;
    if (parentBone) parentBone.add(bone);
    else mesh.add(bone);
    bones.push(bone);
  }
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones));
  // Poses move parts outside the rest-pose bounds; there are only a few pets per habitat.
  mesh.frustumCulled = false;
  return { mesh, bones };
}
