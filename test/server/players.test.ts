import { expect, test } from "bun:test";
import { App } from "../../server/app.ts";
import type { Sql } from "../../server/db.ts";
import type { Socket } from "../../server/live.ts";
import { LINK_CODE_SECONDS } from "../../server/players.ts";
import { call, clock, describeDb, friends, game, signUp, useApp } from "./helpers.ts";

const ctx = useApp();

describeDb("accounts", () => {
  test("signing up needs only a name that passes the filter", async () => {
    const bad = await call(ctx.app, "POST", "/account", { name: "www.example.com" });
    expect(bad.status).toBe(422);
    expect(bad.body.error).toBe("name");

    const player = await signUp(ctx.app, "  Kiwi  ");
    const me = await player.call("GET", "/account");
    expect(me.status).toBe(200);
    expect((me.body.account as { name: string }).name).toBe("Kiwi");
    expect(player.friendCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });

  test("a wrong or missing token is refused", async () => {
    expect((await call(ctx.app, "GET", "/account")).status).toBe(401);
    const player = await signUp(ctx.app);
    const forged = Object.assign(Object.create(Object.getPrototypeOf(player)), player, {
      token: `${player.token}x`,
    });
    expect((await forged.call("GET", "/account")).status).toBe(401);
  });

  test("renaming goes through the name filter on the server", async () => {
    const player = await signUp(ctx.app);
    expect((await player.call("PUT", "/account/name", { name: "fuuuck" })).status).toBe(422);
    const ok = await player.call("PUT", "/account/name", { name: "Pip" });
    expect((ok.body.account as { name: string }).name).toBe("Pip");
  });

  test("a link code signs in another device once, and only for a while", async () => {
    const player = await signUp(ctx.app, "Mo");
    const { body } = await player.call("POST", "/account/link-code");
    const linked = await call(ctx.app, "POST", "/account/link", { code: String(body.code) });
    expect(linked.status).toBe(200);
    expect((linked.body.account as { id: string }).id).toBe(player.id);
    // Both devices stay signed in.
    expect((await player.call("GET", "/account")).status).toBe(200);
    // Used once.
    expect((await call(ctx.app, "POST", "/account/link", { code: String(body.code) })).status).toBe(
      404,
    );
    // Expired.
    const late = await player.call("POST", "/account/link-code");
    clock.now += (LINK_CODE_SECONDS + 1) * 1000;
    expect(
      (await call(ctx.app, "POST", "/account/link", { code: String(late.body.code) })).status,
    ).toBe(404);
  });

  test("deleting an account removes everything the server holds for the player", async () => {
    const [a, b] = await friends(ctx.app);
    await a.upload(game());
    await b.call("POST", "/report", { id: a.id, reason: "name" });
    await a.call("POST", "/report", { id: b.id, reason: "home" });
    const deleted = await a.call("DELETE", "/account");
    expect(deleted.body).toEqual({ deleted: true });
    expect((await a.call("GET", "/account")).status).toBe(401);
    const sql = ctx.sql;
    const counts = await sql`SELECT
      (SELECT count(*) FROM players WHERE id = ${a.id})::int AS players,
      (SELECT count(*) FROM tokens WHERE player_id = ${a.id})::int AS tokens,
      (SELECT count(*) FROM saves WHERE player_id = ${a.id})::int AS saves,
      (SELECT count(*) FROM friends WHERE player_id = ${a.id} OR friend_id = ${a.id})::int AS friends,
      (SELECT count(*) FROM reports WHERE reporter_id = ${a.id} OR reported_id = ${a.id})::int AS reports`;
    expect(counts[0]).toEqual({ players: 0, tokens: 0, saves: 0, friends: 0, reports: 0 });
    const list = await b.call("GET", "/friends");
    expect(list.body.friends).toEqual([]);
  });

  test("health answers without signing in", async () => {
    const health = await call(ctx.app, "GET", "/health");
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);
  });
});

test("a live connection must sign in first: pings can't keep an anonymous one open", async () => {
  const app = new App({ sql: {} as Sql });
  const closed: number[] = [];
  const sent: string[] = [];
  const socket = {
    data: { playerId: null as string | null },
    send: (text: string) => sent.push(text),
    close: (code: number) => closed.push(code),
  } as unknown as Socket;
  await app.message(socket, JSON.stringify({ type: "ping" }));
  expect(sent).toEqual([]);
  expect(closed).toEqual([1008]);

  const signedIn = { ...socket, data: { playerId: "someone" } } as unknown as Socket;
  closed.length = 0;
  await app.message(signedIn, JSON.stringify({ type: "ping" }));
  expect(sent).toEqual([JSON.stringify({ type: "pong" })]);
  expect(closed).toEqual([]);
});
