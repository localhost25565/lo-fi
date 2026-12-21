/**
 * App icons drawn in code at build time (no image files in the repository):
 * a soft paw print on a sky-to-mint gradient, as SVG and as PNGs.
 */
import { deflateSync } from "node:zlib";

export type Icon = {
  file: string;
  data: Uint8Array | string;
  sizes: string;
  type: string;
  purpose?: "any" | "maskable";
  /** Listed in the web app manifest (the Apple touch icon is linked from the page instead). */
  manifest: boolean;
};

// Colors from src/render/palette.ts (skyDay, mint, coral), as sRGB.
type Rgb = readonly [number, number, number];
const TOP: Rgb = [0xbf, 0xe3, 0xf2];
const BOTTOM: Rgb = [0xa8, 0xdc, 0xc4];
const PAW: Rgb = [0xf2, 0x9e, 0x8e];

type Ellipse = { x: number; y: number; rx: number; ry: number };

/** The paw in a unit square: one pad and four toes. */
const PAW_SHAPES: readonly Ellipse[] = [
  { x: 0.5, y: 0.63, rx: 0.18, ry: 0.15 },
  { x: 0.3, y: 0.43, rx: 0.075, ry: 0.09 },
  { x: 0.42, y: 0.32, rx: 0.075, ry: 0.09 },
  { x: 0.58, y: 0.32, rx: 0.075, ry: 0.09 },
  { x: 0.7, y: 0.43, rx: 0.075, ry: 0.09 },
];

/** Corner radius of the "any" icon's rounded square; full-bleed icons have none. */
const CORNER = 0.22;

function insidePaw(x: number, y: number, scale: number): boolean {
  // Scale about the center (maskable icons keep the paw inside the safe zone).
  const px = 0.5 + (x - 0.5) / scale;
  const py = 0.5 + (y - 0.5) / scale;
  for (const e of PAW_SHAPES) {
    const dx = (px - e.x) / e.rx;
    const dy = (py - e.y) / e.ry;
    if (dx * dx + dy * dy <= 1) return true;
  }
  return false;
}

function insideRoundedSquare(x: number, y: number, radius: number): boolean {
  if (radius <= 0) return true;
  const cx = Math.min(Math.max(x, radius), 1 - radius);
  const cy = Math.min(Math.max(y, radius), 1 - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius * radius;
}

/** Draws the icon as RGBA pixels, with 4×4 samples per pixel for smooth edges. */
function drawIcon(size: number, rounded: boolean, pawScale: number): Uint8Array {
  const pixels = new Uint8Array(size * size * 4);
  const samples = 4;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = (px + (sx + 0.5) / samples) / size;
          const y = (py + (sy + 0.5) / samples) / size;
          if (!insideRoundedSquare(x, y, rounded ? CORNER : 0)) continue;
          const color: Rgb = insidePaw(x, y, pawScale)
            ? PAW
            : [
                TOP[0] + (BOTTOM[0] - TOP[0]) * y,
                TOP[1] + (BOTTOM[1] - TOP[1]) * y,
                TOP[2] + (BOTTOM[2] - TOP[2]) * y,
              ];
          r += color[0];
          g += color[1];
          b += color[2];
          a++;
        }
      }
      const i = (py * size + px) * 4;
      if (a > 0) {
        pixels[i] = Math.round(r / a);
        pixels[i + 1] = Math.round(g / a);
        pixels[i + 2] = Math.round(b / a);
        pixels[i + 3] = Math.round((a / (samples * samples)) * 255);
      }
    }
  }
  return pixels;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** A minimal PNG encoder: 8-bit RGBA, no filtering, zlib-compressed. */
function encodePng(size: number, rgba: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  header.set([8, 6, 0, 0, 0], 8); // bit depth 8, RGBA, deflate, no filter method, no interlace
  const rows = new Uint8Array(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    rows.set(rgba.subarray(y * size * 4, (y + 1) * size * 4), y * (size * 4 + 1) + 1);
  }
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", new Uint8Array(deflateSync(rows, { level: 9 }))),
    chunk("IEND", new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

function hex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function svgIcon(): string {
  const shapes = PAW_SHAPES.map(
    (e) => `<ellipse cx="${e.x * 512}" cy="${e.y * 512}" rx="${e.rx * 512}" ry="${e.ry * 512}"/>`,
  ).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">` +
    `<defs><linearGradient id="g" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${hex(TOP)}"/><stop offset="1" stop-color="${hex(BOTTOM)}"/>` +
    `</linearGradient></defs>` +
    `<rect width="512" height="512" rx="${CORNER * 512}" fill="url(#g)"/>` +
    `<g fill="${hex(PAW)}">${shapes}</g></svg>\n`
  );
}

export function makeIcons(): Icon[] {
  const png = (size: number, rounded: boolean, pawScale: number) =>
    encodePng(size, drawIcon(size, rounded, pawScale));
  return [
    {
      file: "icon.svg",
      data: svgIcon(),
      sizes: "any",
      type: "image/svg+xml",
      purpose: "any",
      manifest: true,
    },
    {
      file: "icon-192.png",
      data: png(192, true, 1),
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
      manifest: true,
    },
    {
      file: "icon-512.png",
      data: png(512, true, 1),
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
      manifest: true,
    },
    {
      file: "icon-maskable-512.png",
      data: png(512, false, 0.75),
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
      manifest: true,
    },
    {
      file: "apple-touch-icon.png",
      data: png(180, false, 0.85),
      sizes: "180x180",
      type: "image/png",
      manifest: false,
    },
  ];
}
