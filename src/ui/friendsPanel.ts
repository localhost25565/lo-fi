import { BREEDS } from "../content/animals/index.ts";
import { ITEMS } from "../content/items/index.ts";
import { CARE_ITEMS, FOODS } from "../content/shop/catalog.ts";
import type {
  Friend,
  GoodsSummary,
  PlayerRef,
  ReportReason,
  Trade,
} from "../../shared/protocol.ts";
import { REPORT_REASONS } from "../../shared/protocol.ts";
import type { Online, OnlineResult } from "../net/online.ts";
import { type TradePick, TRADE_LIMITS, isTradeableItem, petProblem } from "../sim/trade.ts";
import type { AnimalJSON } from "../sim/entities/animal.ts";
import type { World } from "../sim/world.ts";
import { ask } from "./ask.ts";
import { icon } from "./icons.ts";
import { type Panel, escape } from "./panel.ts";
import { FAIL_TEXT, KIND_ICON, NET_TEXT, ONLINE_TEXT as T, TEXT } from "../text/ui.ts";

export type FriendsContext = {
  online: Online;
  world: World;
  toast(message: string): void;
  /** Visits a friend's home (read only). */
  visit(player: PlayerRef, save: unknown): void;
  /** A trade changed the game: save it and redraw. */
  changed(): void;
};

/** A pet as listed in an offer: from your own game, or a friend's cloud save. */
type PetChoice = { id: string; name: string; breed: string; problem: string };

type View =
  | { name: "home" }
  | { name: "account"; linkCode?: string }
  | { name: "friend"; id: string }
  | { name: "offer"; id: string; theirPets: PetChoice[] }
  | { name: "report"; id: string; reason?: ReportReason; petNames: string[] };

/** A shown name for an inventory id. */
export function itemName(id: string): string {
  const food = Object.values(FOODS).find((f) => f.id === id);
  if (food) return food.name;
  const care = CARE_ITEMS.find((c) => c.id === id);
  if (care) return care.name;
  if (id.startsWith("item:")) return ITEMS[id.slice(5)]?.name ?? id;
  return id;
}

function breedName(id: string): string {
  return BREEDS[id]?.name ?? id;
}

