import { checkName } from "../shared/nameFilter.ts";
import type { Account, LinkCodeResponse, SignUpResponse } from "../shared/protocol.ts";
import type { Sql } from "./db.ts";
import { HttpError, isUniqueViolation } from "./http.ts";

/** Friend and link codes use letters and digits that can't be mixed up (no 0/O, 1/I/L). */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** How long a code to sign in on another device lasts. */
export const LINK_CODE_SECONDS = 10 * 60;

/** Days an account asked to be deleted from the web page waits before it's deleted. */
export const DELETION_DAYS = 30;

/** `n` random characters from the code alphabet. */
export function randomCode(n: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  let code = "";
  for (const byte of bytes) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  return code;
}

/** A friend code as shown: "K7M2-QX9P". Typed codes are matched without the dash or case. */
export function normalizeCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function formatFriendCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function newToken(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
}

function hashToken(token: string): Buffer {
  return new Bun.CryptoHasher("sha256").update(token).digest() as Buffer;
}

type PlayerRow = { id: string; name: string; friend_code: string };

function toAccount(row: PlayerRow): Account {
  return { id: row.id, name: row.name, friendCode: formatFriendCode(row.friend_code) };
}

/**
 * Accounts with no personal information: an id, an in-game name (through the
 * name filter) and a friend code. Signing in is a random token kept on the
 * device; the server stores only its hash. Deleting an account deletes
 * everything the server holds for the player.
 */
export class Players {
  #sql: Sql;
  #now: () => number;

  constructor(sql: Sql, now: () => number) {
    this.#sql = sql;
    this.#now = now;
  }

