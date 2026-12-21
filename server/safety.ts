import { REPORT_REASONS, type ReportReason, type ReportRequest } from "../shared/protocol.ts";
import type { Sql } from "./db.ts";
import { HttpError, str, uuid } from "./http.ts";
import type { LiveHub } from "./live.ts";

/** The most reports one player can send in a day. */
export const MAX_REPORTS_PER_DAY = 20;

export type OpenReport = {
  id: number;
  reason: ReportReason;
  reportedId: string;
  /** The name as it was when reported, and as it is now. */
  reportedName: string;
  currentName: string;
  petName: string | null;
  reports: number;
  createdAt: string;
};

/**
 * Player safety: block and report. Blocking hides everything of the other
 * player's and stops anything they could send: it ends the friendship, drops
 * friend requests both ways and calls off pending trades. Reports go to the
 * admin page (admin.ts). There is no free text anywhere: a report is a reason.
 */
export class Safety {
  #sql: Sql;
  #live: LiveHub;
  #now: () => number;

  constructor(sql: Sql, live: LiveHub, now: () => number) {
    this.#sql = sql;
    this.#live = live;
    this.#now = now;
  }

  async block(me: string, rawId: unknown, cancelTrades: (tx: Sql) => Promise<void>): Promise<void> {
    const them = uuid(rawId);
    if (them === me) throw new HttpError("not-allowed", "self");
    await this.#sql.begin(async (tx) => {
      const [exists] = await tx`SELECT 1 FROM players WHERE id = ${them}`;
      if (!exists) throw new HttpError("not-found");
      await tx`INSERT INTO blocks (player_id, blocked_id) VALUES (${me}, ${them})
        ON CONFLICT DO NOTHING`;
      await tx`DELETE FROM friends WHERE (player_id = ${me} AND friend_id = ${them})
        OR (player_id = ${them} AND friend_id = ${me})`;
      await tx`DELETE FROM friend_requests WHERE (from_id = ${me} AND to_id = ${them})
        OR (from_id = ${them} AND to_id = ${me})`;
      await cancelTrades(tx);
    });
    this.#live.send([me, them], { type: "friends" });
    this.#live.send([me, them], { type: "trades" });
  }

  async unblock(me: string, rawId: unknown): Promise<void> {
    const them = uuid(rawId);
    await this.#sql`DELETE FROM blocks WHERE player_id = ${me} AND blocked_id = ${them}`;
  }

  async report(me: string, request: ReportRequest): Promise<void> {
    const them = uuid(request.id);
    if (them === me) throw new HttpError("not-allowed", "self");
    if (!REPORT_REASONS.includes(request.reason)) throw new HttpError("bad-request", "reason");
    const petName =
      request.reason === "pet-name" && request.petName !== undefined
        ? str(request.petName, "petName", 40)
        : null;
    const since = new Date(this.#now() - 24 * 3600 * 1000);
    await this.#sql.begin(async (tx) => {
      const [player] = await tx`SELECT name FROM players WHERE id = ${them}`;
      if (!player) throw new HttpError("not-found");
      const [{ count }] = await tx`SELECT count(*)::int AS count FROM reports
        WHERE reporter_id = ${me} AND created_at > ${since}`;
      if (count >= MAX_REPORTS_PER_DAY) throw new HttpError("limit");
      await tx`INSERT INTO reports (reporter_id, reported_id, reason, reported_name, pet_name)
        VALUES (${me}, ${them}, ${request.reason}, ${player.name}, ${petName})`;
    });
  }

  /** Open reports for the admin page, one row per player and reason, most reported first. */
  async openReports(): Promise<OpenReport[]> {
    const rows = await this.#sql`SELECT min(r.id)::int AS id, r.reason, r.reported_id,
        (array_agg(r.reported_name ORDER BY r.id DESC))[1] AS reported_name,
        p.name AS current_name,
        (array_agg(r.pet_name ORDER BY r.id DESC))[1] AS pet_name,
        count(*)::int AS reports, min(r.created_at) AS created_at
      FROM reports r JOIN players p ON p.id = r.reported_id
      WHERE r.resolved_at IS NULL
      GROUP BY r.reason, r.reported_id, p.name
      ORDER BY count(*) DESC, min(r.created_at)`;
    return rows.map((r: Record<string, unknown>): OpenReport => ({
      id: r.id as number,
      reason: r.reason as ReportReason,
      reportedId: r.reported_id as string,
      reportedName: r.reported_name as string,
      currentName: r.current_name as string,
      petName: (r.pet_name as string | null) ?? null,
      reports: r.reports as number,
      createdAt: new Date(r.created_at as string).toISOString(),
    }));
  }

  /** Marks every open report of a player for a reason handled. */
  async resolve(reportedId: string, reason: string): Promise<void> {
    await this.#sql`UPDATE reports SET resolved_at = now()
      WHERE reported_id = ${reportedId} AND reason = ${reason} AND resolved_at IS NULL`;
  }

  /** Replaces a player's name with a plain one ("Player 4821"), for a reported name. */
  async resetName(playerId: string): Promise<string> {
    const name = `Player ${1000 + ((crypto.getRandomValues(new Uint16Array(1))[0] ?? 0) % 9000)}`;
    await this.#sql`UPDATE players SET name = ${name} WHERE id = ${playerId}`;
    this.#live.send([playerId], { type: "friends" });
    return name;
  }
}