/** "Mochi (Persian), 2 × Pet medicine and 40 coins". */
export function goodsText(
  goods: GoodsSummary | { pets: AnimalJSON[]; items: Record<string, number>; coins: number },
): string {
  const parts: string[] = [];
  for (const pet of goods.pets) parts.push(`${pet.name} (${breedName(pet.breed)})`);
  for (const [id, count] of Object.entries(goods.items)) {
    parts.push(count === 1 ? itemName(id) : `${count} × ${itemName(id)}`);
  }
  if (goods.coins > 0) parts.push(`${goods.coins} ${TEXT.coins.toLowerCase()}`);
  if (parts.length === 0) return T.nothing;
  if (parts.length === 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function isEmptyGoods(goods: GoodsSummary): boolean {
  return goods.pets.length === 0 && Object.keys(goods.items).length === 0 && goods.coins === 0;
}

const close = `<button type="button" class="icon-button" data-action="close" aria-label="${TEXT.close}">${icon("x")}</button>`;
const back = `<button type="button" class="icon-button" data-action="online-back" aria-label="${TEXT.back}">${icon("chevronLeft")}</button>`;

/**
 * Friends, trades and the online account, in one sheet. Shown only when the
 * game's server can be reached. Everything here only reads the game; trades
 * change it through the online client (src/net/online.ts), which uses the
 * game's own actions.
 */
export class FriendsPanel implements Panel {
  #ctx: FriendsContext;
  #view: View = { name: "home" };
  #busy = false;
  #error = "";

  constructor(ctx: FriendsContext) {
    this.#ctx = ctx;
  }

  /** Opens on a view: the list, or the account (from Settings). */
  show(view: "home" | "account"): void {
    this.#view = { name: view };
    this.#error = "";
  }

  opened(): void {
    this.show("home");
  }

  signature(): string {
    const online = this.#ctx.online;
    // The offer form isn't redrawn while it's filled in (its choices live in the form).
    if (this.#view.name === "offer") return `offer:${this.#view.id}:${this.#busy}:${this.#error}`;
    return `${JSON.stringify(this.#view)}:${online.version}:${online.status}:${this.#busy}:${this.#error}`;
  }

  render(): string {
    const online = this.#ctx.online;
    if (!online.signedIn) return this.#intro();
    switch (this.#view.name) {
      case "account":
        return this.#account(this.#view.linkCode);
      case "friend":
        return this.#friend(this.#view.id);
      case "offer":
        return this.#offer(this.#view.id, this.#view.theirPets);
      case "report":
        return this.#report(this.#view);
      default:
        return this.#home();
    }
  }

  #head(title: string, withBack: boolean, extra = ""): string {
    return `<div class="sheet-head">${withBack ? back : ""}<h2>${escape(title)}</h2>${extra}${close}</div>`;
  }

  #note(): string {
    const status =
      this.#ctx.online.status === "offline"
        ? `<p class="field-note">${icon("alert")} ${T.cantReach}</p>`
        : "";
    const error = this.#error
      ? `<p class="field-note"><strong class="error">${escape(this.#error)}</strong></p>`
      : "";
    return status + error;
  }

  #intro(): string {
    return `${this.#head(T.goOnlineTitle, false)}
      <p class="about">${T.goOnlineAbout}</p>
      <p class="field-note">${icon("info")} ${T.goOnlinePrivacy}</p>
      ${this.#note()}
      <button type="button" class="primary" data-action="go-online" ${this.#busy ? "disabled" : ""}>${icon("users")}<span>${T.goOnline}</span></button>
      <h3>${T.haveCode}</h3>
      <form class="rename" data-form="use-code" novalidate>
        <input name="code" data-keep="use-code" autocomplete="off" autocapitalize="characters" maxlength="12" placeholder="XXXX-XXXX" aria-label="${T.useCode}" />
        <button type="submit" class="primary small" ${this.#busy ? "disabled" : ""}>${T.useCode}</button>
      </form>`;
  }

  #home(): string {
    const online = this.#ctx.online;
    const me = online.account;
    const accountButton = `<button type="button" class="icon-button" data-action="online-account" aria-label="${T.account}">${icon("userRound")}</button>`;
    const code = me
      ? `<div class="friend-code"><span>${T.yourCode}</span><strong data-testid="friend-code">${escape(me.friendCode)}</strong><small>${T.yourCodeNote}</small></div>`
      : "";
    const add = `<h3>${T.addFriend}</h3>
      <form class="rename" data-form="add-friend" novalidate>
        <input name="code" data-keep="add-friend" autocomplete="off" autocapitalize="characters" maxlength="12" placeholder="XXXX-XXXX" aria-label="${T.friendCode}" />
        <button type="submit" class="primary small" ${this.#busy ? "disabled" : ""}>${T.add}</button>
      </form>`;

    const requests = online.friends.requests
      .map((r) =>
        r.direction === "in"
          ? `<li class="card"><span class="card-icon">${icon("userRound")}</span>
              <span class="card-text"><strong>${escape(r.name)}</strong><small>${T.wantsToBeFriends}</small></span>
              <span class="card-actions">
                <button type="button" class="primary small" data-action="friend-accept" data-id="${r.id}">${T.accept}</button>
                <button type="button" class="secondary small" data-action="friend-decline" data-id="${r.id}">${T.decline}</button>
                <button type="button" class="icon-button" data-action="block" data-id="${r.id}" aria-label="${T.block} ${escape(r.name)}">${icon("x")}</button>
              </span></li>`
          : `<li class="card"><span class="card-icon">${icon("userRound")}</span>
              <span class="card-text"><strong>${escape(r.name)}</strong><small>${T.requestPending}</small></span>
              <button type="button" class="secondary small" data-action="friend-decline" data-id="${r.id}">${T.takeBack}</button></li>`,
      )
      .join("");

    const friends = online.friends.friends
      .map(
        (
          f: Friend,
        ) => `<li><button type="button" class="card" data-action="open-friend" data-id="${f.id}">
          <span class="card-icon">${icon("userRound")}</span>
          <span class="card-text"><strong>${escape(f.name)}</strong><small><span class="presence" data-online="${f.online}"></span>${f.online ? T.online : T.offline}</small></span>
          ${icon("chevronRight")}</button></li>`,
      )
      .join("");

    return `${this.#head(T.friends, false, accountButton)}
      ${this.#note()}
      ${code}
      ${this.#trades()}
      ${requests ? `<h3>${T.requests}</h3><ul class="cards">${requests}</ul>` : ""}
      <h3>${T.friends}</h3>
      <ul class="cards">${friends || `<li class="field-note">${T.noFriends}</li>`}</ul>
      ${add}`;
  }

  #trades(): string {
    const online = this.#ctx.online;
    const me = online.account?.id;
    const cards: string[] = [];
    for (const delivery of online.waiting) {
      for (const pet of delivery.goods.pets) {
        cards.push(`<li class="card"><span class="card-icon">${icon("house")}</span>
          <span class="card-text"><strong>${escape(pet.name)}</strong><small>${escape(T.waitingHome(pet.name))}</small></span></li>`);
      }
    }
    for (const trade of online.trades) {
      if (trade.status !== "pending") continue;
      cards.push(trade.to?.id === me ? this.#incoming(trade) : this.#outgoing(trade));
    }
    if (cards.length === 0) return "";
    return `<h3>${T.offers}</h3><ul class="cards trades">${cards.join("")}</ul>`;
  }

  #incoming(trade: Trade): string {
    const asks = isEmptyGoods(trade.asks) ? T.gift : goodsText(trade.asks);
    return `<li class="card trade-card" data-testid="incoming-offer"><span class="card-icon">${icon("shoppingBag")}</span>
      <span class="card-text"><strong>${escape(T.offersFrom(trade.from?.name ?? ""))}</strong>
      <small>${escape(goodsText(trade.gives))}${isEmptyGoods(trade.asks) ? "" : ` ${T.forThem} ${escape(asks)}`}</small></span>
      <span class="card-actions">
        <button type="button" class="primary small" data-action="trade-accept" data-id="${trade.id}" ${this.#busy ? "disabled" : ""}>${T.accept}</button>
        <button type="button" class="secondary small" data-action="trade-decline" data-id="${trade.id}" ${this.#busy ? "disabled" : ""}>${T.decline}</button>
      </span></li>`;
  }

  #outgoing(trade: Trade): string {
    return `<li class="card trade-card"><span class="card-icon">${icon("shoppingBag")}</span>
      <span class="card-text"><strong>${escape(T.offerTo(trade.to?.name ?? ""))}</strong>
      <small>${escape(goodsText(trade.gives))}${isEmptyGoods(trade.asks) ? "" : ` ${T.forYou} ${escape(goodsText(trade.asks))}`}</small></span>
      <button type="button" class="secondary small" data-action="trade-cancel" data-id="${trade.id}" ${this.#busy ? "disabled" : ""}>${T.takeBack}</button></li>`;
  }

  #friendRef(id: string): Friend | undefined {
    return this.#ctx.online.friends.friends.find((f) => f.id === id);
  }

  #friend(id: string): string {
    const friend = this.#friendRef(id);
    if (!friend) return `${this.#head(T.friends, true)}<p class="field-note">${NET_TEXT.gone}</p>`;
    return `${this.#head(friend.name, true)}
      <p class="about"><span class="presence" data-online="${friend.online}"></span>${friend.online ? T.online : T.offline}</p>
      ${this.#note()}
      <div class="pet-actions">
        <button type="button" class="primary" data-action="visit" data-id="${id}" ${this.#busy ? "disabled" : ""}>${icon("house")}<span>${T.visit}</span></button>
        <button type="button" class="secondary" data-action="make-offer" data-id="${id}" ${this.#busy ? "disabled" : ""}>${icon("shoppingBag")}<span>${T.makeOffer}</span></button>
      </div>
      <h3>${TEXT.settings}</h3>
      <ul class="cards">
        <li><button type="button" class="card" data-action="start-report" data-id="${id}"><span class="card-icon">${icon("alert")}</span><span class="card-text"><strong>${T.report}</strong></span>${icon("chevronRight")}</button></li>
        <li><button type="button" class="card" data-action="remove-friend" data-id="${id}"><span class="card-icon">${icon("users")}</span><span class="card-text"><strong>${T.remove}</strong></span></button></li>
        <li><button type="button" class="card" data-action="block" data-id="${id}"><span class="card-icon">${icon("x")}</span><span class="card-text"><strong>${T.block}</strong></span></button></li>
      </ul>`;
  }

  /** Your pets that could go in a trade (sick or out ones shown, but can't be picked). */
  #myPets(): PetChoice[] {
    const pets: PetChoice[] = [];
    for (const habitat of this.#ctx.world.habitats) {
      for (const animal of habitat.animals) {
        if (!animal.alive) continue;
        const problem = petProblem(animal);
        pets.push({
          id: animal.id,
          name: animal.name,
          breed: animal.breed.id,
          problem: problem ? T.cantTrade : "",
        });
      }
    }
    return pets;
  }

  #petPicks(name: string, pets: PetChoice[]): string {
    return pets
      .map(
        (pet) => `<li><label class="card pick${pet.problem ? " off" : ""}">
          <input type="checkbox" name="${name}" value="${escape(pet.id)}" ${pet.problem ? "disabled" : ""} />
          <span class="card-icon">${icon(KIND_ICON[BREEDS[pet.breed]?.kind ?? "cat"])}</span>
          <span class="card-text"><strong>${escape(pet.name)}</strong><small>${escape(breedName(pet.breed))}${pet.problem ? ` · ${pet.problem}` : ""}</small></span></label></li>`,
      )
      .join("");
  }

  #offer(id: string, theirPets: PetChoice[]): string {
    const friend = this.#friendRef(id);
    const world = this.#ctx.world;
    const items = Object.entries(world.inventory.toJSON())
      .filter(([itemId, count]) => isTradeableItem(itemId) && count > 0)
      .map(
        ([
          itemId,
          count,
        ]) => `<li class="card pick"><span class="card-text"><strong>${escape(itemName(itemId))}</strong><small>${TEXT.owned} ${count}</small></span>
          <input type="number" class="count" name="give-item:${escape(itemId)}" min="0" max="${Math.min(count, TRADE_LIMITS.itemCount)}" value="0" inputmode="numeric" aria-label="${escape(itemName(itemId))}" /></li>`,
      )
      .join("");
    const coins = (name: string, max: number, label: string) =>
      `<label class="card pick"><span class="card-icon">${icon("banknote")}</span><span class="card-text"><strong>${T.coins}</strong>${label ? `<small>${label}</small>` : ""}</span>
        <input type="number" class="count" name="${name}" min="0" max="${max}" value="0" inputmode="numeric" aria-label="${T.coins}" /></label>`;
    const mine = this.#petPicks("give-pet", this.#myPets());
    const theirs = this.#petPicks("ask-pet", theirPets);
    return `${this.#head(T.makeOffer, true)}
      <form data-form="offer" class="offer" novalidate>
        <h3>${T.youGive}</h3>
        ${mine ? `<ul class="cards">${mine}</ul>` : ""}
        ${items ? `<h3>${T.supplies}</h3><ul class="cards">${items}</ul>` : ""}
        ${coins("give-coins", Math.min(world.wallet.coins, TRADE_LIMITS.coins), `${TEXT.owned} ${world.wallet.coins}`)}
        <h3>${T.youAsk}</h3>
        ${theirs ? `<h4 class="sub-head">${escape(T.theirPets(friend?.name ?? ""))}</h4><ul class="cards">${theirs}</ul>` : ""}
        ${coins("ask-coins", TRADE_LIMITS.coins, "")}
        <p class="field-note">${icon("info")} ${T.tradeRules}</p>
        ${this.#note()}
        <button type="submit" class="primary" ${this.#busy ? "disabled" : ""}>${icon("shoppingBag")}<span>${T.sendOffer}</span></button>
      </form>`;
  }

  #report(view: Extract<View, { name: "report" }>): string {
    const friend = this.#friendRef(view.id);
    const title = T.reportTitle(friend?.name ?? "");
    if (view.reason === "pet-name") {
      const pets = view.petNames
        .map(
          (name) =>
            `<li><button type="button" class="card" data-action="report-pet" data-name="${escape(name)}"><span class="card-text"><strong>${escape(name)}</strong></span></button></li>`,
        )
        .join("");
      return `${this.#head(title, true)}<h3>${T.whichPet}</h3><ul class="cards">${pets}</ul>${this.#note()}`;
    }
    const reasons = REPORT_REASONS.map(
      (reason) =>
        `<li><button type="button" class="card" data-action="report-reason" data-reason="${reason}"><span class="card-text"><strong>${T.reasons[reason]}</strong></span>${icon("chevronRight")}</button></li>`,
    ).join("");
    return `${this.#head(title, true)}<p class="about">${T.reportAbout}</p><ul class="cards">${reasons}</ul>${this.#note()}`;
  }

  #account(linkCode?: string): string {
    const online = this.#ctx.online;
    const me = online.account;
    const blocked = online.friends.blocked
      .map(
        (p) => `<li class="card"><span class="card-text"><strong>${escape(p.name)}</strong></span>
          <button type="button" class="secondary small" data-action="unblock" data-id="${p.id}">${T.unblock}</button></li>`,
      )
      .join("");
    return `${this.#head(T.account, true)}
      ${me ? `<p class="about">${escape(T.signedInAs(me.name))}</p>` : ""}
      ${this.#note()}
      <h3>${T.linkDevice}</h3>
      ${linkCode ? `<div class="friend-code"><strong>${escape(linkCode)}</strong><small>${T.linkDeviceNote}</small></div>` : `<p class="field-note">${T.linkDeviceNote}</p><button type="button" class="secondary" data-action="link-code">${icon("maximize")}<span>${T.linkDevice}</span></button>`}
      ${blocked ? `<h3>${T.blockedPlayers}</h3><ul class="cards">${blocked}</ul>` : ""}
      <h3>${T.deleteAccount}</h3>
      <p class="field-note">${T.deleteNote}</p>
      <button type="button" class="danger" data-action="delete-account" ${this.#busy ? "disabled" : ""}>${icon("trash")}<span>${T.deleteAccount}</span></button>`;
  }

  // ---------- Taps and forms ----------

  /** Runs an online action, showing it's busy, and a kind message if it fails. */
  #run<V>(work: Promise<OnlineResult<V>>, done?: (value: V) => void): void {
    this.#busy = true;
    this.#error = "";
    void work.then((result) => {
      this.#busy = false;
      if (result.ok) done?.(result.value);
      else this.#error = this.#reason(result.reason);
    });
  }

  #reason(reason: string): string {
    return NET_TEXT[reason] ?? FAIL_TEXT[reason as keyof typeof FAIL_TEXT] ?? NET_TEXT.server ?? "";
  }

  click(target: HTMLElement): boolean {
    const online = this.#ctx.online;
    const id = target.dataset.id ?? "";
    const name = (pid: string) =>
      online.friends.friends.find((f) => f.id === pid)?.name ??
      online.friends.requests.find((r) => r.id === pid)?.name ??
      "";
    switch (target.dataset.action) {
      case "go-online":
        this.#run(online.signUp());
        return true;
      case "online-back":
        this.#view =
          this.#view.name === "offer" || this.#view.name === "report"
            ? { name: "friend", id: this.#view.id }
            : { name: "home" };
        this.#error = "";
        return true;
      case "online-account":
        this.#view = { name: "account" };
        return true;
      case "open-friend":
        this.#view = { name: "friend", id };
        this.#error = "";
        return true;
      case "friend-accept":
        this.#run(online.acceptFriend(id), () => this.#ctx.toast(T.nowFriends(name(id))));
        return true;
      case "friend-decline":
        this.#run(online.declineFriend(id));
        return true;
      case "remove-friend":
        void ask(T.removeConfirm(name(id))).then((yes) => {
          if (!yes) return;
          this.#run(online.removeFriend(id), () => {
            this.#view = { name: "home" };
          });
        });
        return true;
      case "block": {
        const who = name(id);
        void ask(T.blockConfirm(who)).then((yes) => {
          if (!yes) return;
          this.#run(online.block(id), () => {
            this.#view = { name: "home" };
            this.#ctx.toast(T.blocked(who));
          });
        });
        return true;
      }
      case "unblock":
        this.#run(online.unblock(id));
        return true;
      case "visit": {
        const friend = this.#friendRef(id);
        if (!friend) return true;
        this.#run(online.home(id), (home) => {
          if (home.save) this.#ctx.visit(home.player, home.save);
          else this.#error = NET_TEXT.gone ?? "";
        });
        return true;
      }
      case "make-offer":
        this.#run(online.home(id), (home) => {
          this.#view = { name: "offer", id, theirPets: theirPets(home.save) };
        });
        return true;
      case "start-report":
        this.#view = { name: "report", id, petNames: [] };
        this.#error = "";
        return true;
      case "report-reason": {
        const view = this.#view;
        if (view.name !== "report") return true;
        const reason = target.dataset.reason as ReportReason;
        if (reason === "pet-name") {
          this.#run(online.home(view.id), (home) => {
            this.#view = {
              name: "report",
              id: view.id,
              reason,
              petNames: theirPets(home.save).map((p) => p.name),
            };
          });
        } else {
          this.#sendReport(view.id, reason);
        }
        return true;
      }
      case "report-pet": {
        const view = this.#view;
        if (view.name === "report") this.#sendReport(view.id, "pet-name", target.dataset.name);
        return true;
      }
      case "trade-accept": {
        const trade = online.trades.find((t) => t.id === id);
        if (!trade) return true;
        const homeless = trade.gives.pets.find((pet) => !this.#ctx.world.homeFor(pet.breed));
        if (homeless) {
          this.#error = `${homeless.name}: ${T.noHomeForIt}`;
          return true;
        }
        this.#run(online.accept(trade), () => {
          this.#ctx.toast(T.traded);
          this.#ctx.changed();
        });
        return true;
      }
      case "trade-decline":
        this.#run(online.decline(id), () => this.#ctx.changed());
        return true;
      case "trade-cancel":
        this.#run(online.cancel(id), () => this.#ctx.changed());
        return true;
      case "link-code":
        this.#run(online.linkCode(), (link) => {
          this.#view = { name: "account", linkCode: link.code };
        });
        return true;
      case "delete-account":
        void ask(T.deleteConfirm).then((yes) => {
          if (!yes) return;
          this.#run(online.deleteAccount(), () => {
            this.#view = { name: "home" };
            this.#ctx.toast(T.deleted);
          });
        });
        return true;
    }
    return false;
  }

  #sendReport(id: string, reason: ReportReason, petName?: string): void {
    this.#run(this.#ctx.online.report(id, reason, petName), () => {
      this.#view = { name: "friend", id };
      this.#ctx.toast(T.reportSent);
    });
  }

  submit(form: HTMLFormElement): void {
    const online = this.#ctx.online;
    const data = new FormData(form);
    const code = String(data.get("code") ?? "").trim();
    if (form.dataset.form === "add-friend") {
      if (!code) return;
      this.#run(online.addFriend(code), () => {
        this.#ctx.toast(T.requestSent);
        const input = form.querySelector<HTMLInputElement>("input[name=code]");
        if (input) input.value = "";
      });
    } else if (form.dataset.form === "use-code") {
      if (!code) return;
      void ask(T.useCodeConfirm).then((yes) => {
        if (yes) this.#run(online.useCode(code));
      });
    } else if (form.dataset.form === "offer" && this.#view.name === "offer") {
      const view = this.#view;
      const count = (key: string) => Math.max(0, Math.floor(Number(data.get(key) ?? 0) || 0));
      const items: Record<string, number> = {};
      for (const [key, value] of data.entries()) {
        if (!key.startsWith("give-item:")) continue;
        const n = Math.max(0, Math.floor(Number(value) || 0));
        if (n > 0) items[key.slice(10)] = n;
      }
      const gives: TradePick = {
        pets: data.getAll("give-pet").map(String),
        items,
        coins: count("give-coins"),
      };
      const asks: TradePick = {
        pets: data.getAll("ask-pet").map(String),
        items: {},
        coins: count("ask-coins"),
      };
      const empty = (p: TradePick) =>
        p.pets.length === 0 && Object.keys(p.items).length === 0 && p.coins === 0;
      if (empty(gives) && empty(asks)) {
        this.#error = T.offerEmpty;
        return;
      }
      this.#run(online.offer(view.id, gives, asks), () => {
        this.#view = { name: "home" };
        this.#ctx.toast(T.offerSent);
        this.#ctx.changed();
      });
    }
  }
}

/** A friend's pets from their home (their cloud save), to ask for or report. */
function theirPets(save: unknown): PetChoice[] {
  const pets = (save as { pets?: AnimalJSON[] } | null)?.pets ?? [];
  return pets
    .filter((pet) => (pet.health ?? 1) > 0)
    .map((pet) => ({ id: pet.id, name: pet.name, breed: pet.breed, problem: "" }));
}
