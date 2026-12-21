/**
 * The online server: `bun server/index.ts`. A plain Bun program: HTTP and
 * WebSockets with Bun.serve, standard Postgres with Bun's SQL client, settings
 * from environment variables only (server/config.ts), logs to standard output.
 * Runs anywhere Bun runs.
 */
import { LIVE_PATH } from "../shared/protocol.ts";
import { App } from "./app.ts";
import { readConfig } from "./config.ts";
import { connect, migrate } from "./db.ts";
import type { SocketData } from "./live.ts";

const config = readConfig();
const sql = connect(config.databaseUrl);
const applied = await migrate(sql);
if (applied.length > 0) console.log(`Applied migrations: ${applied.join(", ")}`);

const app = new App({ sql, corsOrigin: config.corsOrigin, adminToken: config.adminToken });

const server = Bun.serve<SocketData>({
  port: config.port,
  fetch(request, server) {
    if (new URL(request.url).pathname === LIVE_PATH) {
      if (server.upgrade(request, { data: { playerId: null } })) return undefined;
      return new Response("Expected a WebSocket", { status: 426 });
    }
    return app.fetch(request);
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
  await server.stop(true);
  await sql.close();
  process.exit(0);
}
process.on("SIGINT", () => void stop());
process.on("SIGTERM", () => void stop());
