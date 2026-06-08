import { useEffect, useState } from 'react';

export type Route =
  | { name: 'scans' }
  | { name: 'scanDetail'; id: string }
  | { name: 'criteria' };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '');
  if (path === '/criteria') return { name: 'criteria' };
  const m = path.match(/^\/scans\/(.+)$/);
  if (m) return { name: 'scanDetail', id: decodeURIComponent(m[1]) };
  return { name: 'scans' };
}

/** Hash routing — never hits the server, so the static SPA fallback can't shadow /api. */
export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(to: string): void {
  if (window.location.hash === to) return;
  window.location.hash = to;
}

export const routes = {
  scans: () => '#/scans',
  scanDetail: (id: string) => `#/scans/${encodeURIComponent(id)}`,
  criteria: () => '#/criteria',
};
