import { BufferAttribute, Color, SphereGeometry, Vector3 } from "three";
import type { Detail } from "../kit/paint.ts";
import { paintSolid, smoothstep } from "../kit/paint.ts";
import { RigBuilder, type RigModel } from "../kit/rig.ts";
import { Sculpt } from "../kit/sculpt.ts";
import { palette } from "../palette.ts";
import type { QuadrupedLook } from "./looks.ts";

/**
 * A dog sculpted from blended shapes: ribcage, loin, rump, shoulders, thighs,
 * neck, skull, brow, muzzle, jaw, ears, legs and tail melt into one seamless
 * body. Same skeleton (bone names) as the other quadrupeds, so the same
 * animator moves it. Faces +z, stands on y = 0, built in meters.
 */

/** Painted regions of the body. */
const BODY = 0;
const CHEST = 1;
const HEAD = 2;
const MUZZLE = 3;
const EAR = 4;
const LEG = 5;
const PAW = 6;
const TAIL = 7;
const REGIONS = 8;

/** Grid cell size per detail level for a dog the Golden's size; smaller cells, more triangles. */
const CELL = [0.031, 0.025, 0.02] as const;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

export function buildSculptedDog(look: QuadrupedLook, detail: Detail): RigModel {
  const L = look.body.length;
  const W = look.body.width;
  const H = look.body.height;
  const E = look.body.elevation;
  const chest = look.body.chest;
  const R = look.head.radius;
  const M = look.head.muzzle;
  const zF = L / 2;
  const zB = -L / 2;
  const legR = 0.82 * look.legs.radius;

  const rig = new RigBuilder();
  const sculpt = new Sculpt();

  // Skeleton (the animator finds bones by these names).
  const root = rig.bone("root", -1, 0, E, 0);
  const hips = rig.bone("hips", root, 0, E, zB + 0.12 * L);
  const chestBone = rig.bone("chest", root, 0, E, zF - 0.22 * L);
  const neckBase = v(0, E + 0.55 * H, zF - 0.16 * L);
  const neck = rig.bone("neck", chestBone, neckBase.x, neckBase.y, neckBase.z);
  // The head sits high and forward on a thick neck.
  const head = v(0, E + 0.2 * L + 0.9 * H, zF + 0.08 * L);
  const headBone = rig.bone("head", neck, head.x, head.y, head.z);

  // Body: a deep ribcage, a loin that tucks up toward the rump, a rounded rump.
  const ribs = v(0, E + 0.05 * H, zF - 0.24 * L);
  sculpt.ellipsoid(ribs, v(0.98 * W, 0.92 * chest * H, 0.3 * L), {
    bone: chestBone,
    region: BODY,
    blend: 0.03,
  });
  sculpt.capsule(
    v(0, E + 0.15 * H, zF - 0.45 * L),
    0.88 * W,
    v(0, E + 0.3 * H, zB + 0.32 * L),
    0.8 * W,
    {
      bone: chestBone,
      bone2: hips,
      region: BODY,
      blend: 0.06,
    },
  );
  const rump = v(0, E + 0.25 * H, zB + 0.17 * L);
  sculpt.ellipsoid(rump, v(0.9 * W, 0.85 * H, 0.24 * L), { bone: hips, region: BODY, blend: 0.05 });
  // Forechest (brisket), a little forward and low, in the lighter chest color.
  sculpt.ellipsoid(v(0, E - 0.12 * H, zF - 0.1 * L), v(0.62 * W, 0.7 * H, 0.13 * L), {
    bone: chestBone,
    region: CHEST,
    blend: 0.05,
  });

  // Neck: thick where it leaves the shoulders, flowing into the back of the skull.
  sculpt.capsule(
    v(0, E + 0.35 * H, zF - 0.24 * L),
    0.8 * W,
    v(0, head.y - 0.1 * R, head.z - 0.3 * R),
    0.68 * R,
    {
      bone: chestBone,
      bone2: headBone,
      region: BODY,
      blend: 0.05,
    },
  );
  // Throat: lighter fur under the neck.
  sculpt.capsule(
    v(0, E + 0.0 * H, zF - 0.02 * L),
    0.5 * W,
    v(0, head.y - 0.45 * R, head.z - 0.05 * R),
    0.4 * R,
    {
      bone: neck,
      bone2: headBone,
      region: CHEST,
      blend: 0.05,
    },
  );

  // Head: skull, brows, cheeks, muzzle and jaw.
  sculpt.ellipsoid(head, v(0.8 * R, 0.76 * R, 0.84 * R), {
    bone: headBone,
    region: HEAD,
    blend: 0.02,
  });
  for (const s of [-1, 1]) {
    sculpt.ellipsoid(
      v(s * 0.3 * R, head.y + 0.28 * R, head.z + 0.45 * R),
      v(0.3 * R, 0.24 * R, 0.3 * R),
      {
        bone: headBone,
        region: HEAD,
        blend: 0.025,
      },
    );
    sculpt.ellipsoid(
      v(s * 0.42 * R, head.y - 0.22 * R, head.z + 0.25 * R),
      v(0.34 * R, 0.4 * R, 0.42 * R),
      {
        bone: headBone,
        region: HEAD,
        blend: 0.03,
      },
    );
  }
  const muzzleEnd = v(0, head.y - 0.34 * R, head.z + 0.45 * R + 0.7 * M);
  sculpt.capsule(v(0, head.y - 0.18 * R, head.z + 0.4 * R), 0.55 * R, muzzleEnd, 0.42 * R, {
    bone: headBone,
    region: MUZZLE,
    blend: 0.03,
  });
  for (const s of [-1, 1]) {
    sculpt.capsule(
      v(s * 0.24 * R, head.y - 0.42 * R, head.z + 0.42 * R),
      0.34 * R,
      v(s * 0.2 * R, muzzleEnd.y - 0.16 * R, muzzleEnd.z - 0.1 * R),
      0.28 * R,
      { bone: headBone, region: MUZZLE, blend: 0.03 },
    );
  }
  sculpt.capsule(
    v(0, head.y - 0.5 * R, head.z + 0.2 * R),
    0.36 * R,
    v(0, head.y - 0.6 * R, head.z + 0.35 * R + 0.85 * M),
    0.24 * R,
    { bone: headBone, region: MUZZLE, blend: 0.025 },
  );

  // Drop ears: soft flaps that hang from the top of the skull, tilted out.
  const earSize = look.ears.size;
  const earBones: number[] = [];
  for (const s of [-1, 1]) {
    const base = v(s * 0.66 * R, head.y + 0.45 * R, head.z - 0.1 * R);
    const earBone = rig.bone(s < 0 ? "earL" : "earR", headBone, base.x, base.y, base.z);
    earBones.push(earBone);
    sculpt.ellipsoid(
      v(base.x + s * 0.3 * R, base.y - 0.5 * earSize, base.z + 0.05 * R),
      v(0.26 * R, 0.6 * earSize, 0.4 * earSize),
      { bone: earBone, region: EAR, blend: 0.02, rotation: [0.1, -s * 0.2, s * 0.18] },
    );
  }

  // Legs: shoulder and thigh masses, then tapering legs to small neat paws.
  const legs = [
    ["legFL", -1, true],
    ["legFR", 1, true],
    ["legBL", -1, false],
    ["legBR", 1, false],
  ] as const;
  for (const [name, s, front] of legs) {
    const x = s * 0.56 * W;
    if (front) {
      const z = zF - 0.18 * L;
      const top = v(x, E + 0.2 * H, z - 0.02 * L);
      const elbow = v(x * 0.95, E - 0.95 * H, z - 0.04 * L);
      const wrist = v(x * 0.92, 0.2 * E, z + 0.0 * L);
      const paw = v(x * 0.92, 0.7 * legR, z + 0.05 * L);
      const upper = rig.bone(name, chestBone, top.x, top.y, top.z);
      const lower = rig.bone(`${name}2`, upper, wrist.x, wrist.y, wrist.z);
      // Shoulder blade, sloping back.
      sculpt.ellipsoid(v(x * 0.9, E + 0.0 * H, z - 0.05 * L), v(0.4 * W, 1.0 * H, 0.12 * L), {
        bone: chestBone,
        region: BODY,
        blend: 0.04,
        rotation: [-0.4, 0, 0],
      });
      sculpt.capsule(top, 1.3 * legR, elbow, 1.05 * legR, {
        bone: upper,
        region: LEG,
        blend: 0.04,
      });
      sculpt.capsule(elbow, 0.95 * legR, wrist, 0.72 * legR, {
        bone: upper,
        region: LEG,
        blend: 0.02,
      });
      sculpt.capsule(wrist, 0.7 * legR, paw, 0.68 * legR, {
        bone: lower,
        region: LEG,
        blend: 0.015,
      });
      sculpt.ellipsoid(
        v(paw.x, 0.62 * legR, paw.z + 0.2 * legR),
        v(0.85 * legR, 0.62 * legR, 1.1 * legR),
        {
          bone: lower,
          region: PAW,
          blend: 0.015,
        },
      );
    } else {
      const z = zB + 0.13 * L;
      const hip = v(x, E + 0.05 * H, z);
      const knee = v(x * 1.02, E - 0.95 * H, z + 0.1 * L);
      const hock = v(x * 0.95, 0.28 * E, z - 0.08 * L);
      const paw = v(x * 0.95, 0.7 * legR, z - 0.03 * L);
      const upper = rig.bone(name, hips, hip.x, hip.y, hip.z);
      const lower = rig.bone(`${name}2`, upper, hock.x, hock.y, hock.z);
      // Thigh: a big muscle that blends into the rump.
      sculpt.ellipsoid(v(x * 0.95, E - 0.1 * H, z + 0.03 * L), v(0.42 * W, 0.85 * H, 0.15 * L), {
        bone: upper,
        region: BODY,
        blend: 0.045,
        rotation: [0.3, 0, 0],
      });
      sculpt.capsule(hip, 1.25 * legR, knee, 1.0 * legR, { bone: upper, region: LEG, blend: 0.04 });
      sculpt.capsule(knee, 0.95 * legR, hock, 0.7 * legR, {
        bone: upper,
        region: LEG,
        blend: 0.02,
      });
      sculpt.capsule(hock, 0.68 * legR, paw, 0.66 * legR, {
        bone: lower,
        region: LEG,
        blend: 0.015,
      });
      sculpt.ellipsoid(
        v(paw.x, 0.62 * legR, paw.z + 0.2 * legR),
        v(0.85 * legR, 0.62 * legR, 1.1 * legR),
        {
          bone: lower,
          region: PAW,
          blend: 0.015,
        },
      );
    }
  }

  // Tail: set on at the top of the rump, carried out and gently down, feathered.
  const t = look.tail.length;
  const curl = look.tail.curl;
  const tailPath = [
    v(0, E + 0.7 * H, zB + 0.04 * L),
    v(0, E + 0.5 * H + 0.1 * t * curl, zB - 0.3 * t),
    v(0, E + 0.1 * H + 0.15 * t * curl, zB - 0.58 * t),
    v(0, E - 0.4 * H + 0.2 * t * curl, zB - 0.8 * t),
  ];
  const tr = look.tail.radius;
  const plume = look.tail.plume;
  const tailRadii = [tr, 0.9 * tr + 0.45 * plume, 0.7 * tr + 0.4 * plume, 0.3 * tr + 0.1 * plume];
  const tailBones: number[] = [];
  for (let i = 0; i < 3; i++) {
    const p = tailPath[i] as Vector3;
    tailBones.push(
      rig.bone(`tail${i}`, i === 0 ? hips : (tailBones[i - 1] as number), p.x, p.y, p.z),
    );
  }
  for (let i = 0; i < 3; i++) {
    sculpt.capsule(
      tailPath[i] as Vector3,
      tailRadii[i] as number,
      tailPath[i + 1] as Vector3,
      tailRadii[i + 1] as number,
      {
        bone: tailBones[i] as number,
        bone2: tailBones[Math.min(2, i + 1)] as number,
        region: TAIL,
        blend: i === 0 ? 0.03 : 0.01,
      },
    );
  }

  // Mesh the blended surface.
  const scale = L / 0.64;
  const geometry = sculpt.mesh((CELL[detail] ?? CELL[1]) * scale);

  // Paint: each region's color, blended where regions meet, with soft occlusion in the creases.
  const c = look.colors;
  const back = new Color(palette[c.back]);
  const light = new Color(palette[c.belly]);
  const faceColor = new Color(palette[c.face]);
  const legColor = new Color(palette[c.legs]);
  const tailTip = new Color(palette[c.tailTip ?? c.back]);
  const regionColors = Array.from({ length: REGIONS }, () => new Color());
  const weights = new Float64Array(REGIONS);
  const mixed = new Color();
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const colors = new Float32Array(position.count * 3);
  const bodyBottom = E - chest * H;
  const bodyTop = E + H;
  const soft = 0.22 * (1 - c.crisp) + 0.03;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    weights.fill(0);
    sculpt.influences(
      x,
      y,
      z,
      0.012 * scale,
      () => {},
      (region, w) => {
        weights[region] = (weights[region] as number) + w;
      },
    );
    // Coat: lighter underneath, a touch richer along the top of the back.
    const up = (y - bodyBottom) / (bodyTop - bodyBottom);
    const coat = regionColors[BODY] as Color;
    coat.lerpColors(light, back, smoothstep(c.bellyLine - soft, c.bellyLine + soft, up));
    coat.multiplyScalar(1 - 0.07 * smoothstep(0.75, 1.05, up));
    (regionColors[CHEST] as Color).lerpColors(back, light, 0.75);
    (regionColors[HEAD] as Color).copy(back);
    (regionColors[MUZZLE] as Color).lerpColors(back, c.face === c.back ? light : faceColor, 0.35);
    (regionColors[EAR] as Color).copy(back).multiplyScalar(0.86);
    (regionColors[LEG] as Color).lerpColors(legColor, coat, smoothstep(0.45 * E, 0.95 * E, y));
    (regionColors[PAW] as Color).lerpColors(legColor, light, 0.35);
    const along = Math.min(1, Math.max(0, (zB - z) / t));
    (regionColors[TAIL] as Color).lerpColors(back, tailTip, smoothstep(0.4, 1, along) * 0.8);
    mixed.setRGB(0, 0, 0);
    let total = 0;
    for (let r = 0; r < REGIONS; r++) {
      const w = weights[r] as number;
      if (w <= 0) continue;
      mixed.r += (regionColors[r] as Color).r * w;
      mixed.g += (regionColors[r] as Color).g * w;
      mixed.b += (regionColors[r] as Color).b * w;
      total += w;
    }
    mixed.multiplyScalar(1 / (total || 1));
    const ao = sculpt.occlusion(
      x,
      y,
      z,
      normal.getX(i),
      normal.getY(i),
      normal.getZ(i),
      0.06 * scale,
    );
    // Contact darkening near the ground, and a little in creases.
    const ground = 1 - 0.25 * (1 - smoothstep(0, 0.12 * E, y));
    mixed.multiplyScalar((1 - 0.32 * ao) * ground);
    colors[i * 3] = mixed.r;
    colors[i * 3 + 1] = mixed.g;
    colors[i * 3 + 2] = mixed.b;
  }
  geometry.setAttribute("color", new BufferAttribute(colors, 3));

  // Skin: every vertex follows the bones of the shapes it's made of (the two strongest).
  const boneWeights = new Float64Array(rig.bones.length);
  rig.add(geometry, (x, y, z) => {
    boneWeights.fill(0);
    sculpt.influences(
      x,
      y,
      z,
      0.02 * scale,
      (bone, w) => {
        boneWeights[bone] = (boneWeights[bone] as number) + w;
      },
      () => {},
    );
    let a = 0;
    let b = 0;
    for (let i = 1; i < boneWeights.length; i++) {
      if ((boneWeights[i] as number) > (boneWeights[a] as number)) a = i;
    }
    if (a === 0) b = 1;
    for (let i = 0; i < boneWeights.length; i++) {
      if (i !== a && (boneWeights[i] as number) > (boneWeights[b] as number)) b = i;
    }
    const wa = boneWeights[a] as number;
    const wb = boneWeights[b] as number;
    return [a, b, wa / (wa + wb || 1)];
  });

  // Eyes: plain glossy black beads set into the face under the brows, a little to the sides.
  const eyeRadius = 0.145 * R;
  const eyeY = head.y + 0.1 * R;
  const eyes = rig.bone("eyes", headBone, 0, eyeY, head.z + 0.5 * R);
  const segments = 8 + detail * 4;
  for (const s of [-1, 1]) {
    const direction = v(-s * 0.32, 0.05, -1).normalize();
    const target = v(s * 0.34 * R, eyeY, head.z + 0.6 * R);
    const hit = sculpt.hit(target.clone().addScaledVector(direction, -0.5), direction, 1);
    const at = (hit ?? target).addScaledVector(direction, 0.35 * eyeRadius);
    const eye = new SphereGeometry(eyeRadius, segments, Math.max(6, segments - 2));
    eye.deleteAttribute("uv");
    eye.scale(1, 0.9, 0.75);
    eye.translate(at.x, at.y, at.z);
    rig.add(paintSolid(eye, palette.eyeBlack), eyes, true);
  }

  // Nose: a big glossy button on the end of the muzzle.
  const noseFrom = v(0, muzzleEnd.y + 0.12 * R, muzzleEnd.z + 0.5);
  const noseHit = sculpt.hit(noseFrom, v(0, 0, -1), 1) ?? muzzleEnd;
  const nose = new SphereGeometry(0.2 * R, segments, Math.max(6, segments - 2));
  nose.deleteAttribute("uv");
  nose.scale(1.2, 0.85, 0.8);
  nose.translate(noseHit.x, noseHit.y - 0.02 * R, noseHit.z - 0.06 * R);
  rig.add(paintSolid(nose, palette[c.nose]), headBone, true);

  return rig.build();
}
