// Bring-your-own-key helper. By default the key lives ONLY in sessionStorage (cleared when the tab closes).
// Users may explicitly opt into localStorage persistence via the checkbox in ApiKeyCard.
// It is never committed or logged; it is sent as a request header to this app's own /api routes.
let ns = 'guest';
export const setKeyNamespace = (id: string) => { ns = id; };
const k = () => `user_gemini_api_key_v1:${ns}`;
const EVT = 'jaos-key-change';

const GUEST = 'user_gemini_api_key_v1:guest';
const LEGACY = 'user_gemini_api_key_v1';

const readFrom = (store: Storage): string =>
  store.getItem(k()) || (ns !== 'guest' ? store.getItem(GUEST) : '') || store.getItem(LEGACY) || '';

/** Checks sessionStorage first (default), then localStorage (explicitly persisted keys). */
export const getUserApiKey = (): string => {
  try {
    return readFrom(sessionStorage) || readFrom(localStorage) || '';
  } catch { return ''; }
};
/** True when the active key is stored in localStorage (explicitly persisted across sessions). */
export const isKeyPersisted = (): boolean => {
  try { return !!readFrom(localStorage); } catch { return false; }
};
/** True when the active key is the guest-mode key being used by a signed-in account. */
export const usingGuestKey = (): boolean => {
  try {
    const hasOwn = !!(sessionStorage.getItem(k()) || localStorage.getItem(k()));
    const hasFallback = !!(sessionStorage.getItem(GUEST) || sessionStorage.getItem(LEGACY) || localStorage.getItem(GUEST) || localStorage.getItem(LEGACY));
    return ns !== 'guest' && !hasOwn && hasFallback;
  } catch { return false; }
};
export const setUserApiKey = (key: string, persist = false): void => {
  const clean = key.trim();
  try {
    if (persist) {
      localStorage.setItem(k(), clean);
      sessionStorage.removeItem(k());
      if (ns === 'guest') localStorage.removeItem(LEGACY);
    } else {
      sessionStorage.setItem(k(), clean);
      localStorage.removeItem(k());
      if (ns === 'guest') { sessionStorage.removeItem(LEGACY); localStorage.removeItem(LEGACY); }
    }
  } catch { /* unavailable */ }
  window.dispatchEvent(new Event(EVT));
};
/** Removes every key this browser would use for the current account from both sessionStorage and localStorage. */
export const clearUserApiKey = (): void => {
  for (const store of [sessionStorage, localStorage]) {
    try { store.removeItem(k()); store.removeItem(LEGACY); if (ns !== 'guest') store.removeItem(GUEST); } catch { /* unavailable */ }
  }
  window.dispatchEvent(new Event(EVT));
};
export const KEY_EVENT = EVT;
