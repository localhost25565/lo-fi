import { expect, test } from "bun:test";
import type { Delivery, Trade } from "../../shared/protocol.ts";
import type { TradePick } from "../../src/sim/trade.ts";
import type { World } from "../../src/sim/world.ts";
import { type Client, describeDb, friends, game, saveData, signUp, useApp } from "./helpers.ts";

const ctx = useApp();

const NOTHING: TradePick = { pets: [], items: {}, coins: 0 };

/** Gives from a world and offers it to a friend, with the save that no longer has it. */
async function offer(from: Client, world: World, to: Client, pick: TradePick, asks = NOTHING) {
  await from.upload(world);
  const given = world.give(pick);
  if (!given.ok) throw new Error(`give failed: ${given.reason}`);
  const reply = await from.call("POST", "/trades", {
    to: to.id,
    gives: given.value,
    asks,
    save: { base: from.base, data: await saveData(world) },
  });
  if (reply.status === 200) from.base = (reply.body.meta as { version: number }).version;
  else world.takeBack(given.value);
  return { reply, trade: reply.body.trade as Trade };
}

async function deliveries(client: Client): Promise<Delivery[]> {
  return (await client.call("GET", "/deliveries")).body.deliveries as Delivery[];
}

/** Receives every delivery into a world and claims them with the save. */
async function claimAll(client: Client, world: World) {
  const list = await deliveries(client);
  for (const delivery of list) {
    const result = world.receive(delivery.goods, delivery.key);
    if (!result.ok) throw new Error(`receive failed: ${result.reason}`);
  }
  const reply = await client.call("POST", "/deliveries/claim", {
    keys: list.map((d) => d.key),
    save: { base: client.base, data: await saveData(world) },
  });
  if (reply.status === 200) client.base = (reply.body.meta as { version: number }).version;
  return reply;
}

