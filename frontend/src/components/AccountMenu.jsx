import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { setManage, useManage } from '../manage.js';
import { setViewAsViewer, useViewAs } from '../viewas.js';
import { api } from '../api.js';
import { updateSettings, useSettings } from '../settings.js';
import { SEASON_LABEL, currentSeason } from './Seasonal.jsx';
import Icon from './Icon.jsx';
import Avatar from './Avatar.jsx';

/**
 * Pastille du compte connecte et menu (administration, mode gestion, mot de passe, deconnexion).
 * Motif « disclosure » (bouton aria-expanded + liste de liens et boutons ordinaires, parcourue au Tab) :
 * plus simple et plus juste que role="menu", qui promet une navigation aux fleches.
 */
export default function AccountMenu({ user, realAdmin = false, profiles = [], onLogout, onSwitchProfile }) {
  const viewAs = useViewAs();
  const [open, setOpen] = useState(false);
  const manage = useManage();
  const ref = useRef(null);
  const name = user.display_name || user.username;
  const isAdmin = user.role === 'admin';
  const settings = useSettings();
  const season = currentSeason();

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div className="account" ref={ref}>
      {isAdmin && manage && <span className="manage-flag">Gestion</span>}
      <button className="avatar-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Compte : ${name}`}>
        <Avatar user={user} animate />
        <span className="avatar-name">{name}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      {open && (
        <div className="menu">
          <div className="menu-head">
            <strong>{name}</strong>
            <span className="muted small">{user.is_profile ? 'Profil de la famille' : `@${user.username} · ${isAdmin ? 'Administrateur' : realAdmin ? 'Vue spectateur' : 'Spectateur'}`}</span>
          </div>
          {isAdmin && (
            <>
              <button aria-pressed={manage} className="menu-item" onClick={() => setManage(!manage)}>
                <Icon name="upload" size={17} /> <span>Mode gestion</span>
                <span className={`switch${manage ? ' on' : ''}`} aria-hidden="true" />
              </button>
              <Link className="menu-item" to="/admin" onClick={() => setOpen(false)}>
                <Icon name="gauge" size={17} /> <span>Tableau de bord</span>
              </Link>
              <Link className="menu-item" to="/admin/comptes" onClick={() => setOpen(false)}>
                <Icon name="users" size={17} /> <span>Comptes de la famille</span>
              </Link>
            </>
          )}
          {realAdmin && (
            <button aria-pressed={viewAs} className="menu-item" onClick={() => { setViewAsViewer(!viewAs); if (!viewAs) setManage(false); api.clear(); api.invalidate(); setOpen(false); }}>
              <Icon name="eye" size={17} />
              <span>Voir comme un spectateur<small className="menu-sub">Sans se déconnecter</small></span>
              <span className={`switch${viewAs ? ' on' : ''}`} aria-hidden="true" />
            </button>
          )}
          <button aria-pressed={settings.seasonal !== false} className="menu-item" onClick={() => updateSettings({ seasonal: settings.seasonal === false })}>
            <Icon name="sparkle" size={17} />
            <span>Décor de saison<small className="menu-sub">{season ? `En ce moment : ${SEASON_LABEL[season]}` : 'Hors saison en ce moment'}</small></span>
            <span className={`switch${settings.seasonal !== false ? ' on' : ''}`} aria-hidden="true" />
          </button>
          {profiles.length > 1 && (
            <button className="menu-item" onClick={() => { setOpen(false); onSwitchProfile?.(); }}>
              <Icon name="users" size={17} /> <span>Changer de profil</span>
            </button>
          )}
          <Link className="menu-item" to="/ma-liste" onClick={() => setOpen(false)}>
            <Icon name="bookmark" size={17} /> <span>Ma liste</span>
          </Link>
          <Link className="menu-item" to="/demandes" onClick={() => setOpen(false)}>
            <Icon name="inbox" size={17} /> <span>{isAdmin ? 'Demandes de la famille' : 'Demander un animé'}</span>
          </Link>
          <Link className="menu-item" to="/historique" onClick={() => setOpen(false)}>
            <Icon name="history" size={17} /> <span>Mon historique</span>
          </Link>
          <Link className="menu-item" to="/compte" onClick={() => setOpen(false)}>
            <Icon name="edit" size={17} /> <span>{user.is_profile ? 'Mon profil' : 'Mon compte et profils'}</span>
          </Link>
          <button className="menu-item danger" onClick={onLogout}>
            <Icon name="logout" size={17} /> <span>Déconnexion</span>
          </button>
        </div>
      )}
    </div>
  );
}
