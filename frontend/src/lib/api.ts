const configuredBase = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');
const BASE = window.location.hostname.endsWith('.vercel.app') ? '/api' : configuredBase;

function getToken(): string | null {
  return localStorage.getItem('token');
}

async function requestOnce(url: string, options: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    return await fetch(url, { ...options, signal: options.signal ?? controller.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('Server is taking too long to respond. It may be waking up - please try again in a moment.');
    throw new Error('Cannot reach server. Please check your connection and try again (the server may be waking up).');
  } finally {
    clearTimeout(timer);
  }
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const fetchOptions: RequestInit = { ...options, headers };
  const url = `${BASE}${path}`;
  let res: Response;
  try {
    res = await requestOnce(url, fetchOptions);
  } catch (e: any) {
    if (e?.message?.startsWith('Cannot reach server')) {
      await new Promise(r => setTimeout(r, 1500));
      res = await requestOnce(url, fetchOptions);
    } else {
      throw e;
    }
  }
  if (res.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    if (!window.location.pathname.includes('/login')) window.location.href = '/login';
    throw new Error('Session expired. Please sign in again.');
  }
  if (!res.ok) {
    let msg = 'Request failed';
    try { const d = await res.json(); msg = d.detail || d.message || JSON.stringify(d); } catch { msg = res.statusText || `Request failed (${res.status})`; }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try { return JSON.parse(text); } catch { return text as unknown as T; }
}

export const get = <T = any>(path: string) => api<T>(path);
export const post = <T = any>(path: string, body?: any) => api<T>(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body) });
export const put = <T = any>(path: string, body?: any) => api<T>(path, { method: 'PUT', body: JSON.stringify(body) });
export const del = <T = any>(path: string) => api<T>(path, { method: 'DELETE' });
