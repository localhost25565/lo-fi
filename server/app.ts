import type {
  AcceptRequest,
  Account,
  ClaimRequest,
  ClientMessage,
  OfferRequest,
  ReportRequest,
  SaveUpload,
} from "../shared/protocol.ts";
import { PROTOCOL_VERSION } from "../shared/protocol.ts";
import { deletionPage, privacyPage } from "../shared/pages.ts";
import { adminPage, askForAdmin, isAdmin } from "./admin.ts";
import type { Sql } from "./db.ts";
import { Friends } from "./friends.ts";
import { HttpError, json, readJson, str, uuid } from "./http.ts";
import { LiveHub, type Socket } from "./live.ts";
import { Players } from "./players.ts";
import { type Limit, RateLimiter } from "./rateLimit.ts";
import { Safety } from "./safety.ts";
import { Saves } from "./saves.ts";
import { Trades } from "./trades.ts";

export type AppOptions = {
  sql: Sql;
  /** Which web origin may call the server ("*" for any). */
  corsOrigin?: string;
  /** Password for the admin page; null turns it off. */
  adminToken?: string | null;
  /** The time in milliseconds (tests pass their own). */
  now?: () => number;
  /**
   * Requests each client may make (by address): `requests` for everything,
   * `accounts` also for signing up, linking a device and deletion requests.
   * Null (tests): no limits.
   */
  limits?: { requests: Limit; accounts: Limit } | null;
};

/** Production request limits: plenty for the game, which calls every few seconds at most. */
export const LIMITS: { requests: Limit; accounts: Limit } = {
  requests: { perMinute: 120, burst: 60 },
  accounts: { perMinute: 2, burst: 10 },
};

type Handler = (request: Request, me: Account, params: string[]) => Promise<unknown>;

/**
 * The online server's routes, as a plain `fetch(request)` so tests can call it
 * directly, with no network. `server/index.ts` hands it to `Bun.serve`.
 */
export class App {
  readonly live = new LiveHub();
  readonly players: Players;
  readonly saves: Saves;
  readonly friends: Friends;
  readonly trades: Trades;
  readonly safety: Safety;
  #sql: Sql;
  #cors: string;
  #adminToken: string | null;
  #routes: { method: string; path: RegExp; handler: Handler }[] = [];
  #requests: RateLimiter | null;
  #accounts: RateLimiter | null;

  constructor(options: AppOptions) {
    const now = options.now ?? Date.now;
    this.#sql = options.sql;
    this.#cors = options.corsOrigin ?? "*";
    this.#adminToken = options.adminToken ?? null;
    const limits = options.limits ?? null;
    this.#requests = limits ? new RateLimiter(limits.requests, now) : null;
    this.#accounts = limits ? new RateLimiter(limits.accounts, now) : null;
    this.players = new Players(options.sql, now);
    this.saves = new Saves(options.sql);
    this.friends = new Friends(options.sql, this.players, this.live);
    this.trades = new Trades(options.sql, this.saves, this.live, (a, b) =>
      this.friends.areFriends(a, b),
    );
    this.safety = new Safety(options.sql, this.live, now);
    this.live.onPresence = (id, online) => void this.#tellFriends(id, online);
    this.#addRoutes();
  }

