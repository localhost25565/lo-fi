/**
 * Serves the built game in `dist/` for a local check: `bun run preview`.
 * A plain static server: any static host serves `dist/` the same way.
 * Reads PORT from the environment (default 4173).
 */
import { join, normalize } from "node:path";

const root = join(import.meta.dir, "..", "dist");
const port = Number(process.env.PORT ?? 4173);

const server = Bun.serve({
  port,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const path = normalize(join(root, decodeURIComponent(pathname)));
    if (!path.startsWith(root)) return new Response("Forbidden", { status: 403 });
    const file = Bun.file(pathname.endsWith("/") ? join(path, "index.html") : path);
    if (await file.exists()) return new Response(file);
    return new Response("Not found", { status: 404 });
  },
});

console.log(`Serving dist/ at ${server.url}`);
