import type {
  AcceptRequest,
  ClaimRequest,
  CloudMeta,
  Delivery,
  GoodsSummary,
  OfferRequest,
  PetSummary,
  Trade,
  TradeResponse,
  TradeStatus,
} from "../shared/protocol.ts";
import { checkName } from "../shared/nameFilter.ts";
import { BREEDS } from "../src/content/animals/index.ts";
import type { AnimalJSON } from "../src/sim/entities/animal.ts";
import { type TradeGoods, checkAsk, checkGoods, isEmpty, matchesAsk } from "../src/sim/trade.ts";
import type { Sql } from "./db.ts";
import { HttpError, uuid } from "./http.ts";
import type { LiveHub } from "./live.ts";
import { type ReadSave, type Saves, readSave } from "./saves.ts";

/** The most offers a player can have waiting for an answer. */
export const MAX_PENDING_OFFERS = 10;
/** How many settled trades the list shows. */
const RECENT = 20;

type Side = "from" | "to";

type TradeRow = {
  id: string;
  from_id: string | null;
  to_id: string | null;
  from_name: string | null;
  to_name: string | null;
  status: TradeStatus;
  from_coins: number;
  to_coins: number;
  from_claimed: boolean;
  to_claimed: boolean;
  created_at: Date;
};

type PetRow = {
  trade_id: string;
  side: Side;
  owner_id: string | null;
  local_id: string;
  breed: string;
  name: string;
  data: AnimalJSON | null;
};

type ItemRow = { trade_id: string; side: Side; item_id: string; count: number };

const TRADE_COLUMNS = `t.id, t.from_id, t.to_id, f.name AS from_name, o.name AS to_name, t.status,
  t.from_coins, t.to_coins, t.from_claimed, t.to_claimed, t.created_at`;

/** Checks that pets leaving a game were in its cloud save and are gone from the new one. */
function checkPetsLeave(ids: string[], before: ReadSave | null, after: ReadSave): void {
  for (const id of ids) {
    if (!before?.petIds.has(id)) throw new HttpError("trade", "pet not in save");
    if (after.petIds.has(id)) throw new HttpError("trade", "pet still in save");
  }
}

/**
 * Trading and selling between friends. **The server decides:** every offer,
 * accept and receipt is checked here and done in one database transaction,
 * together with the player's cloud save, so a trade either happens whole or
 * not at all, and nothing can be copied or lost on the way.
 *
 * - **Offer:** what's given leaves the giver's game at once and the server
 *   holds it (pets as rows in `pets`, items in `trade_items`, coins on the
 *   trade). The giver's save without it is written in the same transaction.
 * - **Accept:** the friend gives exactly what was asked (checked), and every
 *   pet changes owner by changing its one row.
 * - **Decline or cancel:** what was offered goes back to the giver.
 * - **Receive:** each side's goods are received once, with the save that has
 *   them in it, again in one transaction.
 *
 * Every pet is checked with the game's own rules (src/sim/trade.ts): sick or
 * dying pets can't be traded, a pet travels as it is (care can't be bought),
 * and pet names go through the name filter again.
 */
export class Trades {
  #sql: Sql;
  #saves: Saves;
  #live: LiveHub;
  #areFriends: (a: string, b: string) => Promise<boolean>;

  constructor(
    sql: Sql,
    saves: Saves,
    live: LiveHub,
    areFriends: (a: string, b: string) => Promise<boolean>,
  ) {
    this.#sql = sql;
    this.#saves = saves;
    this.#live = live;
    this.#areFriends = areFriends;
  }

