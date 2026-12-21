import type { ApiError, ErrorCode } from "../../shared/protocol.ts";

/** How long a request may take before it counts as offline (ms). */
const TIMEOUT_MS = 12_000;

/** Why a request failed: the server's reason, or "offline" when it couldn't be reached. */
export type NetErrorCode = ErrorCode | "offline";

export class NetError extends Error {
  readonly code: NetErrorCode;
  readonly detail: string | undefined;

  constructor(code: NetErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.detail = detail;
  }

  /** Whether the server may have done it anyway (no answer came back). */
  get unknown(): boolean {
    return this.code === "offline" || this.code === "server";
  }
}

/**
 * HTTP to the game's server: JSON in and out, the login token in a header,
 * a timeout, and errors as NetError. Never retries by itself: the online
 * client decides what to do.
 */
export class Http {
  readonly base: string;
  token: string | null = null;

  constructor(base: string) {
    this.base = base.replace(/\/+$/, "");
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    let response: Response;
    try {
      response = await fetch(`${this.base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        keepalive: method !== "GET" && JSON.stringify(body ?? "").length < 60_000,
      });
    } catch {
      throw new NetError("offline");
    }
    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      // No JSON body: an error page from something in between.
    }
    if (!response.ok) {
      const error = data as Partial<ApiError> | null;
      throw new NetError(
        error?.error ?? (response.status >= 500 ? "server" : "bad-request"),
        error?.detail,
      );
    }
    return data as T;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>("GET", path);
  }

  post<T>(path: string, body: unknown = {}): Promise<T> {
    return this.request<T>("POST", path, body);
  }
}

/** Whether the server answers its health check, quickly. */
export async function reachable(base: string, timeoutMs = 4000): Promise<boolean> {
  try {
    const response = await fetch(`${base.replace(/\/+$/, "")}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok;
  } catch {
    return false;
  }
}
