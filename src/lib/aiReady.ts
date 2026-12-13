import { useEffect, useState } from 'react';
import { getStatus } from './status';
import { KEY_EVENT, getUserApiKey } from './userApiKey';

let serverKey: boolean | null = null;
let freeAi = false;
let pending: Promise<void> | null = null;
function fetchStatus() {
  if (!pending) pending = getStatus().then((d) => { serverKey = !!d.serverKey; freeAi = !!d.freeAi; }).catch(() => { serverKey = false; });
  return pending;
}

/** True when AI calls can work: the user's key, the owner's server key, or the keyless free fallback. */
export function useAiReady() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    window.addEventListener(KEY_EVENT, f);
    fetchStatus().then(f);
    return () => window.removeEventListener(KEY_EVENT, f);
  }, []);
  const hasKey = !!getUserApiKey();
  return { ready: hasKey || serverKey === true || freeAi, hasKey, freeAi, checking: serverKey === null && !hasKey };
}
