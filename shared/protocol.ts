/**
 * The messages between the game and its server, for HTTP and the WebSocket.
 * Types only (and a few constants): the game (src/net/) and the server
 * (server/) both import them, so they can't drift apart.
 *
 * Every HTTP request but signing up and `/health` carries the login token:
 * `Authorization: Bearer <token>`. Bodies are JSON. A failed request answers
 * with an HTTP error status and an `ApiError` body.
 */
import type { AnimalJSON } from "../src/sim/entities/animal.ts";
import type { TradeGoods, TradePick } from "../src/sim/trade.ts";
import type { CloudMeta } from "./sync.ts";

export type { CloudMeta } from "./sync.ts";
export type { TradeGoods, TradePick } from "../src/sim/trade.ts";

/** Bumped when the messages change in a way older games can't follow. */
export const PROTOCOL_VERSION = 1;

/** The WebSocket's path on the server. */
export const LIVE_PATH = "/live";

/** Why a request failed. */
export type ErrorCode =
  | "bad-request"
  | "unauthorized"
  | "not-found"
  /** A name didn't pass the name filter. */
  | "name"
  /** The cloud save moved on: sync first, then try again. */
  | "conflict"
  /** One of the two players blocked the other. */
  | "blocked"
  /** Too many at once (pending offers, friend requests, reports). */
  | "limit"
  /** Not allowed (not friends, your own code, a trade that isn't yours). */
  | "not-allowed"
  /** No longer there (a pet asked for is gone, an offer already answered). */
  | "gone"
  /** A save that can't be read, or that's too big. */
  | "save"
  /** Something offered can't be traded (see src/sim/trade.ts). */
  | "trade"
  | "server";

export type ApiError = { error: ErrorCode; detail?: string };

/** A player as other players see them: an id and their in-game name. Nothing else. */
export type PlayerRef = { id: string; name: string };

/** The signed-in player's own account. */
export type Account = PlayerRef & {
  /** Shared with friends so they can add you ("K7M2-QX9P"). */
  friendCode: string;
};

// ---------- Accounts (server/players.ts) ----------

/** POST /account: makes an account with nothing but an in-game name. */
export type SignUpRequest = { name: string };
/** The token is kept on the device; it is the only way into the account. */
export type SignUpResponse = { token: string; account: Account };
/** GET /account */
export type AccountResponse = { account: Account };
/** PUT /account/name */
export type RenameRequest = { name: string };
/** DELETE /account: deletes everything the server holds for the player. */
export type DeleteResponse = { deleted: true };
/** POST /account/link-code: a short code to sign in on another device. */
export type LinkCodeResponse = { code: string; expiresInSeconds: number };
/** POST /account/link: on the other device, trades the code for the token. */
export type LinkRequest = { code: string };

// ---------- Cloud saves (server/saves.ts) ----------

/** A save as sent: the gzipped save file (save/codec.ts), base64. */
export type SaveUpload = {
  /** The cloud version this save builds on; the server refuses it if the cloud moved on. */
  base: number;
  data: string;
};

/** GET /save/meta */
export type SaveMetaResponse = { meta: CloudMeta };
/** GET /save */
export type SaveDownload = { meta: CloudMeta; data: string };
/** PUT /save */
export type SaveUploadResponse = { meta: CloudMeta };

// ---------- Friends (server/friends.ts) ----------

export type Friend = PlayerRef & { online: boolean };
export type FriendRequest = PlayerRef & { direction: "in" | "out" };

/** GET /friends */
export type FriendsResponse = {
  friends: Friend[];
  requests: FriendRequest[];
  blocked: PlayerRef[];
};
/** POST /friends/add */
export type AddFriendRequest = { code: string };
/** POST /friends/accept, /friends/decline, /friends/remove, /block, /unblock */
export type PlayerRequest = { id: string };

/**
 * GET /friends/:id/home: a friend's home to visit (read only), from their
 * cloud save: their habitats and pets, names checked again. No coins, items,
 * levels or anything else.
 */
export type HomeResponse = { player: PlayerRef; save: unknown };

// ---------- Trades (server/trades.ts) ----------

export type TradeStatus = "pending" | "done" | "declined" | "cancelled";

/** A pet as shown in an offer. */
export type PetSummary = { id: string; breed: string; name: string; sex?: "male" | "female" };

/** One side of a trade, as shown. */
export type GoodsSummary = {
  pets: PetSummary[];
  items: Record<string, number>;
  coins: number;
};

export type Trade = {
  id: string;
  /** Null once that player deleted their account. */
  from: PlayerRef | null;
  to: PlayerRef | null;
  status: TradeStatus;
  /** What the player who offered gives. */
  gives: GoodsSummary;
  /** What they ask for in return (a sale asks for coins; a gift asks for nothing). */
  asks: GoodsSummary;
  createdAt: string;
};

/**
 * POST /trades: offers a trade to a friend. What's given leaves the game at
 * once (the server holds it), and the save without it comes along, in one go.
 */
export type OfferRequest = {
  to: string;
  gives: TradeGoods;
  asks: TradePick;
  save: SaveUpload;
};
/** POST /trades/:id/accept: gives exactly what was asked, with the save without it. */
export type AcceptRequest = { gives: TradeGoods; save: SaveUpload };
export type TradeResponse = { trade: Trade; meta: CloudMeta };
/** GET /trades: pending offers both ways and recently settled ones. */
export type TradesResponse = { trades: Trade[] };

/**
 * Something to receive: one side of a settled trade, or what was offered
 * coming back after a decline or cancel. `key` names it ("<trade id>:<from|to>").
 */
export type Delivery = {
  key: string;
  tradeId: string;
  reason: "trade" | "returned";
  from: PlayerRef | null;
  goods: { pets: AnimalJSON[]; items: Record<string, number>; coins: number };
};
/** GET /deliveries */
export type DeliveriesResponse = { deliveries: Delivery[] };
/** POST /deliveries/claim: the save with the deliveries already in it, in one go. */
export type ClaimRequest = { keys: string[]; save: SaveUpload };
export type ClaimResponse = { meta: CloudMeta };

// ---------- Player safety (server/safety.ts) ----------

/** What a report is about. No free text: players never send each other words. */
export type ReportReason = "name" | "pet-name" | "home" | "trade" | "other";
export const REPORT_REASONS: readonly ReportReason[] = [
  "name",
  "pet-name",
  "home",
  "trade",
  "other",
];
/** POST /report. `petName`: which pet's name, for a pet name report. */
export type ReportRequest = { id: string; reason: ReportReason; petName?: string };
export type OkResponse = { ok: true };

// ---------- Live updates (the WebSocket at LIVE_PATH) ----------

/** The game's first message after connecting signs it in. */
export type ClientMessage = { type: "hello"; token: string } | { type: "ping" };

/**
 * The server only says what changed; the game then loads it over HTTP. So a
 * dropped connection loses nothing: on reconnecting the game loads it all again.
 */
export type ServerMessage =
  | { type: "ready" }
  | { type: "friends" }
  | { type: "trades" }
  | { type: "presence"; id: string; online: boolean }
  | { type: "account-deleted" }
  | { type: "pong" };
