import type { FriendsResponse, PlayerRef } from "../shared/protocol.ts";
import type { Sql } from "./db.ts";
import { HttpError } from "./http.ts";
import type { LiveHub } from "./live.ts";
import type { Players } from "./players.ts";

/** The most friend requests a player can have waiting for an answer. */
export const MAX_PENDING_REQUESTS = 30;
/** The most friends a player can have. */
export const MAX_FRIENDS = 200;

type Row = { id: string; name: string };

/**
 * Friends: added by friend code, then accepted or declined; either can remove
 * the other. Blocked players can't send requests (see safety.ts).
 */
export class Friends {
  #sql: Sql;
  #players: Players;
  #live: LiveHub;

  constructor(sql: Sql, players: Players, live: LiveHub) {
    this.#sql = sql;
    this.#players = players;
    this.#live = live;
  }

  async list(me: string): Promise<FriendsResponse> {
    const friends = (await this.#sql`SELECT p.id, p.name FROM friends f
      JOIN players p ON p.id = f.friend_id WHERE f.player_id = ${me} ORDER BY lower(p.name), p.id`) as Row[];
    const incoming = (await this.#sql`SELECT p.id, p.name FROM friend_requests r
      JOIN players p ON p.id = r.from_id WHERE r.to_id = ${me} ORDER BY r.created_at`) as Row[];
    const outgoing = (await this.#sql`SELECT p.id, p.name FROM friend_requests r
      JOIN players p ON p.id = r.to_id WHERE r.from_id = ${me} ORDER BY r.created_at`) as Row[];
    const blocked = (await this.#sql`SELECT p.id, p.name FROM blocks b
      JOIN players p ON p.id = b.blocked_id WHERE b.player_id = ${me} ORDER BY lower(p.name)`) as Row[];
    return {
      friends: friends.map((f) => ({ id: f.id, name: f.name, online: this.#live.isOnline(f.id) })),
      requests: [
        ...incoming.map((r) => ({ id: r.id, name: r.name, direction: "in" as const })),
        ...outgoing.map((r) => ({ id: r.id, name: r.name, direction: "out" as const })),
      ],
      blocked: blocked.map((b): PlayerRef => ({ id: b.id, name: b.name })),
    };
  }

  async areFriends(a: string, b: string): Promise<boolean> {
    const [row] = await this
      .#sql`SELECT 1 FROM friends WHERE player_id = ${a} AND friend_id = ${b}`;
    return !!row;
  }

  async #blocked(a: string, b: string): Promise<boolean> {
    const [row] = await this.#sql`SELECT 1 FROM blocks
      WHERE (player_id = ${a} AND blocked_id = ${b}) OR (player_id = ${b} AND blocked_id = ${a})`;
    return !!row;
  }

  /**
   * Sends a friend request to the player with this code. If they had already
   * asked, the two become friends at once.
   */
  async add(me: string, code: string): Promise<"requested" | "friends"> {
    const them = await this.#players.byFriendCode(code);
    if (!them) throw new HttpError("not-found", "code");
    if (them.id === me) throw new HttpError("not-allowed", "self");
    // Someone who blocked you looks the same as a code that doesn't exist.
    if (await this.#blocked(me, them.id)) throw new HttpError("not-found", "code");
    if (await this.areFriends(me, them.id)) return "friends";
    const result = await this.#sql.begin(async (tx) => {
      const [theirs] = await tx`DELETE FROM friend_requests
        WHERE from_id = ${them.id} AND to_id = ${me} RETURNING 1`;
      if (theirs) {
        await this.#befriend(tx, me, them.id);
        return "friends" as const;
      }
      const [{ count }] = await tx`SELECT count(*)::int AS count FROM friend_requests
        WHERE from_id = ${me}`;
      if (count >= MAX_PENDING_REQUESTS) throw new HttpError("limit");
      await tx`INSERT INTO friend_requests (from_id, to_id) VALUES (${me}, ${them.id})
        ON CONFLICT DO NOTHING`;
      return "requested" as const;
    });
    this.#live.send([them.id], { type: "friends" });
    return result;
  }

  async #befriend(tx: Sql, a: string, b: string): Promise<void> {
    for (const id of [a, b]) {
      const [{ count }] =
        await tx`SELECT count(*)::int AS count FROM friends WHERE player_id = ${id}`;
      if (count >= MAX_FRIENDS) throw new HttpError("limit");
    }
    await tx`INSERT INTO friends (player_id, friend_id) VALUES (${a}, ${b}), (${b}, ${a})
      ON CONFLICT DO NOTHING`;
  }

  /** Accepts a friend request from `them`. */
  async accept(me: string, them: string): Promise<void> {
    await this.#sql.begin(async (tx) => {
      const [request] = await tx`DELETE FROM friend_requests
        WHERE from_id = ${them} AND to_id = ${me} RETURNING 1`;
      if (!request) throw new HttpError("gone");
      await this.#befriend(tx, me, them);
    });
    this.#live.send([them], { type: "friends" });
  }

  /** Declines a request from `them`, or takes back one sent to them. */
  async decline(me: string, them: string): Promise<void> {
    await this.#sql`DELETE FROM friend_requests
      WHERE (from_id = ${them} AND to_id = ${me}) OR (from_id = ${me} AND to_id = ${them})`;
    this.#live.send([them], { type: "friends" });
  }

  /** Removes a friend (both ways). Pending trades between the two are called off. */
  async remove(me: string, them: string, cancelTrades: (tx: Sql) => Promise<void>): Promise<void> {
    await this.#sql.begin(async (tx) => {
      await tx`DELETE FROM friends WHERE (player_id = ${me} AND friend_id = ${them})
        OR (player_id = ${them} AND friend_id = ${me})`;
      await cancelTrades(tx);
    });
    this.#live.send([them], { type: "friends" });
    this.#live.send([me, them], { type: "trades" });
  }
}
