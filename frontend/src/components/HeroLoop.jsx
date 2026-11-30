import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { setMotionPaused, useMotionAllowed, useMotionPaused } from '../motion.js';

/**
 * Banniere animee : courte boucle video muette derriere le titre du heros.
 * L'image fixe du heros reste dessous : la video apparait en fondu seulement quand elle joue vraiment
 * (pas d'ecran noir pendant le chargement). Rien n'est telecharge en mouvement reduit ou en economie de donnees.
 */
export function HeroLoop({ src, active = true }) {
  const motion = useMotionAllowed();
  const paused = useMotionPaused();
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const show = motion && active && !!src;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // play() est refuse si le navigateur bloque la lecture automatique : l'image fixe reste affichee.
    if (paused) v.pause(); else v.play().catch(() => {});
  }, [paused, show, src]);

  if (!show) return null;
  return (
    <video
      ref={ref}
      className={`hero-loop${playing ? ' ready' : ''}`}
      src={src}
      muted
      loop
      playsInline
      autoPlay={!paused}
      preload="auto"
      disablePictureInPicture
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setPlaying(true)}
    />
  );
}

/**
 * Bouton pause des animations du heros (banniere animee, zoom lent de l'image, defilement du carrousel).
 * WCAG 2.2.2 : tout mouvement automatique de plus de 5 s doit pouvoir etre arrete. Choix memorise sur l'appareil.
 * Affiche seulement quand une banniere animee est presente (`show`) : sans video, il semblait ne rien faire.
 */
export function MotionToggle({ show = true }) {
  const motion = useMotionAllowed();
  const paused = useMotionPaused();
  if (!motion || !show) return null; // mouvement reduit ou rien d'anime : bouton inutile
  return (
    <button
      type="button"
      className="hero-pause"
      aria-pressed={paused}
      aria-label={paused ? 'Reprendre les animations' : 'Mettre en pause les animations'}
      title={paused ? 'Reprendre les animations' : 'Mettre en pause les animations'}
      onClick={() => setMotionPaused(!paused)}
    >
      <Icon name={paused ? 'play' : 'pause'} size={16} />
    </button>
  );
}
