import type { ServerWebSocket } from "bun";
import type { ServerMessage } from "../shared/protocol.ts";

/** What the server keeps with each WebSocket. */
export type SocketData = { playerId: string | null };
export type Socket = ServerWebSocket<SocketData>;

/**
 * Live updates: which players are connected, and short "this changed" messages
 * to them. Messages carry no content: the game loads what changed over HTTP, so
 * a dropped connection never loses anything.
 */
export class LiveHub {
  #sockets = new Map<string, Set<Socket>>();
  /** Called when a player comes online or goes offline (to tell their friends). */
  onPresence: ((playerId: string, online: boolean) => void) | null = null;

  isOnline(playerId: string): boolean {
    return (this.#sockets.get(playerId)?.size ?? 0) > 0;
  }

  add(playerId: string, socket: Socket): void {
    const set = this.#sockets.get(playerId) ?? new Set<Socket>();
    const wasOnline = set.size > 0;
    set.add(socket);
    this.#sockets.set(playerId, set);
    if (!wasOnline) this.onPresence?.(playerId, true);
  }

  remove(playerId: string, socket: Socket): void {
    const set = this.#sockets.get(playerId);
    if (!set?.delete(socket)) return;
    if (set.size === 0) {
      this.#sockets.delete(playerId);
      this.onPresence?.(playerId, false);
    }
  }

  send(playerIds: Iterable<string>, message: ServerMessage): void {
    const text = JSON.stringify(message);
    for (const id of playerIds) {
      for (const socket of this.#sockets.get(id) ?? []) socket.send(text);
    }
  }

  /** Closes a player's connections (their account was deleted). */
  drop(playerId: string): void {
    const set = this.#sockets.get(playerId);
    if (!set) return;
    this.#sockets.delete(playerId);
    for (const socket of set) {
      socket.send(JSON.stringify({ type: "account-deleted" } satisfies ServerMessage));
      socket.close(1000, "account deleted");
    }
  }
}
