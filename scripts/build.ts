/**
 * Production build: `bun run build` (add `--dev` for a dev build that keeps the
 * dev overlay). Writes the installable, offline-ready game to `dist/`:
 *
 * - the game, split into hashed chunks, with three.js in its own chunk;
 * - `manifest.webmanifest` and icons drawn in code (scripts/icons.ts);
 * - `privacy.html`, the privacy policy (shared/pages.ts), public even with no server;
 * - `sw.js`, a service worker that precaches every file for offline play.
 */
import { createHash } from "node:crypto";
import { readdir, rename, rm } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import { privacyDocument } from "../shared/pages.ts";
import { makeIcons } from "./icons.ts";

const root = join(import.meta.dir, "..");
const outdir = join(root, "dist");
const dev = process.argv.includes("--dev");
const VENDOR_ENTRY = join(root, "src/three.vendor.ts");
const THEME_COLOR = "#bfe3f2";

/** Every TypeScript file under a folder, recursively. */
async function sourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => join(entry.parentPath, entry.name));
}

/**
 * Bun.build has no manual chunks. To put three.js in its own chunk, a second
 * entry point re-exports exactly the parts of `three` the game imports: code
 * reached from both entries goes into one shared chunk, and that is three.js.
 * The list is read from the source, so only the parts the game uses are kept.
 */
async function threeVendorEntry(): Promise<string> {
  // Module ("three" or "three/addons/…") → names imported from it.
  const modules = new Map<string, Set<string>>();
  const importFromThree = /import\s+(type\s+)?\{([^}]*)\}\s*from\s*["'](three(?:\/[^"']*)?)["']/g;
  for (const file of await sourceFiles(join(root, "src"))) {
    const code = await Bun.file(file).text();
    for (const match of code.matchAll(importFromThree)) {
      if (match[1]) continue; // `import type { … }` adds no code
      const module = match[3] ?? "three";
      const names = modules.get(module) ?? new Set<string>();
      modules.set(module, names);
      for (const specifier of (match[2] ?? "").split(",")) {
        const name = specifier.trim();
        if (name && !name.startsWith("type ")) names.add(name.split(/\s+as\s+/)[0] ?? name);
      }
    }
  }
  if (modules.size === 0) throw new Error("no three.js imports found in src/");
  return [...modules]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, names]) => `export { ${[...names].sort().join(", ")} } from "${module}";\n`)
    .join("");
}

async function buildGame(): Promise<void> {
  const result = await Bun.build({
    entrypoints: [join(root, "index.html"), VENDOR_ENTRY],
    files: { [VENDOR_ENTRY]: await threeVendorEntry() },
    outdir,
    target: "browser",
    splitting: true,
    minify: true,
    minChunkSize: 16384,
    sourcemap: "none",
    naming: {
      entry: "[name].[ext]",
      chunk: "[name]-[hash].[ext]",
      asset: "[name]-[hash].[ext]",
    },
    define: {
      "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production"),
      // The online server's address (none: the game has no online features).
      "process.env.LOFI_SERVER": JSON.stringify(process.env.LOFI_SERVER ?? ""),
    },
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("build failed");
  }
  // The vendor entry itself is only a re-export list nothing loads; drop it.
  await rm(join(outdir, "three.vendor.js"), { force: true });

  // Name the shared three.js chunk "three-[hash].js", keeping its hash.
  const outputs = result.outputs.filter((output) => !output.path.endsWith("three.vendor.js"));
  // With code splitting there are many chunks: three.js is the one with its renderer.
  let threeChunk: (typeof outputs)[number] | undefined;
  for (const output of outputs) {
    if (output.kind !== "chunk" || !output.path.endsWith(".js")) continue;
    if ((await output.text()).includes("WebGLRenderer")) {
      threeChunk = output;
      break;
    }
  }
  if (!threeChunk) throw new Error("no three.js chunk found");
  const oldName = basename(threeChunk.path);
  const newName = oldName.replace(/^[^-]+-/, "three-");
  await rename(threeChunk.path, join(outdir, newName));
  for (const output of outputs) {
    if (output === threeChunk || !/\.(js|html)$/.test(output.path)) continue;
    const text = await Bun.file(output.path).text();
    if (text.includes(oldName)) await Bun.write(output.path, text.replaceAll(oldName, newName));
  }
}

