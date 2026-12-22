/**
 * The server's settings, from environment variables only, so it runs the same
 * on any host (see "No lock-in" in GAME_PLAN.md).
 */
export type Config = {
  /** Port to listen on. PORT, default 8787. */
  port: number;
  /** Standard Postgres connection URL. DATABASE_URL (required). */
  databaseUrl: string;
  /** Which web origin may call the server. CORS_ORIGIN, default "*" (tokens, never cookies). */
  corsOrigin: string;
  /** Password for the reports admin page (HTTP basic auth). ADMIN_TOKEN; unset: no admin page. */
  adminToken: string | null;
  /**
   * Whether the server runs behind a proxy (most hosts) that puts the client's
   * address in X-Forwarded-For: used only for request limits. TRUST_PROXY=1.
   */
  trustProxy: boolean;
};

export function readConfig(env: Record<string, string | undefined> = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");
  const port = Number(env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("PORT is not a port");
  return {
    port,
    databaseUrl,
    corsOrigin: env.CORS_ORIGIN || "*",
    adminToken: env.ADMIN_TOKEN || null,
    trustProxy: env.TRUST_PROXY === "1" || env.TRUST_PROXY === "true",
  };
}
