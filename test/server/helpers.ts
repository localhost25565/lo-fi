import { afterAll, beforeAll, describe } from "bun:test";
import { LOOK_PRESETS } from "../../src/content/character.ts";
import { encode, toSave } from "../../src/save/codec.ts";
import type { Kind } from "../../src/sim/entities/breed.ts";
import { createNewGame } from "../../src/sim/newGame.ts";
import type { CharacterLook } from "../../src/sim/player.ts";
import type { World } from "../../src/sim/world.ts";
import { App } from "../../server/app.ts";
import { type Sql, connect, migrate } from "../../server/db.ts";

/**
 * Server tests run against a real Postgres when DATABASE_URL is set (see
 * README), and are skipped otherwise. Every test makes its own players, so the
 * order tests run in doesn't matter and nothing depends on what's already there.
 */
export const DATABASE_URL = process.env.DATABASE_URL;
export const describeDb = describe.skipIf(!DATABASE_URL);

/** A clock tests move by hand. */
export const clock = { now: Date.UTC(2026, 0, 1) };

export type Ctx = { sql: Sql; app: App };

/** Sets up the app for a test file; the returned object is filled in before the tests run. */
export function useApp(): Ctx {
  const ctx = {} as Ctx;
  beforeAll(async () => {
    if (!DATABASE_URL) return;
    ctx.sql = connect(DATABASE_URL);
    await migrate(ctx.sql);
    ctx.app = new App({ sql: ctx.sql, adminToken: "admin-secret", now: () => clock.now });
  });
  afterAll(async () => {
    await ctx.sql?.close();
  });
  return ctx;
}

export type Reply = { status: number; body: Record<string, unknown> };

/** A signed-in player calling the app directly (no network). */
export class Client {
  readonly app: App;
  readonly token: string;
  readonly id: string;
  readonly friendCode: string;
  /** The cloud version this client last matched. */
  base = 0;

  constructor(app: App, token: string, id: string, friendCode: string) {
    this.app = app;
    this.token = token;
    this.id = id;
    this.friendCode = friendCode;
  }

  async call(method: string, path: string, body?: unknown): Promise<Reply> {
    const response = await this.app.fetch(
      new Request(`http://test${path}`, {
        method,
        headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  }

  /** Uploads a world as this player's cloud save and remembers the new version. */
  async upload(world: World): Promise<Reply> {
    const reply = await this.call("PUT", "/save", { base: this.base, data: await saveData(world) });
    if (reply.status === 200) this.base = (reply.body.meta as { version: number }).version;
    return reply;
  }
}

export async function call(app: App, method: string, path: string, body?: unknown): Promise<Reply> {
  const response = await app.fetch(
    new Request(`http://test${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

export async function signUp(app: App, name = "Tester"): Promise<Client> {
  const reply = await call(app, "POST", "/account", { name });
  if (reply.status !== 201) throw new Error(`sign up failed: ${JSON.stringify(reply.body)}`);
  const account = reply.body.account as { id: string; friendCode: string };
  return new Client(app, reply.body.token as string, account.id, account.friendCode);
}

/** Two players who are friends. */
export async function friends(app: App): Promise<[Client, Client]> {
  const a = await signUp(app, "Ana");
  const b = await signUp(app, "Ben");
  await a.call("POST", "/friends/add", { code: b.friendCode });
  await b.call("POST", "/friends/accept", { id: a.id });
  return [a, b];
}

/** A new game with one pet of a kind (seeded, so always the same). */
export function game(kind: Kind = "cat", seed = 42): World {
  const world = createNewGame({
    seed,
    kind,
    name: "Tester",
    look: LOOK_PRESETS[0] as CharacterLook,
  });
  world.wallet.earn(500);
  world.inventory.add("medicine", 3);
  return world;
}

/** A save as the game sends it: gzipped JSON, base64. */
export async function saveData(world: World): Promise<string> {
  return Buffer.from(await encode(toSave(world))).toString("base64");
}
