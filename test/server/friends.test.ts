import { expect, test } from "bun:test";
import { describeDb, signUp, useApp } from "./helpers.ts";

const ctx = useApp();

type List = {
  friends: { id: string; name: string }[];
  requests: { id: string; name: string; direction: string }[];
};

describeDb("friends", () => {
  test("add by friend code, then accept", async () => {
    const a = await signUp(ctx.app, "Ana");
    const b = await signUp(ctx.app, "Ben");
    const added = await a.call("POST", "/friends/add", { code: b.friendCode.toLowerCase() });
    expect(added.body.status).toBe("requested");
    const pending = (await b.call("GET", "/friends")).body as List;
    expect(pending.requests).toEqual([{ id: a.id, name: "Ana", direction: "in" }]);
    expect((await b.call("POST", "/friends/accept", { id: a.id })).status).toBe(200);
    const list = (await a.call("GET", "/friends")).body as List;
    expect(list.friends.map((f) => f.name)).toEqual(["Ben"]);
    expect(list.requests).toEqual([]);
  });

  test("asking each other makes friends at once", async () => {
    const a = await signUp(ctx.app);
    const b = await signUp(ctx.app);
    await a.call("POST", "/friends/add", { code: b.friendCode });
    const back = await b.call("POST", "/friends/add", { code: a.friendCode });
    expect(back.body.status).toBe("friends");
  });

  test("decline, remove, and no adding yourself or a code that doesn't exist", async () => {
    const a = await signUp(ctx.app);
    const b = await signUp(ctx.app);
    expect((await a.call("POST", "/friends/add", { code: a.friendCode })).status).toBe(403);
    expect((await a.call("POST", "/friends/add", { code: "ZZZZ-ZZZZ" })).status).toBe(404);
    await a.call("POST", "/friends/add", { code: b.friendCode });
    await b.call("POST", "/friends/decline", { id: a.id });
    expect(((await b.call("GET", "/friends")).body as List).requests).toEqual([]);
    expect((await b.call("POST", "/friends/accept", { id: a.id })).status).toBe(410);

    await a.call("POST", "/friends/add", { code: b.friendCode });
    await b.call("POST", "/friends/accept", { id: a.id });
    await a.call("POST", "/friends/remove", { id: b.id });
    expect(((await b.call("GET", "/friends")).body as List).friends).toEqual([]);
  });
});
