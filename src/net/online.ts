import type {
  Account,
  ClaimResponse,
  Delivery,
  DeliveriesResponse,
  FriendsResponse,
  HomeResponse,
  LinkCodeResponse,
  ReportReason,
  SaveDownload,
  SaveMetaResponse,
  SaveUploadResponse,
  ServerMessage,
  SignUpResponse,
  Trade,
  TradeResponse,
  TradesResponse,
} from "../../shared/protocol.ts";
import { decideSync } from "../../shared/sync.ts";
import { decode, encode, fromSave, toSave } from "../save/codec.ts";
import type { SaveFile } from "../save/format.ts";
import type { TradeGoods, TradePick } from "../sim/trade.ts";
import type { FailReason, World } from "../sim/world.ts";
import { type DeviceAccount, loadDevice, saveDevice } from "./device.ts";
import { Http, NetError, type NetErrorCode } from "./http.ts";
import { LiveSocket } from "./socket.ts";

/** How often the game checks in while online, besides live updates (ms). */
const REFRESH_MS = 60_000;

/** What the online client needs from the game. */
export type OnlineHost = {
  world: World;
  /** Saves on this device now. */
  save(): Promise<unknown>;
  /** Replaces this device's game with another save (gzipped bytes) and restarts the game. */
  replace(bytes: Uint8Array, reason: "newer" | "linked"): Promise<void>;
  /** Something arrived or changed (a message for the player). */
  notify(event: OnlineEvent): void;
};

export type OnlineEvent =
  | { type: "received"; delivery: Delivery }
  | { type: "waiting"; delivery: Delivery }
  | { type: "offer"; from: string }
  | { type: "request"; from: string };

/** Off: no account on this device. Offline: an account, but the server can't be reached now. */
export type OnlineStatus = "off" | "connecting" | "online" | "offline";

/** The answer to an online action: done, or why not (the game's reason or the server's). */
export type OnlineResult<T = undefined> =
  { ok: true; value: T } | { ok: false; reason: FailReason | NetErrorCode };

const EMPTY_FRIENDS: FriendsResponse = { friends: [], requests: [], blocked: [] };

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