  #route(method: string, path: string, handler: Handler): void {
    const pattern = new RegExp(`^${path.replace(/:\w+/g, "([^/]+)")}$`);
    this.#routes.push({ method, path: pattern, handler });
  }

  #addRoutes(): void {
    this.#route("GET", "/account", async (_r, me) => {
      // The game asks for its account when it starts: the account is still played.
      await this.players.cancelDeletion(me.id);
      return { account: me };
    });
    this.#route("PUT", "/account/name", async (r, me) => {
      const body = await readJson(r);
      return { account: await this.players.rename(me.id, str(body.name, "name", 64)) };
    });
    this.#route("DELETE", "/account", async (_r, me) => {
      const tell = await this.players.delete(me.id);
      this.live.drop(me.id);
      this.live.send(tell, { type: "friends" });
      this.live.send(tell, { type: "trades" });
      return { deleted: true };
    });
    this.#route("POST", "/account/link-code", async (_r, me) => this.players.linkCode(me.id));

    this.#route("GET", "/save/meta", async (_r, me) => ({ meta: await this.saves.meta(me.id) }));
    this.#route("GET", "/save", async (_r, me) => this.saves.download(me.id));
    this.#route("PUT", "/save", async (r, me) => {
      const body = await readJson(r);
      return { meta: await this.saves.upload(me.id, body as unknown as SaveUpload) };
    });

    this.#route("GET", "/friends", async (_r, me) => this.friends.list(me.id));
    this.#route("POST", "/friends/add", async (r, me) => {
      const body = await readJson(r);
      return { status: await this.friends.add(me.id, str(body.code, "code", 20)) };
    });
    this.#route("POST", "/friends/accept", async (r, me) => {
      await this.friends.accept(me.id, uuid((await readJson(r)).id));
      return { ok: true };
    });
    this.#route("POST", "/friends/decline", async (r, me) => {
      await this.friends.decline(me.id, uuid((await readJson(r)).id));
      return { ok: true };
    });
    this.#route("POST", "/friends/remove", async (r, me) => {
      const them = uuid((await readJson(r)).id);
      await this.friends.remove(me.id, them, (tx) => this.trades.cancelBetween(tx, me.id, them));
      return { ok: true };
    });
    this.#route("GET", "/friends/:id/home", async (_r, me, [rawId]) => {
      const them = uuid(rawId);
      if (!(await this.friends.areFriends(me.id, them))) throw new HttpError("not-allowed");
      const player = await this.players.get(them);
      if (!player) throw new HttpError("not-found");
      return { player: { id: player.id, name: player.name }, save: await this.saves.home(them) };
    });

    this.#route("GET", "/trades", async (_r, me) => ({ trades: await this.trades.list(me.id) }));
    this.#route("POST", "/trades", async (r, me) =>
      this.trades.offer(me.id, (await readJson(r)) as unknown as OfferRequest),
    );
    this.#route("POST", "/trades/:id/accept", async (r, me, [id]) =>
      this.trades.accept(me.id, id, (await readJson(r)) as unknown as AcceptRequest),
    );
    this.#route("POST", "/trades/:id/decline", async (_r, me, [id]) => {
      await this.trades.decline(me.id, id);
      return { ok: true };
    });
    this.#route("POST", "/trades/:id/cancel", async (_r, me, [id]) => {
      await this.trades.cancel(me.id, id);
      return { ok: true };
    });
    this.#route("GET", "/deliveries", async (_r, me) => ({
      deliveries: await this.trades.deliveries(me.id),
    }));
    this.#route("POST", "/deliveries/claim", async (r, me) => ({
      meta: await this.trades.claim(me.id, (await readJson(r)) as unknown as ClaimRequest),
    }));

    this.#route("POST", "/block", async (r, me) => {
      const them = uuid((await readJson(r)).id);
      await this.safety.block(me.id, them, (tx) => this.trades.cancelBetween(tx, me.id, them));
      return { ok: true };
    });
    this.#route("POST", "/unblock", async (r, me) => {
      await this.safety.unblock(me.id, (await readJson(r)).id);
      return { ok: true };
    });
    this.#route("POST", "/report", async (r, me) => {
      await this.safety.report(me.id, (await readJson(r)) as unknown as ReportRequest);
      return { ok: true };
    });
  }

  #headers(): Record<string, string> {
    return {
      "access-control-allow-origin": this.#cors,
      "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
      "access-control-max-age": "86400",
      vary: "origin",
    };
  }

  /**
   * Whether a client (its address) may make one more request now; counts it.
   * Also used before a WebSocket upgrade.
   */
  allow(client: string): boolean {
    return !this.#requests || this.#requests.take(client) === 0;
  }

  /** The same for account requests, which are limited much more. */
  #allowAccount(client: string): boolean {
    return !this.#accounts || this.#accounts.take(client) === 0;
  }

  /** Purges accounts whose web deletion request has waited long enough. Run hourly. */
  async purgeDeletions(): Promise<void> {
    const tell = await this.players.purgeDeletions();
    this.live.send(tell, { type: "friends" });
    this.live.send(tell, { type: "trades" });
  }

  /** `client`: the caller's address, for request limits only (never stored). */
  async fetch(request: Request, client = "local"): Promise<Response> {
    const response = await this.#handle(request, client);
    for (const [name, value] of Object.entries(this.#headers())) {
      if (!response.headers.has(name)) response.headers.set(name, value);
    }
    return response;
  }

  async #handle(request: Request, client: string): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === "OPTIONS") return new Response(null, { status: 204 });
      if (!this.allow(client)) return tooMany(path);
      const accountRequest =
        request.method === "POST" &&
        (path === "/account" || path === "/account/link" || path === "/delete-account");
      if (accountRequest && !this.#allowAccount(client)) return tooMany(path);
      if (path === "/privacy" && request.method === "GET") return privacyPage("/delete-account");
      if (path === "/delete-account") {
        if (request.method === "GET") return deletionPage("form");
        if (request.method === "POST") {
          const form = await request.formData();
          await this.players.requestDeletion(
            str(form.get("code"), "code", 20),
            str(form.get("name"), "name", 64),
          );
          return deletionPage("sent");
        }
      }
      if (path === "/health" && request.method === "GET") {
        // Answers for any host's health checks; also how the game knows it can go online.
        await this.#sql`SELECT 1`;
        return json({ ok: true, protocol: PROTOCOL_VERSION });
      }
      if (path.startsWith("/admin")) return await this.#admin(request, path);
      if (path === "/account" && request.method === "POST") {
        const body = await readJson(request);
        return json(await this.players.signUp(str(body.name, "name", 64)), 201);
      }
      if (path === "/account/link" && request.method === "POST") {
        const body = await readJson(request);
        return json(await this.players.link(str(body.code, "code", 20)));
      }
      for (const route of this.#routes) {
        if (route.method !== request.method) continue;
        const match = route.path.exec(path);
        if (!match) continue;
        const me = await this.#signedIn(request);
        return json(await route.handler(request, me, match.slice(1)));
      }
      return json({ error: "not-found" }, 404);
    } catch (error) {
      if (error instanceof HttpError) return json(error.toBody(), error.status);
      console.error(`${request.method} ${path} failed:`, error);
      return json({ error: "server" }, 500);
    }
  }

  async #signedIn(request: Request): Promise<Account> {
    const header = request.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    const me = token ? await this.players.byToken(token) : null;
    if (!me) throw new HttpError("unauthorized");
    return me;
  }

  async #admin(request: Request, path: string): Promise<Response> {
    if (!this.#adminToken) return json({ error: "not-found" }, 404);
    if (!isAdmin(request, this.#adminToken)) return askForAdmin();
    if (request.method === "GET" && path === "/admin") return adminPage(this.safety);
    if (request.method === "POST") {
      // Browsers send basic auth with forms from any site: only the admin page's own forms count.
      if (!sameOrigin(request)) return json({ error: "not-allowed" }, 403);
      const form = await request.formData();
      const id = uuid(form.get("id"));
      if (path === "/admin/reset-name") {
        await this.safety.resetName(id);
        await this.safety.resolve(id, "name");
      } else if (path === "/admin/resolve") {
        await this.safety.resolve(id, str(form.get("reason"), "reason", 20));
      } else {
        return json({ error: "not-found" }, 404);
      }
      return new Response(null, { status: 303, headers: { location: "/admin" } });
    }
    return json({ error: "not-found" }, 404);
  }

  async #tellFriends(playerId: string, online: boolean): Promise<void> {
    try {
      const rows = await this.#sql`SELECT friend_id FROM friends WHERE player_id = ${playerId}`;
      this.live.send(
        rows.map((r: { friend_id: string }) => r.friend_id),
        { type: "presence", id: playerId, online },
      );
    } catch (error) {
      console.error("Could not tell friends about presence:", error);
    }
  }

  // ---------- The WebSocket ----------

  /** A message on a live connection: the first one must sign in. */
  async message(socket: Socket, text: string | Buffer): Promise<void> {
    let message: ClientMessage;
    try {
      message = JSON.parse(String(text)) as ClientMessage;
    } catch {
      socket.close(1003, "not JSON");
      return;
    }
    if (!socket.data.playerId && message.type !== "hello") {
      // Only signed-in connections stay open: pings would keep an anonymous one alive for good.
      socket.close(1008, "hello first");
      return;
    }
    if (message.type === "ping") {
      socket.send(JSON.stringify({ type: "pong" }));
      return;
    }
    if (message.type !== "hello" || socket.data.playerId) return;
    const me = await this.players.byToken(String(message.token ?? ""));
    if (!me) {
      socket.close(4001, "unauthorized");
      return;
    }
    socket.data.playerId = me.id;
    await this.players.cancelDeletion(me.id);
    this.live.add(me.id, socket);
    socket.send(JSON.stringify({ type: "ready" }));
  }

  close(socket: Socket): void {
    if (socket.data.playerId) this.live.remove(socket.data.playerId, socket);
  }
}

/** Too many requests from one client: the game backs off; the web page says so. */
function tooMany(path: string): Response {
  if (path === "/delete-account") return deletionPage("too-many");
  const response = json({ error: "limit", detail: "too many requests" }, 429);
  response.headers.set("retry-after", "60");
  return response;
}

/** Whether a request comes from a page of this server (or from no page at all). */
function sameOrigin(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}
