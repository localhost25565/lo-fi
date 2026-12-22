/**
 * The online server: `bun server/index.ts`. A plain Bun program: HTTP and
 * WebSockets with Bun.serve, standard Postgres with Bun's SQL client, settings
 * from environment variables only (server/config.ts), logs to standard output.
 * Runs anywhere Bun runs.
 */
import { LIVE_PATH } from "../shared/protocol.ts";
import { App, LIMITS } from "./app.ts";
import { readConfig } from "./config.ts";
import { connect, migrate } from "./db.ts";
import type { SocketData } from "./live.ts";
import { forwardedClient } from "./rateLimit.ts";

const config = readConfig();
const sql = connect(config.databaseUrl);
const applied = await migrate(sql);
if (applied.length > 0) console.log(`Applied migrations: ${applied.join(", ")}`);

const app = new App({
  sql,
  corsOrigin: config.corsOrigin,
  adminToken: config.adminToken,
  limits: LIMITS,
});

/** The caller's address, for request limits only: from the host's proxy if it has one. */
function clientOf(request: Request, server: Bun.Server<SocketData>): string {
  const direct = server.requestIP(request)?.address ?? "unknown";
  return config.trustProxy
    ? forwardedClient(request.headers.get("x-forwarded-for"), direct)
    : direct;
}

// Accounts asked to be deleted from the web page: delete those whose wait is over.
const purge = () =>
  void app.purgeDeletions().catch((error) => console.error("Purge failed:", error));
purge();
const purgeTimer = setInterval(purge, 60 * 60 * 1000);

const server = Bun.serve<SocketData>({
  port: config.port,
  fetch(request, server) {
    const client = clientOf(request, server);
    if (new URL(request.url).pathname === LIVE_PATH) {
      if (!app.allow(client)) return new Response("Too many requests", { status: 429 });
      if (server.upgrade(request, { data: { playerId: null } })) return undefined;
      return new Response("Expected a WebSocket", { status: 426 });
    }
    return app.fetch(request, client);
  },
  websocket: {
    // Phones drop idle connections; the game pings, and Bun closes dead ones.
    idleTimeout: 120,
    message: (socket, text) => void app.message(socket, text),
    close: (socket) => app.close(socket),
  },
});

console.log(`lo-fi server listening on ${server.url}`);

async function stop(): Promise<void> {
  // Closes open connections too: games reconnect quietly when the server is back.
  clearInterval(purgeTimer);
  await server.stop(true);
  await sql.close();
  process.exit(0);
}
process.on("SIGINT", () => void stop());
process.on("SIGTERM", () => void stop());
