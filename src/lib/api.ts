import { auth } from './firebase.ts';

// Keep custom Bearer session token strictly in memory (never localStorage/sessionStorage)
let inMemorySessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  inMemorySessionToken = token;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

export async function getActiveAuthToken(): Promise<string | null> {
  if (inMemorySessionToken) return inMemorySessionToken;
  await auth.authStateReady();
  if (auth.currentUser) {
    return auth.currentUser.getIdToken();
  }
  return null;
}

function isRetryableNetworkError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    !msg ||
    msg.includes('load failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('timed out')
  );
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 65000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  // Respect any caller signal if provided
  if (init.signal) {
    init.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted && !(err instanceof Error && err.message.includes('Load failed'))) {
      throw new Error('Request timed out while waiting for the server. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = await getActiveAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (init.method || 'GET').toUpperCase();
  const canAutoRetry = method === 'GET' || url.includes('/check-duplicates');
  const maxAttempts = canAutoRetry ? 2 : 1;

  let response: Response | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetchWithTimeout(url, { ...init, headers });
      break;
    } catch (err) {
      if (attempt < maxAttempts && isRetryableNetworkError(err)) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }

  if (!response) {
    throw new Error('Network request failed.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data as T;
}