  async signUp(rawName: string): Promise<SignUpResponse> {
    const named = checkName(rawName);
    if (!named.ok) throw new HttpError("name", named.reason);
    const id = crypto.randomUUID();
    for (let attempt = 0; ; attempt++) {
      try {
        const token = newToken();
        const [row] = await this.#sql.begin(async (tx) => {
          const rows = await tx`INSERT INTO players (id, name, friend_code)
            VALUES (${id}, ${named.name}, ${randomCode(8)}) RETURNING id, name, friend_code`;
          await tx`INSERT INTO tokens (token_hash, player_id) VALUES (${hashToken(token)}, ${id})`;
          return rows;
        });
        return { token, account: toAccount(row as PlayerRow) };
      } catch (error) {
        // A friend code already taken: pick another.
        if (!isUniqueViolation(error) || attempt >= 5) throw error;
      }
    }
  }

  /** The player a token signs in, or null. */
  async byToken(token: string): Promise<Account | null> {
    if (!token || token.length > 100) return null;
    const [row] = await this.#sql`SELECT p.id, p.name, p.friend_code FROM tokens t
      JOIN players p ON p.id = t.player_id WHERE t.token_hash = ${hashToken(token)}`;
    return row ? toAccount(row as PlayerRow) : null;
  }

  async get(id: string): Promise<Account | null> {
    const [row] = await this.#sql`SELECT id, name, friend_code FROM players WHERE id = ${id}`;
    return row ? toAccount(row as PlayerRow) : null;
  }

  /** The player with a friend code, or null. */
  async byFriendCode(code: string): Promise<Account | null> {
    const [row] = await this.#sql`SELECT id, name, friend_code FROM players
      WHERE friend_code = ${normalizeCode(code)}`;
    return row ? toAccount(row as PlayerRow) : null;
  }

  async rename(id: string, rawName: string): Promise<Account> {
    const named = checkName(rawName);
    if (!named.ok) throw new HttpError("name", named.reason);
    const [row] = await this.#sql`UPDATE players SET name = ${named.name} WHERE id = ${id}
      RETURNING id, name, friend_code`;
    if (!row) throw new HttpError("not-found");
    return toAccount(row as PlayerRow);
  }

  /** A short code that signs in another device, for a few minutes. */
  async linkCode(id: string): Promise<LinkCodeResponse> {
    const expires = new Date(this.#now() + LINK_CODE_SECONDS * 1000);
    await this
      .#sql`DELETE FROM link_codes WHERE player_id = ${id} OR expires_at < ${new Date(this.#now())}`;
    for (let attempt = 0; ; attempt++) {
      const code = randomCode(8);
      try {
        await this.#sql`INSERT INTO link_codes (code, player_id, expires_at)
          VALUES (${code}, ${id}, ${expires})`;
        return { code: formatFriendCode(code), expiresInSeconds: LINK_CODE_SECONDS };
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= 5) throw error;
      }
    }
  }

  /** Trades a link code (used once) for a new token on this device. */
  async link(rawCode: string): Promise<SignUpResponse> {
    const code = normalizeCode(rawCode);
    const token = newToken();
    const row = await this.#sql.begin(async (tx) => {
      const [link] = await tx`DELETE FROM link_codes WHERE code = ${code}
        RETURNING player_id, expires_at`;
      if (!link || new Date(link.expires_at).getTime() < this.#now()) return null;
      await tx`INSERT INTO tokens (token_hash, player_id) VALUES (${hashToken(token)}, ${link.player_id})`;
      const [player] =
        await tx`SELECT id, name, friend_code FROM players WHERE id = ${link.player_id}`;
      return player as PlayerRow | undefined;
    });
    if (!row) throw new HttpError("not-found", "code");
    return { token, account: toAccount(row) };
  }

  /**
   * A request from the web page to delete an account, by its friend code and
   * name (both must match). Nothing is said about whether they did, so the
   * page can't be used to find accounts. Asking again doesn't restart the wait.
   */
  async requestDeletion(rawCode: string, rawName: string): Promise<void> {
    const player = await this.byFriendCode(rawCode);
    if (!player || player.name.toLowerCase() !== rawName.trim().toLowerCase()) return;
    await this.#sql`INSERT INTO deletion_requests (player_id, requested_at)
      VALUES (${player.id}, ${new Date(this.#now())}) ON CONFLICT (player_id) DO NOTHING`;
  }

  /** Someone signed in to the account: whoever asked to delete it, it's still played. */
  async cancelDeletion(id: string): Promise<void> {
    await this.#sql`DELETE FROM deletion_requests WHERE player_id = ${id}`;
  }

  /** Whether the account has a deletion request waiting (for tests and the admin). */
  async deletionRequested(id: string): Promise<boolean> {
    const [row] = await this.#sql`SELECT 1 FROM deletion_requests WHERE player_id = ${id}`;
    return Boolean(row);
  }

  /**
   * Deletes the accounts whose deletion request has waited DELETION_DAYS.
   * Returns, per deleted account, the players to tell (see `delete`).
   */
  async purgeDeletions(): Promise<string[]> {
    const before = new Date(this.#now() - DELETION_DAYS * 86_400_000);
    const due = await this.#sql`SELECT player_id FROM deletion_requests
      WHERE requested_at <= ${before}`;
    const tell = new Set<string>();
    for (const row of due as { player_id: string }[]) {
      for (const id of await this.delete(row.player_id)) tell.add(id);
    }
    return [...tell];
  }

  /**
   * Deletes the account and everything with it: tokens, the cloud save,
   * friends, requests, blocks, reports by or about the player, and the
   * player's side of trades. Offers to the player go back to whoever made them;
   * the player's own pending offers go with the account. What a friend already
   * traded for and hasn't received yet stays for that friend.
   * Returns the ids of players whose trades changed, to tell them.
   */
  async delete(id: string): Promise<string[]> {
    return this.#sql.begin(async (tx) => {
      const returned = await tx`UPDATE trades SET status = 'cancelled', settled_at = now()
        WHERE to_id = ${id} AND status = 'pending' RETURNING from_id`;
      // Pets asked of this player were never given; drop those rows.
      await tx`DELETE FROM pets WHERE owner_id = ${id} AND data IS NULL`;
      await tx`DELETE FROM trades WHERE from_id = ${id} AND status = 'pending'`;
      // Settled trades: this player's side is no longer theirs to receive.
      await tx`UPDATE trades SET from_claimed = true WHERE from_id = ${id}`;
      await tx`UPDATE trades SET to_claimed = true WHERE to_id = ${id}`;
      const friends = await tx`SELECT friend_id FROM friends WHERE player_id = ${id}`;
      await tx`DELETE FROM players WHERE id = ${id}`;
      // Settled trades with this player that both sides have received are done with.
      await tx`DELETE FROM trades WHERE status <> 'pending' AND from_claimed AND to_claimed
        AND (from_id IS NULL OR to_id IS NULL)`;
      const ids = new Set<string>();
      for (const row of [...returned, ...friends]) {
        const other =
          (row as { from_id?: string; friend_id?: string }).from_id ??
          (row as { friend_id?: string }).friend_id;
        if (other) ids.add(other);
      }
      return [...ids];
    });
  }
}
