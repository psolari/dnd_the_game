export const sessionStorageKey = 'tablebound.session';

export function storedToken() {
  try { return localStorage.getItem(sessionStorageKey) || ''; } catch { return ''; }
}

export function storeToken(token) {
  try {
    if (token) localStorage.setItem(sessionStorageKey, token);
    else localStorage.removeItem(sessionStorageKey);
  } catch {}
}

export async function requestCampaign(path, token, init = {}) {
  const response = await fetch(path, {
    ...init,
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  const content = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(content?.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return content;
}
