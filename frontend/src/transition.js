import { flushSync } from 'react-dom';

// Transitions entre pages avec la View Transitions API (fondu enchaine, voir ::view-transition-* dans styles.css).
// Navigateur sans l'API, ou personne ayant demande moins d'animations : navigation normale, sans effet.

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Navigue vers `to` en enveloppant la mise a jour du DOM dans une transition de vue. */
export function goTo(navigate, to, options) {
  if (!document.startViewTransition || reducedMotion()) {
    navigate(to, options);
    return;
  }
  // flushSync : React applique la nouvelle page pendant la capture, sinon la transition figerait l'ancienne.
  document.startViewTransition(() => flushSync(() => navigate(to, options)));
}

/**
 * Intercepte les clics sur les liens internes (<Link> de React Router compris) pour les faire passer par goTo.
 * Ecoute en phase de capture sur window : notre preventDefault() arrive avant le gestionnaire de <Link>,
 * qui ignore alors le clic (il verifie event.defaultPrevented). Renvoie la fonction de nettoyage.
 */
export function interceptLinks(navigate) {
  if (!document.startViewTransition) return () => {};
  const onClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href]');
    if (!a || a.target && a.target !== '_self' || a.hasAttribute('download')) return;
    const url = new URL(a.href, window.location.href);
    if (url.origin !== window.location.origin || url.pathname.startsWith('/api/')) return;
    // Meme adresse (ancre, lien deja actif) : comportement normal du navigateur.
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;
    e.preventDefault();
    goTo(navigate, url.pathname + url.search + url.hash);
  };
  window.addEventListener('click', onClick, true);
  return () => window.removeEventListener('click', onClick, true);
}
