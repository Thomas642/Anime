import { viewingAsViewer } from './viewas.js';

// Client HTTP de l'API, avec cache memoire des GET (affichage immediat au retour
// sur une page, puis rafraichissement en arriere-plan).
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.code = data?.code;
    this.data = data;
  }
}

const cache = new Map();          // path -> donnees
const inflight = new Map();       // path -> promesse en cours
const listeners = new Set();      // abonnes aux invalidations

export function onUnauthorized(handler) {
  window.addEventListener('app:unauthorized', handler);
  return () => window.removeEventListener('app:unauthorized', handler);
}

/** Delai demande par l'en-tete Retry-After (secondes ou date HTTP), en secondes ; null si absent. */
export function parseRetryAfter(value) {
  if (!value) return null;
  const n = Number(value);
  if (Number.isFinite(n) && n >= 0) return Math.ceil(n);
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : Math.max(0, Math.ceil((t - Date.now()) / 1000));
}

export function errorFromResponse(status, data, retryAfter = null) {
  if (status === 401 && data?.code === 'auth_required') window.dispatchEvent(new Event('app:unauthorized'));
  let fallback = `Erreur serveur (HTTP ${status})`;
  if (status === 413) fallback = 'Fichier trop volumineux pour le serveur (limite du proxy)';
  // Un 429 sans message JSON vient d'un intermediaire (Cloudflare, nginx), pas de l'API.
  if (status === 429) fallback = 'Trop de requêtes : le proxy devant le site bloque temporairement les accès. Le site réessaie tout seul dans quelques secondes.';
  const err = new ApiError(data?.error || fallback, status, data);
  err.retryAfter = retryAfter;
  return err;
}

async function request(method, path, body) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (viewingAsViewer()) headers['X-View-As'] = 'viewer';
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw errorFromResponse(res.status, data, parseRetryAfter(res.headers.get('Retry-After')));
  return data;
}

function fetchCached(path) {
  if (inflight.has(path)) return inflight.get(path);
  const p = request('GET', path)
    .then((data) => { cache.set(path, data); return data; })
    .finally(() => inflight.delete(path));
  inflight.set(path, p);
  return p;
}

// Plusieurs ecritures rapprochees (import de 20 fichiers, miniatures...) ne declenchent qu'un seul rechargement
// des pages abonnees, au lieu d'une rafale de requetes qui fait bloquer le site par le proxy (429).
let reloadTimer = null;
function invalidate() {
  cache.clear();
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => { reloadTimer = null; listeners.forEach((fn) => fn()); }, 300);
}

/** Toute ecriture invalide le cache : les pages abonnees se rechargent. */
function mutate(method, path, body) {
  return request(method, path, body).then((data) => { invalidate(); return data; });
}

export const api = {
  get: fetchCached,
  cached: (path) => cache.get(path),
  /** Recharge une ressource sans prevenir les autres pages (pas d'invalidation globale). */
  /** Ecriture discrete (ex. position de lecture) : n'invalide pas le cache des autres pages. */
  send: (method, path, body) => request(method, path, body),
  refresh: (path) => request('GET', path).then((data) => { cache.set(path, data); return data; }),
  post: (p, b) => mutate('POST', p, b ?? {}),
  put: (p, b) => mutate('PUT', p, b),
  del: (p) => mutate('DELETE', p),
  /** Envoi d'un fichier brut (video courte, GIF) : corps binaire, reponse JSON, cache invalide. */
  putFile: async (path, file) => {
    const res = await fetch(`/api${path}`, {
      method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw errorFromResponse(res.status, data, parseRetryAfter(res.headers.get('Retry-After')));
    invalidate();
    return data;
  },
  subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  invalidate,
  clear: () => cache.clear(),
};