async function writeManifestAndIcons(): Promise<void> {
  const icons = makeIcons();
  for (const icon of icons) await Bun.write(join(outdir, icon.file), icon.data);
  const manifest = {
    name: "lo-fi",
    short_name: "lo-fi",
    description: "A chill pet care game.",
    start_url: "./",
    scope: "./",
    display: "standalone",
    orientation: "any",
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    icons: icons
      .filter((icon) => icon.manifest)
      .map((icon) => ({
        src: icon.file,
        sizes: icon.sizes,
        type: icon.type,
        purpose: icon.purpose,
      })),
  };
  await Bun.write(join(outdir, "manifest.webmanifest"), `${JSON.stringify(manifest, null, 2)}\n`);
}

/** Adds the manifest, the Apple touch icon and the service worker to index.html. */
async function finishHtml(): Promise<void> {
  const file = Bun.file(join(outdir, "index.html"));
  const head = [
    `<link rel="manifest" href="./manifest.webmanifest">`,
    `<link rel="icon" href="./icon.svg" type="image/svg+xml">`,
    `<link rel="apple-touch-icon" href="./apple-touch-icon.png">`,
    `<script>if("serviceWorker"in navigator)addEventListener("load",()=>navigator.serviceWorker.register("./sw.js"))</script>`,
  ].join("");
  const html = await file.text();
  if (!html.includes("</head>")) throw new Error("dist/index.html has no </head>");
  await Bun.write(file, html.replace("</head>", `${head}</head>`));
}

/** The privacy policy page, linking to the server's account deletion page when there is a server. */
async function writePrivacyPolicy(): Promise<void> {
  const server = (process.env.LOFI_SERVER ?? "").replace(/\/+$/, "");
  await Bun.write(
    join(outdir, "privacy.html"),
    privacyDocument(server ? `${server}/delete-account` : null),
  );
}

/** Builds the service worker with the list of every file to precache. */
async function buildServiceWorker(): Promise<void> {
  const files = (await readdir(outdir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => relative(outdir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .sort();
  // The cache version changes whenever any file does.
  const hash = createHash("sha256");
  for (const file of files) hash.update(file).update(await Bun.file(join(outdir, file)).bytes());
  const precache = ["./", ...files.filter((file) => file !== "index.html").map((f) => `./${f}`)];

  const result = await Bun.build({
    entrypoints: [join(root, "src/pwa/sw.ts")],
    outdir,
    target: "browser",
    minify: true,
    naming: "sw.js",
    define: {
      PRECACHE: JSON.stringify(precache),
      CACHE_VERSION: JSON.stringify(hash.digest("hex").slice(0, 16)),
    },
  });
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("service worker build failed");
  }
}

await rm(outdir, { recursive: true, force: true });
await buildGame();
await writeManifestAndIcons();
await finishHtml();
await writePrivacyPolicy();
await buildServiceWorker();

let total = 0;
for (const entry of await readdir(outdir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  const size = Bun.file(path).size;
  const gzip = Bun.gzipSync(await Bun.file(path).bytes()).length;
  total += gzip;
  console.log(
    `${relative(outdir, path).padEnd(36)} ${(size / 1024).toFixed(1).padStart(8)} KB  ` +
      `${(gzip / 1024).toFixed(1).padStart(7)} KB gzip`,
  );
}
console.log(`${dev ? "dev" : "production"} build in dist/: ${(total / 1024).toFixed(1)} KB gzip`);
