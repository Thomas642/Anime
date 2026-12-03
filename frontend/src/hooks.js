import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/** Charge une ressource GET (cache immediat puis rafraichissement) et se recharge apres toute ecriture. */
export function useApi(path, { refreshMs = 0 } = {}) {
  const [data, setData] = useState(() => (path ? api.cached(path) : undefined));
  const [error, setError] = useState(null);

  const retry = useRef(null);

  const load = useCallback(() => {
    if (!path) return;
    clearTimeout(retry.current);
    api.get(path).then((d) => { setData(d); setError(null); }).catch((e) => {
      // Limite de requetes d'un proxy (429) : nouvel essai automatique apres le delai indique (30 s par defaut).
      // Si la page a deja des donnees, elles restent affichees : pas d'ecran d'erreur pour un blocage passager.
      if (e.status === 429) {
        retry.current = setTimeout(load, Math.min(600, e.retryAfter ?? 30) * 1000);
        setData((d) => { if (d === undefined) setError(e); return d; });
        return;
      }
      setError(e);
    });
  }, [path]);

  useEffect(() => {
    setData(path ? api.cached(path) : undefined);
    load();
    const off = api.subscribe(load);
    return () => { off(); clearTimeout(retry.current); };
  }, [path, load]);

  // Rafraichissement periodique (ex. pendant la conversion d'une video), suspendu quand l'onglet est cache.
  useEffect(() => {
    if (!refreshMs || !path) return undefined;
    const tick = () => { if (!document.hidden) api.refresh(path).then(setData).catch(() => {}); };
    const t = setInterval(tick, refreshMs);
    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [path, refreshMs]);

  return { data, error, reload: load };
}