  async offer(me: string, request: OfferRequest): Promise<TradeResponse> {
    const to = uuid(request.to, "to");
    if (to === me) throw new HttpError("not-allowed", "self");
    if (!(await this.#areFriends(me, to))) throw new HttpError("not-allowed", "not friends");
    const gives = checkGoods(request.gives);
    if (!gives.ok) throw new HttpError("trade", gives.problem);
    const asks = checkAsk(request.asks);
    if (!asks.ok) throw new HttpError("trade", asks.problem);
    if (isEmpty(gives.goods) && isEmpty(asks.ask)) throw new HttpError("trade", "empty");
    const after = readSave(request.save?.data);
    // Pets asked for must be in the friend's game as their cloud save shows it.
    const theirHome = asks.ask.pets.length > 0 ? await this.#saves.current(to) : null;
    const asked: { id: string; breed: string; name: string }[] = [];
    for (const id of asks.ask.pets) {
      const pet = theirHome?.save.pets.find((p) => p.id === id);
      if (!pet) throw new HttpError("gone", "pet asked for");
      asked.push({
        id,
        breed: pet.breed,
        name: checkName(pet.name).ok ? pet.name : breedName(pet.breed),
      });
    }

    const tradeId = crypto.randomUUID();
    const meta = await this.#sql.begin(async (tx) => {
      const [{ count }] = await tx`SELECT count(*)::int AS count FROM trades
        WHERE from_id = ${me} AND status = 'pending'`;
      if (count >= MAX_PENDING_OFFERS) throw new HttpError("limit");
      const before = await this.#saves.lock(tx, me);
      checkPetsLeave(
        gives.goods.pets.map((p) => p.id),
        before?.save ?? null,
        after,
      );
      await tx`INSERT INTO trades (id, from_id, to_id, status, from_coins, to_coins)
        VALUES (${tradeId}, ${me}, ${to}, 'pending', ${gives.goods.coins}, ${asks.ask.coins})`;
      await this.#insertItems(tx, tradeId, "from", gives.goods.items);
      await this.#insertItems(tx, tradeId, "to", asks.ask.items);
      for (const pet of gives.goods.pets) {
        await tx`INSERT INTO pets (id, trade_id, side, owner_id, local_id, breed, name, data)
          VALUES (${crypto.randomUUID()}, ${tradeId}, 'from', ${me}, ${pet.id}, ${pet.breed},
            ${pet.name}, ${pet})`;
      }
      for (const pet of asked) {
        await tx`INSERT INTO pets (id, trade_id, side, owner_id, local_id, breed, name)
          VALUES (${crypto.randomUUID()}, ${tradeId}, 'to', ${to}, ${pet.id}, ${pet.breed},
            ${pet.name})`;
      }
      return this.#saves.write(tx, me, request.save.base, after, true);
    });
    this.#live.send([to], { type: "trades" });
    return { trade: await this.#trade(me, tradeId), meta };
  }

  async #insertItems(
    tx: Sql,
    tradeId: string,
    side: Side,
    items: Record<string, number>,
  ): Promise<void> {
    for (const [itemId, count] of Object.entries(items)) {
      await tx`INSERT INTO trade_items (trade_id, side, item_id, count)
        VALUES (${tradeId}, ${side}, ${itemId}, ${count})`;
    }
  }

