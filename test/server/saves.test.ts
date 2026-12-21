import { expect, test } from "bun:test";
import { describeDb, friends, game, saveData, signUp, useApp } from "./helpers.ts";

const ctx = useApp();

describeDb("cloud saves", () => {
  test("each write builds on the version it names; a stale one is refused", async () => {
    const player = await signUp(ctx.app);
    const world = game();
    expect((await player.call("GET", "/save/meta")).body.meta).toEqual({
      version: 0,
      time: 0,
      tradeVersion: 0,
    });
    expect((await player.upload(world)).status).toBe(200);
    world.time = 120;
    const second = await player.upload(world);
    expect(second.body.meta).toEqual({ version: 2, time: 120, tradeVersion: 0 });
    // Another device still at version 1:
    const stale = await player.call("PUT", "/save", { base: 1, data: await saveData(world) });
    expect(stale.status).toBe(409);
    expect(stale.body.error).toBe("conflict");
  });

  test("a save the game can't load is refused", async () => {
    const player = await signUp(ctx.app);
    const junk = Buffer.from(Bun.gzipSync(new TextEncoder().encode('{"v":3,"pets":7}'))).toString(
      "base64",
    );
    const reply = await player.call("PUT", "/save", { base: 0, data: junk });
    expect(reply.status).toBe(422);
    expect(reply.body.error).toBe("save");
    const notGzip = await player.call("PUT", "/save", { base: 0, data: "aGVsbG8=" });
    expect(notGzip.status).toBe(422);
  });

  test("downloading gives back the same save", async () => {
    const player = await signUp(ctx.app);
    const data = await saveData(game("dog"));
    await player.call("PUT", "/save", { base: 0, data });
    const down = await player.call("GET", "/save");
    expect(down.body.data).toBe(data);
    expect((down.body.meta as { version: number }).version).toBe(1);
  });

  test("friends can visit a home: habitats and pets only, names checked again", async () => {
    const [a, b] = await friends(ctx.app);
    const world = game("bird");
    const pet = world.habitats[0]!.animals[0]!;
    // A changed game could put any name in its save; the server checks it again.
    pet.name = "sh1t";
    await a.upload(world);
    const home = await b.call("GET", `/friends/${a.id}/home`);
    expect(home.status).toBe(200);
    const save = home.body.save as Record<string, unknown>;
    expect(save.coins).toBeUndefined();
    expect(save.items).toBeUndefined();
    expect(save.player).toBeUndefined();
    const pets = save.pets as { name: string }[];
    expect(pets[0]!.name).toBe(pet.breed.name);

    const stranger = await signUp(ctx.app, "Stranger");
    expect((await stranger.call("GET", `/friends/${a.id}/home`)).status).toBe(403);
  });
});
