import { t } from '../i18n';

/** Counterpart of errorBody in internal/httpapi/respond.go. */
export interface ErrorDetails {
  code: string;
  field?: string;
  limit?: number;
  /** Seconds until the next login attempt is allowed. */
  retryAfter?: number;
}

export class ApiError extends Error {
  constructor(readonly details: ErrorDetails) {
    super(details.code);
  }
}

let onUnauthenticated = () => {};

/** Sets what happens when the session has expired. */
export function setUnauthenticatedHandler(handler: () => void) {
  onUnauthenticated = handler;
}

let onConnection = (_reached: boolean) => {};

/** Reports after every request whether the server could be reached. */
export function setConnectionHandler(handler: (reached: boolean) => void) {
  onConnection = handler;
}

let onChange = () => {};

/** Sets what happens after something was changed on the server. */
export function setChangeHandler(handler: () => void) {
  onChange = handler;
}

/** A reverse proxy answers with these if the app behind it does not run. */
const proxyErrors = [502, 503, 504];

/**
 * The only gateway to the server. Throws an ApiError on every failure.
 * Forms are sent as they are, everything else as JSON.
 */
export async function send(method: string, path: string, body?: unknown, timeout?: number): Promise<Response> {
  const isJSON = body !== undefined && !(body instanceof FormData);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: isJSON ? { 'Content-Type': 'application/json' } : undefined,
      body: isJSON ? JSON.stringify(body) : (body as FormData | undefined),
      signal: timeout ? AbortSignal.timeout(timeout) : undefined,
    });
  } catch {
    throw unreachable();
  }
  if (proxyErrors.includes(response.status)) throw unreachable();
  if (response.ok) {
    onConnection(true);
    if (method !== 'GET') onChange();
    return response;
  }
  const answer = await response.json().catch(() => undefined);
  const error: ErrorDetails | undefined = answer?.error?.code ? answer.error : undefined;
  // The server always gives a reason. Without one, a proxy refuses access, for
  // example because it only lets the home network in.
  if (response.status === 403 && !error) throw unreachable();
  onConnection(true);
  if (error?.code === 'unauthenticated') onUnauthenticated();
  throw new ApiError(error ?? { code: 'internal' });
}

function unreachable(): ApiError {
  onConnection(false);
  return new ApiError({ code: 'offline' });
}

/** Sends a request and reads the JSON answer. The timeout in milliseconds covers both. */
export async function request<T = void>(method: string, path: string, body?: unknown, timeout?: number): Promise<T> {
  const response = await send(method, path, body, timeout);
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw unreachable(); // The connection broke off halfway.
  }
}

/** Turns any error into a message for the user. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiError) return t.error(error.details);
  console.error(error);
  return t.error({ code: 'internal' });
}