  async accept(me: string, rawId: unknown, request: AcceptRequest): Promise<TradeResponse> {
    const tradeId = uuid(rawId);
    const gives = checkGoods(request.gives);
    if (!gives.ok) throw new HttpError("trade", gives.problem);
    const after = readSave(request.save?.data);
    let from = "";
    const meta = await this.#sql.begin(async (tx) => {
      const [row] = await tx`SELECT from_id, to_id, status, to_coins FROM trades
        WHERE id = ${tradeId} FOR UPDATE`;
      if (!row || row.to_id !== me) throw new HttpError("not-found");
      if (row.status !== "pending" || !row.from_id) throw new HttpError("gone");
      from = row.from_id;
      const askedPets = (await tx`SELECT local_id, breed FROM pets
        WHERE trade_id = ${tradeId} AND side = 'to'`) as { local_id: string; breed: string }[];
      const askedItems = (await tx`SELECT item_id, count FROM trade_items
        WHERE trade_id = ${tradeId} AND side = 'to'`) as { item_id: string; count: number }[];
      const ask = {
        pets: askedPets.map((p) => p.local_id),
        items: Object.fromEntries(askedItems.map((i) => [i.item_id, i.count])),
        coins: row.to_coins as number,
      };
      if (!matchesAsk(gives.goods, ask)) throw new HttpError("trade", "not what was asked");
      for (const pet of gives.goods.pets) {
        if (askedPets.find((p) => p.local_id === pet.id)?.breed !== pet.breed) {
          throw new HttpError("trade", "not the pet asked for");
        }
      }
      const before = await this.#saves.lock(tx, me);
      checkPetsLeave(
        gives.goods.pets.map((p) => p.id),
        before?.save ?? null,
        after,
      );
      // The friend's pets go to the player who offered; the offered pets come here.
      for (const pet of gives.goods.pets) {
        await tx`UPDATE pets SET data = ${pet}, name = ${pet.name}, owner_id = ${from}
          WHERE trade_id = ${tradeId} AND side = 'to' AND local_id = ${pet.id}`;
      }
      await tx`UPDATE pets SET owner_id = ${me} WHERE trade_id = ${tradeId} AND side = 'from'`;
      await tx`UPDATE trades SET status = 'done', settled_at = now() WHERE id = ${tradeId}`;
      return this.#saves.write(tx, me, request.save.base, after, true);
    });
    this.#live.send([from], { type: "trades" });
    return { trade: await this.#trade(me, tradeId), meta };
  }

  /** Declines an offer made to me: what was offered goes back. */
  async decline(me: string, rawId: unknown): Promise<void> {
    await this.#callOff(me, uuid(rawId), "to", "declined");
  }

  /** Takes back my own offer: what I offered comes back to me. */
  async cancel(me: string, rawId: unknown): Promise<void> {
    await this.#callOff(me, uuid(rawId), "from", "cancelled");
  }

  async #callOff(me: string, tradeId: string, mySide: Side, status: TradeStatus): Promise<void> {
    const other = await this.#sql.begin(async (tx) => {
      const [row] = await tx`SELECT from_id, to_id, status FROM trades
        WHERE id = ${tradeId} FOR UPDATE`;
      const mine = mySide === "from" ? row?.from_id : row?.to_id;
      if (!row || mine !== me) throw new HttpError("not-found");
      if (row.status !== "pending") throw new HttpError("gone");
      await this.#settleOff(tx, [tradeId], status);
      return (mySide === "from" ? row.to_id : row.from_id) as string | null;
    });
    this.#live.send(other ? [me, other] : [me], { type: "trades" });
  }

  /** Calls off pending trades: the asked-for side was never given, so nothing comes from it. */
  async #settleOff(tx: Sql, ids: string[], status: TradeStatus): Promise<void> {
    if (ids.length === 0) return;
    await tx`UPDATE trades SET status = ${status}, settled_at = now(), to_claimed = true
      WHERE id IN ${tx(ids)}`;
    await tx`DELETE FROM pets WHERE trade_id IN ${tx(ids)} AND side = 'to'`;
  }

  /** Calls off every pending trade between two players (on remove or block). */
  async cancelBetween(tx: Sql, a: string, b: string): Promise<void> {
    const rows = (await tx`SELECT id FROM trades WHERE status = 'pending'
      AND ((from_id = ${a} AND to_id = ${b}) OR (from_id = ${b} AND to_id = ${a}))
      FOR UPDATE`) as { id: string }[];
    await this.#settleOff(
      tx,
      rows.map((r) => r.id),
      "cancelled",
    );
  }

  /** Pending trades both ways, and the most recent settled ones. */
  async list(me: string): Promise<Trade[]> {
    const rows = (await this.#sql.unsafe(
      `SELECT ${TRADE_COLUMNS} FROM trades t
        LEFT JOIN players f ON f.id = t.from_id LEFT JOIN players o ON o.id = t.to_id
        WHERE (t.from_id = $1 OR t.to_id = $1)
        ORDER BY (t.status = 'pending') DESC, t.created_at DESC, t.id LIMIT ${RECENT + MAX_PENDING_OFFERS * 4}`,
      [me],
    )) as TradeRow[];
    return this.#summaries(rows);
  }

  async #trade(me: string, tradeId: string): Promise<Trade> {
    const rows = (await this.#sql.unsafe(
      `SELECT ${TRADE_COLUMNS} FROM trades t
        LEFT JOIN players f ON f.id = t.from_id LEFT JOIN players o ON o.id = t.to_id
        WHERE t.id = $1 AND (t.from_id = $2 OR t.to_id = $2)`,
      [tradeId, me],
    )) as TradeRow[];
    const [trade] = await this.#summaries(rows);
    if (!trade) throw new HttpError("not-found");
    return trade;
  }

  async #summaries(rows: TradeRow[]): Promise<Trade[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const pets = (await this.#sql`SELECT trade_id, side, local_id, breed, name, data FROM pets
      WHERE trade_id IN ${this.#sql(ids)} ORDER BY local_id`) as PetRow[];
    const items = (await this.#sql`SELECT trade_id, side, item_id, count FROM trade_items
      WHERE trade_id IN ${this.#sql(ids)} ORDER BY item_id`) as ItemRow[];
    const side = (row: TradeRow, which: Side): GoodsSummary => ({
      pets: pets
        .filter((p) => p.trade_id === row.id && p.side === which)
        .map((p): PetSummary => {
          const summary: PetSummary = { id: p.local_id, breed: p.breed, name: p.name };
          if (p.data?.sex) summary.sex = p.data.sex;
          return summary;
        }),
      items: Object.fromEntries(
        items
          .filter((i) => i.trade_id === row.id && i.side === which)
          .map((i) => [i.item_id, i.count]),
      ),
      coins: which === "from" ? row.from_coins : row.to_coins,
    });
    return rows.map((row) => ({
      id: row.id,
      from: row.from_id ? { id: row.from_id, name: row.from_name ?? "" } : null,
      to: row.to_id ? { id: row.to_id, name: row.to_name ?? "" } : null,
      status: row.status,
      gives: side(row, "from"),
      asks: side(row, "to"),
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  /**
   * What the player has to receive: the other side of each trade done, and
   * their own offers back after a decline or cancel.
   */
  async deliveries(me: string): Promise<Delivery[]> {
    const rows = (await this.#sql.unsafe(
      `SELECT ${TRADE_COLUMNS} FROM trades t
        LEFT JOIN players f ON f.id = t.from_id LEFT JOIN players o ON o.id = t.to_id
        WHERE (t.from_id = $1 AND NOT t.from_claimed AND t.status <> 'pending')
           OR (t.to_id = $1 AND NOT t.to_claimed AND t.status = 'done')
        ORDER BY t.created_at, t.id`,
      [me],
    )) as TradeRow[];
    const out: Delivery[] = [];
    for (const row of rows) {
      const role: Side = row.from_id === me ? "from" : "to";
      const done = row.status === "done";
      // What this player receives: the other side, or their own side back.
      const side: Side = done ? (role === "from" ? "to" : "from") : "from";
      const goods = await this.#goods(this.#sql, row, side, me);
      const other = role === "from" ? row.to_id : row.from_id;
      const otherName = role === "from" ? row.to_name : row.from_name;
      out.push({
        key: `${row.id}:${role}`,
        tradeId: row.id,
        reason: done ? "trade" : "returned",
        from: done && other ? { id: other, name: otherName ?? "" } : null,
        goods,
      });
    }
    return out;
  }

  async #goods(tx: Sql, row: TradeRow, side: Side, owner: string): Promise<TradeGoods> {
    const pets = (await tx`SELECT data FROM pets WHERE trade_id = ${row.id} AND side = ${side}
      AND owner_id = ${owner} AND data IS NOT NULL ORDER BY local_id`) as { data: AnimalJSON }[];
    const items = (await tx`SELECT item_id, count FROM trade_items
      WHERE trade_id = ${row.id} AND side = ${side} ORDER BY item_id`) as ItemRow[];
    return {
      pets: pets.map((p) => p.data),
      items: Object.fromEntries(items.map((i) => [i.item_id, i.count])),
      coins: side === "from" ? row.from_coins : row.to_coins,
    };
  }

  /**
   * Marks deliveries received, together with the save that has them in it.
   * A delivery already received (on another device) or not this player's is refused.
   */
  async claim(me: string, request: ClaimRequest): Promise<CloudMeta> {
    const keys = request.keys;
    if (!Array.isArray(keys) || keys.length === 0 || keys.length > 50) {
      throw new HttpError("bad-request", "keys");
    }
    const after = readSave(request.save?.data);
    return this.#sql.begin(async (tx) => {
      for (const key of keys) {
        const [rawId, role] = String(key).split(":");
        const tradeId = uuid(rawId);
        if (role !== "from" && role !== "to") throw new HttpError("bad-request", "key");
        const [row] = await tx`SELECT from_id, to_id, status, from_claimed, to_claimed FROM trades
          WHERE id = ${tradeId} FOR UPDATE`;
        const mine = role === "from" ? row?.from_id : row?.to_id;
        if (!row || mine !== me) throw new HttpError("not-found");
        const claimed = role === "from" ? row.from_claimed : row.to_claimed;
        const ready = role === "from" ? row.status !== "pending" : row.status === "done";
        if (claimed || !ready) throw new HttpError("gone");
        if (role === "from") await tx`UPDATE trades SET from_claimed = true WHERE id = ${tradeId}`;
        else await tx`UPDATE trades SET to_claimed = true WHERE id = ${tradeId}`;
        // The pets now live in this player's game; the server lets them go.
        await tx`DELETE FROM pets WHERE trade_id = ${tradeId} AND owner_id = ${me}`;
      }
      return this.#saves.write(tx, me, request.save.base, after, true);
    });
  }
}

/** A breed's name for messages (a pet asked for whose name didn't pass the filter). */
export function breedName(id: string): string {
  return BREEDS[id]?.name ?? "Pet";
}
