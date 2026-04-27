// Thin fetch wrapper that injects the access token and surfaces structured errors.
import { authStore } from './auth-store';

export interface ApiErrorBody {
  code?: string;
  message?: string;
  issues?: unknown;
}

export class ApiError extends Error {
  constructor(public status: number, public body: ApiErrorBody) {
    super(body.message ?? `Request failed (${status})`);
  }
}

const BASE = '/api/v1';

export async function apiFetch<T>(
  path: string,
  init: Omit<RequestInit, 'body'> & { body?: BodyInit | object } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const isJsonBody =
    init.body !== undefined &&
    !(init.body instanceof FormData) &&
    !(init.body instanceof Blob) &&
    !(init.body instanceof ArrayBuffer);
  if (isJsonBody && !headers.has('content-type')) headers.set('content-type', 'application/json');

  const token = authStore.getState().accessToken;
  if (token && !headers.has('authorization')) headers.set('authorization', `Bearer ${token}`);

  const body =
    init.body !== undefined && isJsonBody
      ? JSON.stringify(init.body as object)
      : (init.body as BodyInit | undefined);

  let res = await fetch(BASE + path, { ...init, headers, body });

  // Try a single refresh-and-retry on 401.
  if (res.status === 401 && token) {
    const refreshed = await authStore.refresh().catch(() => false);
    if (refreshed) {
      const retryHeaders = new Headers(headers);
      retryHeaders.set('authorization', `Bearer ${authStore.getState().accessToken!}`);
      res = await fetch(BASE + path, { ...init, headers: retryHeaders, body });
    }
  }

  if (res.status === 204) return undefined as T;
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) throw new ApiError(res.status, { message: await res.text() });
    return (await res.blob()) as unknown as T;
  }
  const json = (await res.json()) as ApiErrorBody | T;
  if (!res.ok) throw new ApiError(res.status, json as ApiErrorBody);
  return json as T;
}
