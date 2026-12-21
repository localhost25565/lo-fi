import type { ApiError, ErrorCode } from "../shared/protocol.ts";

/** Largest request body accepted (a save is a few kilobytes gzipped). */
export const MAX_BODY_BYTES = 512 * 1024;

const STATUS: Record<ErrorCode, number> = {
  "bad-request": 400,
  unauthorized: 401,
  "not-found": 404,
  name: 422,
  conflict: 409,
  blocked: 403,
  limit: 429,
  "not-allowed": 403,
  gone: 410,
  save: 422,
  trade: 422,
  server: 500,
};

/** A request that can't be done: answered with its status and `{ error }`. */
export class HttpError extends Error {
  readonly code: ErrorCode;
  readonly detail: string | undefined;

  constructor(code: ErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.detail = detail;
  }

  get status(): number {
    return STATUS[this.code];
  }

  toBody(): ApiError {
    return this.detail ? { error: this.code, detail: this.detail } : { error: this.code };
  }
}

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

/** Reads a JSON object body, refusing anything too big or not an object. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY_BYTES) throw new HttpError("bad-request", "too big");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new HttpError("bad-request", "too big");
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError("bad-request", "not JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError("bad-request", "not an object");
  }
  return body as Record<string, unknown>;
}

export function str(value: unknown, field: string, max = 200): string {
  if (typeof value !== "string" || value.length > max) {
    throw new HttpError("bad-request", field);
  }
  return value;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A player or trade id: a UUID (anything else can't exist). */
export function uuid(value: unknown, field = "id"): string {
  const text = str(value, field, 36);
  if (!UUID.test(text)) throw new HttpError("not-found", field);
  return text.toLowerCase();
}

/** The Postgres error code for a unique key already taken. */
export function isUniqueViolation(error: unknown): boolean {
  return (error as { errno?: string } | null)?.errno === "23505";
}
