import { LIVE_PATH, type ClientMessage, type ServerMessage } from "../../shared/protocol.ts";

/** Waits between reconnects grow from the first to the last (ms), then stay. */
const BACKOFF_MS = [1000, 2000, 5000, 10_000, 30_000];
/** A ping now and then keeps phones' connections open. */
const PING_MS = 25_000;

/**
 * The live connection: signs in, passes on what the server says changed, and
 * reconnects quietly when the connection drops (phones drop them all the
 * time). Says when it's (re)connected, so the game can catch up over HTTP.
 */
export class LiveSocket {
  #url: string;
  #token: string;
  #socket: WebSocket | null = null;
  #attempt = 0;
  #stopped = false;
  #retry: ReturnType<typeof setTimeout> | null = null;
  #ping: ReturnType<typeof setInterval> | null = null;
  #onMessage: (message: ServerMessage) => void;
  connected = false;

  constructor(base: string, token: string, onMessage: (message: ServerMessage) => void) {
    this.#url = `${base.replace(/^http/, "ws").replace(/\/+$/, "")}${LIVE_PATH}`;
    this.#token = token;
    this.#onMessage = onMessage;
  }

  start(): void {
    this.#stopped = false;
    this.#open();
  }

  stop(): void {
    this.#stopped = true;
    if (this.#retry) clearTimeout(this.#retry);
    if (this.#ping) clearInterval(this.#ping);
    this.#socket?.close();
    this.#socket = null;
    this.connected = false;
  }

  /** Tries again now (the network came back, or the game became visible). */
  nudge(): void {
    if (this.#stopped || this.connected || this.#socket) return;
    if (this.#retry) clearTimeout(this.#retry);
    this.#open();
  }

  #send(message: ClientMessage): void {
    if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message));
  }

  #open(): void {
    this.#retry = null;
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.#url);
    } catch {
      this.#later();
      return;
    }
    this.#socket = socket;
    socket.onopen = () => this.#send({ type: "hello", token: this.#token });
    socket.onmessage = (event) => {
      let message: ServerMessage;
      try {
        message = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      if (message.type === "ready") {
        this.connected = true;
        this.#attempt = 0;
        if (this.#ping) clearInterval(this.#ping);
        this.#ping = setInterval(() => this.#send({ type: "ping" }), PING_MS);
      }
      if (message.type === "account-deleted") this.#stopped = true;
      this.#onMessage(message);
    };
    socket.onclose = (event) => {
      if (this.#socket !== socket) return;
      this.#socket = null;
      this.connected = false;
      if (this.#ping) clearInterval(this.#ping);
      // 4001: the token isn't valid (the account is gone): don't keep trying.
      if (event.code === 4001) this.#stopped = true;
      this.#later();
    };
  }

  #later(): void {
    if (this.#stopped) return;
    const wait = BACKOFF_MS[Math.min(this.#attempt, BACKOFF_MS.length - 1)] ?? 30_000;
    this.#attempt++;
    this.#retry = setTimeout(() => this.#open(), wait);
  }
}
