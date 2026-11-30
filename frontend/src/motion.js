import { useEffect, useState } from 'react';

// Preferences de mouvement pour les videos decoratives (bannieres et avatars animes) :
//  - « mouvement reduit » du systeme : aucune video, image fixe a la place ;
//  - « economie de donnees » du navigateur : idem (pas de telechargement de video decorative) ;
//  - bouton pause du heros : choix de la personne, memorise sur cet appareil.

const KEY = 'anime:motion-paused';
const listeners = new Set();
let paused = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();

const reduceQuery = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
const saveData = () => typeof navigator !== 'undefined' && navigator.connection?.saveData === true;

/** Les videos decoratives peuvent-elles jouer ? (mouvement reduit et economie de donnees exclus) */
export function useMotionAllowed() {
  const [reduce, setReduce] = useState(() => !!reduceQuery?.matches);
  useEffect(() => {
    if (!reduceQuery) return undefined;
    const on = () => setReduce(reduceQuery.matches);
    reduceQuery.addEventListener('change', on);
    return () => reduceQuery.removeEventListener('change', on);
  }, []);
  return !reduce && !saveData();
}

/** Pause demandee par la personne (bouton du heros), partagee entre les pages. */
export function useMotionPaused() {
  const [value, setValue] = useState(paused);
  useEffect(() => { listeners.add(setValue); return () => listeners.delete(setValue); }, []);
  return value;
}

export function setMotionPaused(v) {
  paused = v;
  try { if (v) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* stockage indisponible */ }
  listeners.forEach((fn) => fn(v));
}
