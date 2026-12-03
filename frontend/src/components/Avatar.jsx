import { hueOf } from '../files.js';
import { useMotionAllowed } from '../motion.js';

export const AVATAR_EMOJIS = ['🦊', '🐱', '🐼', '🐲', '🐧', '🦄', '🐸', '🐙', '🐰', '🦁', '🐺', '🐯',
  '🌸', '⭐', '🌙', '🔥', '⚡', '🍙', '🍜', '🍡', '🎮', '👾', '🎧', '🗡️'];
export const AVATAR_COLORS = ['#ff4f81', '#8b5cf6', '#3987e5', '#14b8a6', '#22c55e', '#eab308', '#f97316', '#ef4444', '#ec4899', '#64748b'];

const parse = (a) => (typeof a === 'string' ? (() => { try { return JSON.parse(a); } catch { return null; } })() : a);

/** Adresses des fichiers d'un avatar anime (boucle MP4 et image fixe). */
export const animUrls = (anim) => ({ video: `/api/media/avatar/${anim}.mp4`, poster: `/api/media/avatar/${anim}.jpg` });

/**
 * Avatar : boucle animee, sinon emoji sur fond colore, sinon initiale sur degrade. size : 'sm' | 'md' | 'lg' | 'xl'.
 * Les avatars animes bougent en grande taille (lg, xl : « Qui regarde ? », comptes, profils) et la ou `animate` est
 * demande (pastille du compte dans la barre du haut) ; ailleurs en petite taille (listes du tableau de bord) et en
 * mouvement reduit, leur premiere image fixe est affichee.
 */
export default function Avatar({ user, size = 'md', className = '', animate = false }) {
  const a = parse(user?.avatar);
  const name = user?.name || user?.display_name || user?.username || '?';
  const motion = useMotionAllowed();
  if (a?.anim) {
    const { video, poster } = animUrls(a.anim);
    const play = motion && (animate || size === 'lg' || size === 'xl');
    return (
      <span className={`avatar ${size} anim ${className}`} style={{ background: a.color }} aria-hidden="true">
        {play
          ? <video src={video} poster={poster} autoPlay muted loop playsInline disablePictureInPicture />
          : <img src={poster} alt="" loading="lazy" />}
      </span>
    );
  }
  if (a?.emoji) {
    return <span className={`avatar ${size} emoji ${className}`} style={{ background: a.color }} aria-hidden="true">{a.emoji}</span>;
  }
  return <span className={`avatar ${size} ${className}`} style={{ '--h': hueOf(user?.username || name) }} aria-hidden="true">{[...name][0]?.toUpperCase()}</span>;
}

/** Choix d'un emoji et d'une couleur. */
export function AvatarPicker({ value, onChange }) {
  const v = parse(value) || { emoji: AVATAR_EMOJIS[0], color: AVATAR_COLORS[0] };
  // Choisir un emoji remplace l'avatar anime (son fichier est supprime a l'enregistrement) ; la couleur le garde.
  const pick = (patch) => { const { anim: _anim, ...rest } = v; onChange({ ...rest, ...patch }); };
  return (
    <div className="avatar-picker">
      <div className="picker-preview"><Avatar user={{ avatar: v }} size="xl" /></div>
      <div className="picker-grids">
        <div className="emoji-grid" role="radiogroup" aria-label="Image">
          {AVATAR_EMOJIS.map((e) => (
            <button type="button" key={e} role="radio" aria-checked={!v.anim && v.emoji === e} className={!v.anim && v.emoji === e ? 'sel' : ''} onClick={() => pick({ emoji: e })}>{e}</button>
          ))}
        </div>
        <div className="color-grid" role="radiogroup" aria-label="Couleur">
          {AVATAR_COLORS.map((c) => (
            <button type="button" key={c} role="radio" aria-checked={v.color === c} aria-label={`Couleur ${c}`} className={v.color === c ? 'sel' : ''} style={{ background: c }} onClick={() => onChange({ ...v, color: c })} />
          ))}
        </div>
      </div>
    </div>
  );
}
