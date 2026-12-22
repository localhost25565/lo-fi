import { expect, test } from "bun:test";
import { MAX_REPORTS_PER_DAY } from "../../server/safety.ts";
import { describeDb, friends, game, saveData, signUp, useApp } from "./helpers.ts";

const ctx = useApp();

describeDb("block and report", () => {
  test("blocking ends the friendship, calls off trades and stops new requests", async () => {
    const [a, b] = await friends(ctx.app);
    const world = game();
    await a.upload(world);
    const given = world.give({ pets: [], items: { medicine: 1 }, coins: 10 });
    if (!given.ok) throw new Error("give failed");
    await a.call("POST", "/trades", {
      to: b.id,
      gives: given.value,
      asks: { pets: [], items: {}, coins: 0 },
      save: { base: a.base, data: await saveData(world) },
    });
    expect((await b.call("POST", "/block", { id: a.id })).status).toBe(200);
    expect((await b.call("GET", "/friends")).body.friends).toEqual([]);
    expect((await b.call("GET", "/friends")).body.blocked).toEqual([{ id: a.id, name: "Ana" }]);
    // The offer is off, and what it held goes back to Ana.
    const back = (await a.call("GET", "/deliveries")).body.deliveries as {
      reason: string;
      goods: { coins: number };
    }[];
    expect(back.map((d) => [d.reason, d.goods.coins])).toEqual([["returned", 10]]);
    // Ana can't reach Ben any more (it looks like a code that doesn't exist).
    expect((await a.call("POST", "/friends/add", { code: b.friendCode })).status).toBe(404);
    await b.call("POST", "/unblock", { id: a.id });
    expect((await a.call("POST", "/friends/add", { code: b.friendCode })).status).toBe(200);
  });

  test("reports reach the admin page, by reason, and can be handled", async () => {
    const a = await signUp(ctx.app, "Reporter");
    const b = await signUp(ctx.app, "Badname");
    expect(
      (await a.call("POST", "/report", { id: b.id, reason: "pet-name", petName: "Rex" })).status,
    ).toBe(200);
    expect((await a.call("POST", "/report", { id: b.id, reason: "rude" })).status).toBe(400);
    expect((await a.call("POST", "/report", { id: a.id, reason: "name" })).status).toBe(403);

    const reports = await ctx.app.safety.openReports();
    const mine = reports.find((r) => r.reportedId === b.id);
    expect(mine).toMatchObject({ reason: "pet-name", reportedName: "Badname", petName: "Rex" });

    const page = await ctx.app.fetch(new Request("http://test/admin"));
    expect(page.status).toBe(401);
    const auth = `Basic ${Buffer.from("admin:admin-secret").toString("base64")}`;
    const ok = await ctx.app.fetch(
      new Request("http://test/admin", { headers: { authorization: auth } }),
    );
    expect(await ok.text()).toContain("Badname");

    // A form on another site can't use the admin's saved password.
    const post = (origin: string) =>
      ctx.app.fetch(
        new Request("http://test/admin/reset-name", {
          method: "POST",
          headers: { authorization: auth, origin },
          body: new URLSearchParams({ id: b.id }),
        }),
      );
    expect((await post("https://elsewhere.example")).status).toBe(403);
    expect((await ctx.app.players.get(b.id))?.name).toBe("Badname");
    expect((await post("http://test")).status).toBe(303);
    expect((await ctx.app.players.get(b.id))?.name).not.toBe("Badname");

    await ctx.app.safety.resolve(b.id, "pet-name");
    expect((await ctx.app.safety.openReports()).some((r) => r.reportedId === b.id)).toBe(false);
  });

  test("reports are limited per day", async () => {
    const a = await signUp(ctx.app);
    const b = await signUp(ctx.app);
    for (let i = 0; i < MAX_REPORTS_PER_DAY; i++) {
      await a.call("POST", "/report", { id: b.id, reason: "other" });
    }
    expect((await a.call("POST", "/report", { id: b.id, reason: "other" })).status).toBe(429);
  });
});
