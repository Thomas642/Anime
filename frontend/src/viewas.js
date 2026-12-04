// « Voir comme un spectateur » (administrateurs) : le site s'affiche avec les donnees et les droits d'un compte
// spectateur (en-tete X-View-As envoye a l'API). Memorise pour cet onglet seulement.
import { useSyncExternalStore } from 'react';

const KEY = 'anime:view-as';
const listeners = new Set();
let on = (() => { try { return sessionStorage.getItem(KEY) === 'viewer'; } catch { return false; } })();

export const viewingAsViewer = () => on;
export function setViewAsViewer(value) {
  on = !!value;
  try { if (on) sessionStorage.setItem(KEY, 'viewer'); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  listeners.forEach((fn) => fn());
}
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const useViewAs = () => useSyncExternalStore(subscribe, () => on);
