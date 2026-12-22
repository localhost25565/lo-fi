import { expect, test } from "bun:test";
import { App } from "../../server/app.ts";
import type { Sql } from "../../server/db.ts";
import { DELETION_DAYS } from "../../server/players.ts";
import { PRIVACY_TEXT } from "../../src/text/pages.ts";
import { call, clock, describeDb, signUp, useApp } from "./helpers.ts";

const ctx = useApp();

function form(app: App, fields: Record<string, string>, client = "local"): Promise<Response> {
  return app.fetch(
    new Request("http://test/delete-account", {
      method: "POST",
      body: new URLSearchParams(fields),
    }),
    client,
  );
}

test("the privacy policy lists everything the game sends", async () => {
  // Pages and limits that need no database: an app with a stand-in that's never queried.
  const app = new App({ sql: null as unknown as Sql });
  const response = await app.fetch(new Request("http://test/privacy"));
  expect(response.status).toBe(200);
  const html = await response.text();
  for (const [data] of PRIVACY_TEXT.online) expect(html).toContain(data);
  expect(html).toContain('href="/delete-account"');
  const page = await app.fetch(new Request("http://test/delete-account"));
  expect(await page.text()).toContain('name="code"');
});

test("each client is limited: too many requests get 429 and the game is told to wait", async () => {
  const app = new App({
    sql: null as unknown as Sql,
    limits: {
      requests: { perMinute: 60, burst: 2 },
      accounts: { perMinute: 1, burst: 1 },
    },
    now: () => 0,
  });
  const get = (client: string) => app.fetch(new Request("http://test/privacy"), client);
  expect((await get("a")).status).toBe(200);
  expect((await get("a")).status).toBe(200);
  const limited = await get("a");
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("60");
  expect(await limited.json()).toEqual({ error: "limit", detail: "too many requests" });
  expect((await get("b")).status).toBe(200);
});

describeDb("account deletion requests", () => {
  test("a request from the web page deletes the account after the wait", async () => {
    const player = await signUp(ctx.app, "Juniper");
    const reply = await form(ctx.app, { code: player.friendCode.toLowerCase(), name: "juniper" });
    expect(reply.status).toBe(200);
    expect(await ctx.app.players.deletionRequested(player.id)).toBe(true);

    clock.now += (DELETION_DAYS - 1) * 86_400_000;
    await ctx.app.purgeDeletions();
    expect(await ctx.app.players.get(player.id)).not.toBeNull();

    clock.now += 2 * 86_400_000;
    await ctx.app.purgeDeletions();
    expect(await ctx.app.players.get(player.id)).toBeNull();
    expect((await player.call("GET", "/account")).status).toBe(401);
  });

  test("signing in cancels the request: an account that's still played isn't deleted", async () => {
    const player = await signUp(ctx.app, "Clover");
    await form(ctx.app, { code: player.friendCode, name: "Clover" });
    expect((await player.call("GET", "/account")).status).toBe(200);
    expect(await ctx.app.players.deletionRequested(player.id)).toBe(false);
    clock.now += (DELETION_DAYS + 1) * 86_400_000;
    await ctx.app.purgeDeletions();
    expect(await ctx.app.players.get(player.id)).not.toBeNull();
  });

  test("a wrong name does nothing, and the page doesn't say whether the account exists", async () => {
    const player = await signUp(ctx.app, "Sorrel");
    const wrong = await form(ctx.app, { code: player.friendCode, name: "Someone" });
    const none = await form(ctx.app, { code: "AAAA-AAAA", name: "Nobody" });
    expect(await wrong.text()).toBe(await none.text());
    expect(await ctx.app.players.deletionRequested(player.id)).toBe(false);
    expect((await call(ctx.app, "GET", "/account")).status).toBe(401);
  });
});
