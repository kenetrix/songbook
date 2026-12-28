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

/**
 * The only gateway to the server. Throws an ApiError on every failure.
 * Forms are sent as they are, everything else as JSON.
 */
export async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const isJSON = body !== undefined && !(body instanceof FormData);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: isJSON ? { 'Content-Type': 'application/json' } : undefined,
      body: isJSON ? JSON.stringify(body) : (body as FormData | undefined),
    });
  } catch {
    throw new ApiError({ code: 'offline' });
  }
  if (response.ok) return response;
  const { error } = await response.json().catch(() => ({ error: undefined }));
  if (error?.code === 'unauthenticated') onUnauthenticated();
  throw new ApiError(error ?? { code: 'internal' });
}

/** Sends a request and reads the JSON answer. */
export async function request<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await send(method, path, body);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

/** Turns any error into a message for the user. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiError) return t.error(error.details);
  console.error(error);
  return t.error({ code: 'internal' });
}
