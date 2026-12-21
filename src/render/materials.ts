import { Color, DoubleSide, MeshStandardMaterial } from "three";
import { palette } from "./palette.ts";

/**
 * The few shared materials everything is drawn with. Colors come from vertex
 * colors, so most models share these (fewer shader switches). Made once and
 * kept for the life of the game.
 */

/** The faint lighter edge on animals: a small rim-light tweak to the standard material. */
const rim = { value: new Color(palette.sunlight).multiplyScalar(0.22) };

function withRim(material: MeshStandardMaterial): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = rim;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 rimColor;")
      .replace(
        "#include <opaque_fragment>",
        "float rimAmount = 1.0 - saturate(dot(normal, normalize(vViewPosition)));\n" +
          "outgoingLight += rimColor * pow(rimAmount, 3.0);\n#include <opaque_fragment>",
      );
  };
  material.customProgramCacheKey = () => "rim";
  return material;
}

export const materials = {
  /** Animals' fur, feathers and scales: matte, soft, with a rim light. */
  animal: withRim(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })),
  /** Eyes and noses: the only glossy parts. */
  gloss: new MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0 }),
  /** Nature: broad visible facets. */
  faceted: new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
  /** Items and decor: smooth, matte, rounded. */
  smooth: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  /** Glass (tanks, windows). */
  glass: new MeshStandardMaterial({
    color: palette.glass,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: DoubleSide,
  }),
};

/** Dims the animals' rim light at night (0 night to 1 day). */
export function setRimLight(daylight: number): void {
  rim.value.setHex(palette.sunlight).multiplyScalar(0.08 + 0.14 * daylight);
}
