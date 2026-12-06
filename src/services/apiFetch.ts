import { auth, getAppCheckHeader } from '../firebase';

/** fetch() to our own server with the signed-in user's ID token and App Check header. */
export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const me = auth.currentUser;
  if (!me) throw new Error('Sign in again to continue.');
  const token = await me.getIdToken();
  return fetch(path, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}`, ...(await getAppCheckHeader()) },
  });
}

/** POST JSON and return the parsed reply, throwing the server's error message on failure. */
export async function postJson<T = Record<string, unknown>>(path: string, body: unknown = {}): Promise<T> {
  const r = await authedFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await r.json().catch(() => ({})) : {};
  if (!r.ok) throw new Error((data as { error?: string }).error || 'The server could not do this right now.');
  return data as T;
}
