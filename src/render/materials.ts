import { Color, DoubleSide, MeshDepthMaterial, MeshStandardMaterial } from "three";
import { palette } from "./palette.ts";

/**
 * The few shared materials everything is drawn with. Colors come from vertex
 * colors, so most models share these (fewer shader switches). Made once and
 * kept for the life of the game.
 */

/**
 * Animals and the player's character are lit like clay figures in a photo
 * studio, with two small tweaks to the standard material: a faint lighter edge
 * (`rim`), and light bouncing back in their own color (`glow`), so the shadow
 * side stays warm and bright instead of going grey.
 */
const rim = { value: new Color(palette.sunlight).multiplyScalar(0.16) };
const glow = { value: 0.3 };

function withRim(material: MeshStandardMaterial): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = rim;
    shader.uniforms.glow = glow;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 rimColor;\nuniform float glow;",
      )
      .replace(
        "#include <opaque_fragment>",
        "float rimAmount = 1.0 - saturate(dot(normal, normalize(vViewPosition)));\n" +
          "outgoingLight += rimColor * pow(rimAmount, 3.0) + diffuseColor.rgb * glow;\n#include <opaque_fragment>",
      );
  };
  material.customProgramCacheKey = () => "rim";
  return material;
}

export const materials = {
  /** Animals' fur, feathers and scales: matte, soft, with a rim light. */
  animal: withRim(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })),
  /** Fins on higher settings: matte and a little see-through, seen from both sides. */
  sheer: withRim(
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.7,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: DoubleSide,
    }),
  ),
  /** Eyes and noses: the only glossy parts. */
  gloss: new MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0 }),
  /** Nature: broad visible facets. */
  faceted: new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
  /** Items and decor: smooth, matte, rounded. */
  smooth: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  /**
   * The same look for instanced meshes (food, mess). A material shared by
   * instanced and plain meshes makes three.js pick its shader again on every
   * draw, so each kind of mesh gets its own.
   */
  smoothInstanced: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  /** Glass (tanks, windows). */
  glass: new MeshStandardMaterial({
    color: palette.glass,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: DoubleSide,
    // One pass (see the tank's water): no shader switching every frame.
    forceSinglePass: true,
  }),
};

/**
 * Shadow-pass materials. three.js draws every shadow caster with one depth
 * material unless a mesh brings its own; shared by skinned, instanced and
 * plain meshes, it would switch shaders on every draw. Skinned pets and
 * instanced food each get theirs.
 */
export const depthMaterials = {
  skinned: new MeshDepthMaterial(),
  instanced: new MeshDepthMaterial(),
};

/** Dims the animals' edge light and glow at night (0 night to 1 day). */
export function setRimLight(daylight: number): void {
  rim.value.setHex(palette.sunlight).multiplyScalar(0.07 + 0.09 * daylight);
  glow.value = 0.06 + 0.24 * daylight;
}