describeDb("trades", () => {
  test("a pet for coins: offered, accepted, and both receive their side once", async () => {
    const [ana, ben] = await friends(ctx.app);
    const anaWorld = game("cat", 1);
    const benWorld = game("cat", 2);
    const pet = anaWorld.habitats[0]!.animals[0]!;
    const { reply, trade } = await offer(
      ana,
      anaWorld,
      ben,
      { pets: [pet.id], items: {}, coins: 0 },
      {
        pets: [],
        items: {},
        coins: 40,
      },
    );
    expect(reply.status).toBe(200);
    expect(trade.gives.pets.map((p) => p.name)).toEqual([pet.name]);
    expect(anaWorld.animal(pet.id)).toBeUndefined();
    // The server holds the pet as one row, owned by Ana for now.
    const rows = await ctx.sql`SELECT owner_id FROM pets WHERE trade_id = ${trade.id}`;
    expect(rows.map((r: { owner_id: string }) => r.owner_id)).toEqual([ana.id]);

    // Ben sees the offer and accepts by giving the 40 coins asked.
    const list = (await ben.call("GET", "/trades")).body.trades as Trade[];
    expect(list.map((t) => [t.id, t.status])).toEqual([[trade.id, "pending"]]);
    await ben.upload(benWorld);
    const coins = benWorld.wallet.coins;
    const paid = benWorld.give({ pets: [], items: {}, coins: 40 });
    if (!paid.ok) throw new Error("pay failed");
    const accepted = await ben.call("POST", `/trades/${trade.id}/accept`, {
      gives: paid.value,
      save: { base: ben.base, data: await saveData(benWorld) },
    });
    expect(accepted.status).toBe(200);
    ben.base = (accepted.body.meta as { version: number }).version;
    // One row changed owner.
    const moved = await ctx.sql`SELECT owner_id FROM pets WHERE trade_id = ${trade.id}`;
    expect(moved.map((r: { owner_id: string }) => r.owner_id)).toEqual([ben.id]);

    expect((await claimAll(ben, benWorld)).status).toBe(200);
    expect(benWorld.habitats[0]!.animals.map((a) => a.name)).toContain(pet.name);
    expect(benWorld.wallet.coins).toBe(coins - 40);
    expect((await claimAll(ana, anaWorld)).status).toBe(200);
    expect(anaWorld.wallet.coins).toBe(500 + 100 + 40);
    // Received pets leave the server.
    expect((await ctx.sql`SELECT 1 FROM pets WHERE trade_id = ${trade.id}`).length).toBe(0);
    expect(await deliveries(ana)).toEqual([]);
    expect(await deliveries(ben)).toEqual([]);
  });

  test("a delivery can't be received twice (say, on two devices)", async () => {
    const [ana, ben] = await friends(ctx.app);
    const anaWorld = game("dog", 3);
    const { trade } = await offer(ana, anaWorld, ben, {
      pets: [],
      items: { medicine: 2 },
      coins: 0,
    });
    await ben.call("POST", `/trades/${trade.id}/accept`, {
      gives: { pets: [], items: {}, coins: 0 },
      save: { base: 0, data: await saveData(game("dog", 4)) },
    });
    ben.base = 1;
    const benWorld = game("dog", 4);
    const [delivery] = await deliveries(ben);
    benWorld.receive(delivery!.goods, delivery!.key);
    const first = await ben.call("POST", "/deliveries/claim", {
      keys: [delivery!.key],
      save: { base: ben.base, data: await saveData(benWorld) },
    });
    expect(first.status).toBe(200);
    const again = await ben.call("POST", "/deliveries/claim", {
      keys: [delivery!.key],
      save: { base: 2, data: await saveData(benWorld) },
    });
    expect(again.status).toBe(410);
  });

  test("declining sends the offer back; an answered offer can't be accepted", async () => {
    const [ana, ben] = await friends(ctx.app);
    const anaWorld = game("fish", 5);
    const pet = anaWorld.habitats[0]!.animals[0]!;
    const { trade } = await offer(ana, anaWorld, ben, { pets: [pet.id], items: {}, coins: 25 });
    expect((await ben.call("POST", `/trades/${trade.id}/decline`)).status).toBe(200);
    const accept = await ben.call("POST", `/trades/${trade.id}/accept`, {
      gives: { pets: [], items: {}, coins: 0 },
      save: { base: 0, data: await saveData(game()) },
    });
    expect(accept.status).toBe(410);
    expect(await deliveries(ben)).toEqual([]);
    const [back] = await deliveries(ana);
    expect(back?.reason).toBe("returned");
    expect(back?.goods.coins).toBe(25);
    expect((await claimAll(ana, anaWorld)).status).toBe(200);
    expect(anaWorld.habitats[0]!.animals.map((a) => a.name)).toEqual([pet.name]);
  });

  test("the offer's maker can cancel it; only the friend it was made to can answer it", async () => {
    const [ana, ben] = await friends(ctx.app);
    const anaWorld = game("bird", 6);
    const { trade } = await offer(ana, anaWorld, ben, { pets: [], items: {}, coins: 5 });
    expect((await ana.call("POST", `/trades/${trade.id}/decline`)).status).toBe(404);
    expect((await ben.call("POST", `/trades/${trade.id}/cancel`)).status).toBe(404);
    const stranger = await signUp(ctx.app);
    expect((await stranger.call("POST", `/trades/${trade.id}/decline`)).status).toBe(404);
    expect((await ana.call("POST", `/trades/${trade.id}/cancel`)).status).toBe(200);
    expect((await deliveries(ana)).map((d) => d.reason)).toEqual(["returned"]);
  });

  test("only friends can trade", async () => {
    const ana = await signUp(ctx.app);
    const stranger = await signUp(ctx.app);
    const { reply } = await offer(ana, game(), stranger, { pets: [], items: {}, coins: 5 });
    expect(reply.status).toBe(403);
  });

  test("a pet still in the save, or never in it, can't be offered (no copies)", async () => {
    const [ana, ben] = await friends(ctx.app);
    const world = game("cat", 7);
    await ana.upload(world);
    const pet = world.habitats[0]!.animals[0]!;
    const keep = await ana.call("POST", "/trades", {
      to: ben.id,
      gives: { pets: [pet.toJSON()], items: {}, coins: 0 },
      asks: NOTHING,
      // The save still has the pet in it.
      save: { base: ana.base, data: await saveData(world) },
    });
    expect(keep.status).toBe(422);
    expect(keep.body.detail).toBe("pet still in save");

    const made = { ...pet.toJSON(), id: "p999" };
    const fake = await ana.call("POST", "/trades", {
      to: ben.id,
      gives: { pets: [made], items: {}, coins: 0 },
      asks: NOTHING,
      save: { base: ana.base, data: await saveData(world) },
    });
    expect(fake.body.detail).toBe("pet not in save");
    expect((await ctx.sql`SELECT 1 FROM trades WHERE from_id = ${ana.id}`).length).toBe(0);
  });

  test("an offer must build on the latest cloud save", async () => {
    const [ana, ben] = await friends(ctx.app);
    const world = game("cat", 8);
    await ana.upload(world);
    await ana.upload(world);
    const reply = await ana.call("POST", "/trades", {
      to: ben.id,
      gives: { pets: [], items: {}, coins: 5 },
      asks: NOTHING,
      save: { base: 1, data: await saveData(world) },
    });
    expect(reply.status).toBe(409);
    expect((await ctx.sql`SELECT 1 FROM trades WHERE from_id = ${ana.id}`).length).toBe(0);
  });

  test("a sick pet can't be traded, and names are checked again on the server", async () => {
    const [ana, ben] = await friends(ctx.app);
    const world = game("cat", 9);
    await ana.upload(world);
    const pet = world.habitats[0]!.animals[0]!.toJSON();
    const sick = { ...pet, health: 0.2, sick: true };
    const base = { to: ben.id, asks: NOTHING };
    const reply = await ana.call("POST", "/trades", {
      ...base,
      gives: { pets: [sick], items: {}, coins: 0 },
      save: { base: ana.base, data: await saveData(world) },
    });
    expect(reply.status).toBe(422);
    expect(reply.body.detail).toBe("unwell");
    const rude = await ana.call("POST", "/trades", {
      ...base,
      gives: { pets: [{ ...pet, name: "b1tch" }], items: {}, coins: 0 },
      save: { base: ana.base, data: await saveData(world) },
    });
    expect(rude.body.detail).toBe("name");
    const nothing = await ana.call("POST", "/trades", {
      ...base,
      gives: { pets: [], items: {}, coins: 0 },
      save: { base: ana.base, data: await saveData(world) },
    });
    expect(nothing.body.detail).toBe("empty");
  });

  test("swapping pets: accepting needs exactly the pet asked for", async () => {
    const [ana, ben] = await friends(ctx.app);
    const anaWorld = game("cat", 10);
    const benWorld = game("cat", 11);
    await ben.upload(benWorld);
    const anaPet = anaWorld.habitats[0]!.animals[0]!;
    const benPet = benWorld.habitats[0]!.animals[0]!;
    const { trade, reply } = await offer(
      ana,
      anaWorld,
      ben,
      { pets: [anaPet.id], items: {}, coins: 0 },
      { pets: [benPet.id], items: {}, coins: 0 },
    );
    expect(reply.status).toBe(200);
    expect(trade.asks.pets.map((p) => p.name)).toEqual([benPet.name]);

    // Coins instead of the pet won't do.
    const wrong = await ben.call("POST", `/trades/${trade.id}/accept`, {
      gives: { pets: [], items: {}, coins: 10 },
      save: { base: ben.base, data: await saveData(benWorld) },
    });
    expect(wrong.status).toBe(422);

    const given = benWorld.give({ pets: [benPet.id], items: {}, coins: 0 });
    if (!given.ok) throw new Error("give failed");
    const accepted = await ben.call("POST", `/trades/${trade.id}/accept`, {
      gives: given.value,
      save: { base: ben.base, data: await saveData(benWorld) },
    });
    expect(accepted.status).toBe(200);
    ben.base = (accepted.body.meta as { version: number }).version;
    await claimAll(ana, anaWorld);
    await claimAll(ben, benWorld);
    expect(anaWorld.habitats[0]!.animals.map((a) => a.name)).toEqual([benPet.name]);
    expect(benWorld.habitats[0]!.animals.map((a) => a.name)).toEqual([anaPet.name]);
  });

  test("when a player deletes their account, offers made to them go back", async () => {
    const [ana, ben] = await friends(ctx.app);
    const anaWorld = game("dog", 12);
    await offer(ana, anaWorld, ben, { pets: [], items: {}, coins: 30 });
    await ben.call("DELETE", "/account");
    const [back] = await deliveries(ana);
    expect(back).toMatchObject({ reason: "returned", goods: { coins: 30 } });
  });
});