function fromBase64(text: string): Uint8Array {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function failure(error: unknown): { ok: false; reason: NetErrorCode } {
  return { ok: false, reason: error instanceof NetError ? error.code : "offline" };
}

/**
 * The online client: the account on this device, cloud saves, friends,
 * trades and safety. Loaded only when online features are used. It never
 * blocks the game: everything is async, failures are quiet, and the save on
 * the device stays the source of truth while offline.
 *
 * Work that touches the save (sync, offers, accepting, receiving) runs one at
 * a time, in order.
 */
export class Online {
  readonly http: Http;
  #host: OnlineHost;
  #device: DeviceAccount | null;
  #socket: LiveSocket | null = null;
  #queue: Promise<unknown> = Promise.resolve();
  #timer: ReturnType<typeof setInterval> | null = null;
  #seenOffers = new Set<string>();
  #seenRequests = new Set<string>();
  #firstLoad = true;

  status: OnlineStatus;
  account: Account | null = null;
  friends: FriendsResponse = EMPTY_FRIENDS;
  trades: Trade[] = [];
  /** Deliveries waiting for a home with room. */
  waiting: Delivery[] = [];
  /** Goes up on every change, so screens know to redraw. */
  version = 0;

  constructor(serverUrl: string, host: OnlineHost) {
    this.http = new Http(serverUrl);
    this.#host = host;
    this.#device = loadDevice();
    this.http.token = this.#device?.token ?? null;
    this.status = this.#device ? "connecting" : "off";
  }

  get signedIn(): boolean {
    return this.#device !== null;
  }

  #changed(): void {
    this.version++;
  }

  #setStatus(status: OnlineStatus): void {
    if (this.status !== status) {
      this.status = status;
      this.#changed();
    }
  }

  /** Runs save work one at a time. */
  #serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#queue.then(work, work);
    this.#queue = next.catch(() => undefined);
    return next;
  }

  /** Signs in with the token on this device (if any), connects and catches up. */
  async start(): Promise<void> {
    if (!this.#device) return;
    try {
      const { account } = await this.http.get<{ account: Account }>("/account");
      this.account = account;
      this.#setStatus("online");
    } catch (error) {
      if (error instanceof NetError && error.code === "unauthorized") {
        // The account is gone (deleted on another device): this device carries on offline.
        this.#forget();
        return;
      }
      this.#setStatus("offline");
    }
    this.#connect();
    if (!this.#timer) this.#timer = setInterval(() => void this.refresh(), REFRESH_MS);
    await this.refresh();
  }

  #connect(): void {
    if (this.#socket || !this.#device) return;
    this.#socket = new LiveSocket(this.http.base, this.#device.token, (message) =>
      this.#message(message),
    );
    this.#socket.start();
  }

  #message(message: ServerMessage): void {
    if (message.type === "ready") {
      this.#setStatus("online");
      void this.refresh();
    } else if (message.type === "friends") {
      void this.loadFriends();
    } else if (message.type === "trades") {
      void this.loadTrades().then(() => this.claim());
    } else if (message.type === "presence") {
      const friend = this.friends.friends.find((f) => f.id === message.id);
      if (friend) {
        friend.online = message.online;
        this.#changed();
      }
    } else if (message.type === "account-deleted") {
      this.#forget();
    }
  }

  /** The game came back to the front, or the network returned: catch up. */
  wake(): void {
    if (!this.#device) return;
    this.#socket?.nudge();
    void this.refresh();
  }

  /** Loads friends and trades, receives what arrived, and syncs the save. */
  async refresh(): Promise<void> {
    if (!this.#device) return;
    try {
      if (!this.account) {
        this.account = (await this.http.get<{ account: Account }>("/account")).account;
      }
      await Promise.all([this.loadFriends(), this.loadTrades()]);
      this.#setStatus("online");
      await this.claim();
      await this.sync();
    } catch {
      this.#setStatus("offline");
    }
    this.#firstLoad = false;
  }

  async loadFriends(): Promise<void> {
    if (!this.#device) return;
    this.friends = await this.http.get<FriendsResponse>("/friends");
    for (const request of this.friends.requests) {
      if (request.direction !== "in" || this.#seenRequests.has(request.id)) continue;
      this.#seenRequests.add(request.id);
      if (!this.#firstLoad) this.#host.notify({ type: "request", from: request.name });
    }
    this.#changed();
  }

  async loadTrades(): Promise<void> {
    if (!this.#device) return;
    this.trades = (await this.http.get<TradesResponse>("/trades")).trades;
    for (const trade of this.trades) {
      if (trade.status !== "pending" || trade.to?.id !== this.account?.id) continue;
      if (this.#seenOffers.has(trade.id)) continue;
      this.#seenOffers.add(trade.id);
      if (!this.#firstLoad) this.#host.notify({ type: "offer", from: trade.from?.name ?? "" });
    }
    this.#changed();
  }

  // ---------- The account ----------

  /** Goes online: makes an account with the in-game name, then sends the save up. */
  async signUp(): Promise<OnlineResult> {
    try {
      const reply = await this.http.post<SignUpResponse>("/account", {
        name: this.#host.world.player.name,
      });
      this.#adopt(reply.token);
      this.account = reply.account;
      this.#setStatus("online");
      void this.start();
      return { ok: true, value: undefined };
    } catch (error) {
      return failure(error);
    }
  }

  #adopt(token: string): void {
    this.#device = { token, base: 0, syncedTime: -1 };
    saveDevice(this.#device);
    this.http.token = token;
  }

  #forget(): void {
    this.#socket?.stop();
    this.#socket = null;
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.#device = null;
    saveDevice(null);
    this.http.token = null;
    this.account = null;
    this.friends = EMPTY_FRIENDS;
    this.trades = [];
    this.waiting = [];
    this.#setStatus("off");
    this.#changed();
  }

  /** Renames the online account (the name went through the filter on the device already). */
  async rename(name: string): Promise<OnlineResult> {
    if (!this.#device) return { ok: true, value: undefined };
    try {
      this.account = (
        await this.http.request<{ account: Account }>("PUT", "/account/name", { name })
      ).account;
      this.#changed();
      return { ok: true, value: undefined };
    } catch (error) {
      return failure(error);
    }
  }

  /** Deletes the online account and everything the server holds. The game on this device stays. */
  async deleteAccount(): Promise<OnlineResult> {
    try {
      await this.http.request("DELETE", "/account");
      this.#forget();
      return { ok: true, value: undefined };
    } catch (error) {
      return failure(error);
    }
  }

  /** A short code to sign in on another device. */
  async linkCode(): Promise<OnlineResult<LinkCodeResponse>> {
    try {
      return { ok: true, value: await this.http.post<LinkCodeResponse>("/account/link-code") };
    } catch (error) {
      return failure(error);
    }
  }

  /** Signs this device in with a code from another one; the cloud game replaces this one. */
  async useCode(code: string): Promise<OnlineResult> {
    try {
      const reply = await this.http.post<SignUpResponse>("/account/link", { code });
      this.#adopt(reply.token);
      this.account = reply.account;
      const download = await this.http.get<SaveDownload>("/save").catch(() => null);
      if (download) {
        await this.#take(download, "linked");
        return { ok: true, value: undefined };
      }
      void this.start();
      return { ok: true, value: undefined };
    } catch (error) {
      return failure(error);
    }
  }

  // ---------- Cloud saves ----------

  /** Brings this device and the cloud to the same game (shared/sync.ts has the rule). */
  sync(): Promise<boolean> {
    return this.#serial(() => this.#sync());
  }

  /** True once both hold the same game; false if this device's game is being replaced. */
  async #sync(): Promise<boolean> {
    const device = this.#device;
    if (!device) return false;
    const world = this.#host.world;
    const { meta } = await this.http.get<SaveMetaResponse>("/save/meta");
    const action = decideSync(
      { base: device.base, syncedTime: device.syncedTime, time: world.time },
      meta,
    );
    if (action === "none") return true;
    if (action === "download") {
      await this.#take(await this.http.get<SaveDownload>("/save"), "newer");
      return false;
    }
    const time = world.time;
    const data = toBase64(await encode(toSave(world)));
    const reply = await this.http.request<SaveUploadResponse>("PUT", "/save", {
      base: meta.version,
      data,
    });
    this.#matched(reply.meta.version, time);
    return true;
  }

  #matched(version: number, time: number): void {
    if (!this.#device) return;
    this.#device.base = version;
    this.#device.syncedTime = time;
    saveDevice(this.#device);
  }

  /** Takes the cloud's game: checks it loads, then hands it to the game, which restarts. */
  async #take(download: SaveDownload, reason: "newer" | "linked"): Promise<void> {
    const bytes = fromBase64(download.data);
    const save = await decode(bytes);
    const world = fromSave(save);
    this.#matched(download.meta.version, world.time);
    await this.#host.replace(bytes, reason);
  }

  // ---------- Receiving ----------

  /** Receives what trades brought (pets need a home with room; until then they wait). */
  claim(): Promise<void> {
    return this.#serial(() => this.#claim());
  }

  async #claim(): Promise<void> {
    if (!this.#device) return;
    const { deliveries } = await this.http.get<DeliveriesResponse>("/deliveries");
    if (deliveries.length === 0) {
      if (this.waiting.length > 0) this.#changed();
      this.waiting = [];
      return;
    }
    if (!(await this.#sync())) return;
    const world = this.#host.world;
    const keys: string[] = [];
    const waiting: Delivery[] = [];
    const arrived: Delivery[] = [];
    for (const delivery of deliveries) {
      if (world.hasReceived(delivery.key)) {
        keys.push(delivery.key);
        continue;
      }
      if (world.receive(delivery.goods, delivery.key).ok) {
        keys.push(delivery.key);
        arrived.push(delivery);
      } else {
        waiting.push(delivery);
      }
    }
    for (const delivery of waiting) {
      if (!this.waiting.some((d) => d.key === delivery.key)) {
        this.#host.notify({ type: "waiting", delivery });
      }
    }
    this.waiting = waiting;
    this.#changed();
    if (keys.length === 0) return;
    // Saved on the device first: what arrived is remembered even if the answer is lost.
    await this.#host.save();
    for (const delivery of arrived) this.#host.notify({ type: "received", delivery });
    const time = world.time;
    const data = toBase64(await encode(toSave(world)));
    try {
      const reply = await this.http.post<ClaimResponse>("/deliveries/claim", {
        keys,
        save: { base: this.#device.base, data },
      });
      this.#matched(reply.meta.version, time);
    } catch (error) {
      // Received on another device, or the cloud moved on: the sync rule sorts it out
      // (the cloud's game wins when it holds a trade this device hasn't seen).
      if (!(error instanceof NetError && error.unknown)) await this.#sync();
    }
  }

  // ---------- Trading ----------

  /** Offers a trade to a friend: what's given leaves this game at once. */
  offer(to: string, gives: TradePick, asks: TradePick): Promise<OnlineResult<Trade>> {
    return this.#serial(() =>
      this.#escrow(gives, (goods, save) =>
        this.http.post<TradeResponse>("/trades", { to, gives: goods, asks, save }),
      ),
    );
  }

  /** Accepts an offer by giving exactly what it asks for. */
  accept(trade: Trade): Promise<OnlineResult<Trade>> {
    const pick: TradePick = {
      pets: trade.asks.pets.map((pet) => pet.id),
      items: { ...trade.asks.items },
      coins: trade.asks.coins,
    };
    const result = this.#serial(() =>
      this.#escrow(pick, (goods, save) =>
        this.http.post<TradeResponse>(`/trades/${trade.id}/accept`, { gives: goods, save }),
      ),
    );
    return result.then(async (r) => {
      if (r.ok) await this.claim().catch(() => undefined);
      return r;
    });
  }

  /**
   * Takes what's given out of the game and sends it with the save that no
   * longer has it, in one request. If the trade doesn't happen, it all comes back.
   */
  /**
   * While a trade request is on its way, the game as it was before the goods
   * left. The game saves this on the device instead of the live game, so closing
   * the tab mid-trade can't lose what was given: if the trade did happen, the
   * cloud save holds it and the sync rule takes the cloud's game.
   */
  #held: SaveFile | null = null;

  /** The save to keep on the device while a trade is on its way (null: the live game). */
  get heldSave(): SaveFile | null {
    return this.#held;
  }

  async #escrow(
    pick: TradePick,
    send: (goods: TradeGoods, save: { base: number; data: string }) => Promise<TradeResponse>,
  ): Promise<OnlineResult<Trade>> {
    const device = this.#device;
    if (!device) return { ok: false, reason: "unauthorized" };
    const world = this.#host.world;
    try {
      if (!(await this.#sync())) return { ok: false, reason: "conflict" };
    } catch (error) {
      return failure(error);
    }
    const can = world.canGive(pick);
    if (!can.ok) return can;
    const before = toSave(world);
    const given = world.give(pick);
    if (!given.ok) return given;
    this.#held = before;
    const time = world.time;
    try {
      const data = toBase64(await encode(toSave(world)));
      const reply = await send(given.value, { base: device.base, data });
      // Saved on the device before the new cloud version is noted: if the tab
      // closes in between, the device still builds on the old version and the
      // sync rule takes the cloud's game (with the trade), never a stale copy.
      this.#held = null;
      await this.#host.save();
      this.#matched(reply.meta.version, time);
      await this.loadTrades().catch(() => undefined);
      return { ok: true, value: reply.trade };
    } catch (error) {
      // The trade didn't happen (or the answer was lost): everything comes back,
      // and the sync rule makes sure nothing is doubled if it did happen.
      world.takeBack(given.value);
      this.#held = null;
      await this.#host.save();
      await this.#sync().catch(() => undefined);
      return failure(error);
    }
  }

  async #act(
    work: () => Promise<unknown>,
    reload: "friends" | "trades" | "both",
  ): Promise<OnlineResult> {
    try {
      await work();
      if (reload !== "trades") await this.loadFriends().catch(() => undefined);
      if (reload !== "friends") await this.loadTrades().catch(() => undefined);
      return { ok: true, value: undefined };
    } catch (error) {
      return failure(error);
    }
  }

  decline(tradeId: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post(`/trades/${tradeId}/decline`), "trades").then(
      async (r) => {
        await this.claim().catch(() => undefined);
        return r;
      },
    );
  }

  cancel(tradeId: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post(`/trades/${tradeId}/cancel`), "trades").then(
      async (r) => {
        await this.claim().catch(() => undefined);
        return r;
      },
    );
  }

  // ---------- Friends ----------

  addFriend(code: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post("/friends/add", { code }), "friends");
  }

  acceptFriend(id: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post("/friends/accept", { id }), "friends");
  }

  declineFriend(id: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post("/friends/decline", { id }), "friends");
  }

  removeFriend(id: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post("/friends/remove", { id }), "both");
  }

  /** A friend's home to visit (read only). */
  async home(id: string): Promise<OnlineResult<HomeResponse>> {
    try {
      return { ok: true, value: await this.http.get<HomeResponse>(`/friends/${id}/home`) };
    } catch (error) {
      return failure(error);
    }
  }

  // ---------- Safety ----------

  block(id: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post("/block", { id }), "both");
  }

  unblock(id: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post("/unblock", { id }), "friends");
  }

  report(id: string, reason: ReportReason, petName?: string): Promise<OnlineResult> {
    return this.#act(() => this.http.post("/report", { id, reason, petName }), "friends");
  }
}
