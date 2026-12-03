import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks.js';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import { confirmDialog, notify } from '../components/Dialog.jsx';

// Mot de passe aleatoire lisible (sans caracteres ambigus), a transmettre a la personne.
function generatePassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map((b) => chars[b % chars.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
}

const ROLE_LABEL = { admin: 'Administrateur', viewer: 'Spectateur' };

const parseSql = (sqlDate) => (sqlDate ? new Date(`${sqlDate.replace(' ', 'T')}Z`) : null);

function formatDate(sqlDate) {
  const d = parseSql(sqlDate);
  return !d || Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** « aujourd'hui a 14:05 », « hier a 09:12 », sinon la date. */
function formatWhen(sqlDate) {
  const d = parseSql(sqlDate);
  if (!d || Number.isNaN(d.getTime())) return null;
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const day = (x) => x.toDateString();
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (day(d) === day(today)) return `aujourd'hui à ${time}`;
  if (day(d) === day(yesterday)) return `hier à ${time}`;
  return `le ${formatDate(sqlDate)}`;
}

/** Navigateur et systeme lus dans l'en-tete User-Agent (approximatif, pour reconnaitre un appareil). */
function deviceName(ua) {
  if (!ua) return 'Appareil inconnu';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : null;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari' : null;
  return [browser, os].filter(Boolean).join(' · ') || 'Appareil inconnu';
}

function CopyButton({ text, label = 'Copier' }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* presse-papiers indisponible */ }
  }
  return (
    <button type="button" className="ghost-btn small-btn" onClick={copy} aria-live="polite">
      <Icon name={done ? 'check' : 'key'} size={14} /> {done ? 'Copié' : label}
    </button>
  );
}

export default function Admin({ me }) {
  const { data: users, error } = useApi('/users');
  const [created, setCreated] = useState(null); // { username, password } a communiquer

  return (
    <div className="admin">
      <header className="page-head">
        <Link to="/admin" className="back"><Icon name="chevronLeft" size={18} /> Tableau de bord</Link>
        <span className="eyebrow">Administration</span>
        <h1>Comptes de la famille</h1>
        <p className="muted">
          Les <strong>spectateurs</strong> voient les séries et regardent les épisodes, rien d'autre : pas d'import, pas de
          modification, pas de bouton de téléchargement. Chacun garde sa propre progression de lecture.
        </p>
      </header>

      <NewUser onCreated={setCreated} />
      {created && (
        <div className="panel created">
          <Icon name="check" size={20} />
          <div className="grow">
            <strong>Compte « {created.username} » créé.</strong>
            <p className="muted small">Transmets ces identifiants à la personne. Le mot de passe ne sera plus affiché ensuite.</p>
            <div className="credentials">
              <span>Identifiant : <code>{created.username}</code></span>
              <span>Mot de passe : <code>{created.password}</code></span>
              <CopyButton text={`Identifiant : ${created.username}\nMot de passe : ${created.password}`} />
            </div>
          </div>
          <button className="icon-btn ghost" onClick={() => setCreated(null)} aria-label="Fermer"><Icon name="close" size={16} /></button>
        </div>
      )}

      {error && <p className="alert">{error.message}</p>}
      {!users && !error && <ul className="user-list" aria-busy="true">{[0, 1].map((i) => <li key={i} className="user-row"><div className="sk-line w50" /><div className="sk-line w30" /></li>)}</ul>}
      <ul className="user-list">
        {users?.map((u) => <UserRow key={u.id} user={u} me={me} />)}
      </ul>
    </div>
  );
}

function NewUser({ onCreated }) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState(generatePassword);
  const [role, setRole] = useState('viewer');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/users', { username, display_name: displayName, password, role });
      onCreated({ username, password });
      setUsername(''); setDisplayName(''); setPassword(generatePassword()); setRole('viewer');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel new-user" onSubmit={submit}>
      <h2><Icon name="plus" size={18} /> Nouveau compte</h2>
      <div className="form-grid">
        <label>Prénom affiché
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder="ex. Léa" />
        </label>
        <label>Identifiant de connexion
          <input value={username} onChange={(e) => setUsername(e.target.value)} required maxLength={40} autoCapitalize="none" spellCheck={false} placeholder="ex. lea" />
        </label>
        <label>Mot de passe
          <div className="input-action">
            <input value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} spellCheck={false} />
            <button type="button" className="icon-btn ghost" onClick={() => setPassword(generatePassword())} title="Générer un autre mot de passe" aria-label="Générer un autre mot de passe">
              <Icon name="refresh" size={16} />
            </button>
          </div>
        </label>
        <label>Rôle
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="viewer">Spectateur (regarder seulement)</option>
            <option value="admin">Administrateur (tout gérer)</option>
          </select>
        </label>
      </div>
      {error && <p className="alert">{error}</p>}
      <div className="row-actions">
        <button type="submit" className="primary" disabled={busy || !username.trim()}>{busy ? <span className="spinner" /> : <Icon name="check" size={18} />} Créer le compte</button>
      </div>
    </form>
  );
}

function UserRow({ user: u, me }) {
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(u.display_name || '');
  const [role, setRole] = useState(u.role);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const self = u.id === me.id;
  const name = u.display_name || u.username;

  async function save(e) {
    e.preventDefault();
    setError(null);
    try {
      await api.put(`/users/${u.id}`, { display_name: displayName, role, ...(password ? { password } : {}) });
      setNotice(password || null);
      setPassword('');
      setEditing(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleDisabled() {
    if (!u.disabled && !(await confirmDialog({
      title: `Désactiver le compte « ${name} » ?`, confirmLabel: 'Désactiver',
      message: 'La personne est déconnectée de tous ses appareils et ne peut plus se connecter. Sa progression est conservée ; tu pourras réactiver le compte.',
    }))) return;
    setError(null);
    try { await api.put(`/users/${u.id}`, { disabled: !u.disabled }); } catch (err) { setError(err.message); }
  }

  async function remove() {
    if (!(await confirmDialog({
      title: `Supprimer le compte « ${name} » ?`, danger: true, confirmLabel: 'Supprimer le compte',
      message: `Sa progression, sa liste, son historique${u.profile_count ? ` et ses ${u.profile_count} profil${u.profile_count > 1 ? 's' : ''}` : ''} seront effacés. Pour simplement bloquer l'accès, utilise « Désactiver ».`,
    }))) return;
    try { await api.del(`/users/${u.id}`); notify(`Compte « ${name} » supprimé.`); } catch (err) { setError(err.message); }
  }

  return (
    <li className={`user-row${u.disabled ? ' disabled' : ''}`}>
      <div className="user-main">
        <Avatar user={u} size="lg" />
        <div className="user-text">
          <strong>{name} {self && <span className="muted small">(toi)</span>}</strong>
          <span className="muted small">@{u.username}{u.created_at ? ` · créé le ${formatDate(u.created_at)}` : ''}</span>
          <span className="user-facts small">
            <span title="Dernière connexion avec le mot de passe">Connexion : {formatWhen(u.last_login_at) || 'jamais (ou avant le suivi)'}</span>
            {u.last_seen_at && <span title="Dernière page ouverte sur le site">Actif {formatWhen(u.last_seen_at)}</span>}
            {u.last_watch && <span>A regardé {formatWhen(u.last_watch)}</span>}
          </span>
        </div>
        <span className={`role-badge ${u.role}`}>{u.role === 'admin' && <Icon name="shield" size={13} />} {ROLE_LABEL[u.role]}</span>
        {u.disabled && <span className="tag warn">Désactivé</span>}
        <div className="user-actions">
          <button className="ghost-btn small-btn" onClick={() => setDevicesOpen(!devicesOpen)} aria-expanded={devicesOpen}
            title="Appareils connectés">
            <Icon name="lock" size={14} /> {u.session_count} appareil{u.session_count > 1 ? 's' : ''}
          </button>
          <button className="icon-btn ghost" onClick={() => setEditing(!editing)} aria-label={`Modifier ${name}`}><Icon name="edit" size={16} /></button>
          {!self && <button className="ghost-btn small-btn" onClick={toggleDisabled}>{u.disabled ? 'Réactiver' : 'Désactiver'}</button>}
          {!self && <button className="icon-btn ghost danger" onClick={remove} aria-label={`Supprimer ${name}`}><Icon name="trash" size={16} /></button>}
        </div>
      </div>
      {u.profiles?.length > 0 && (
        <ul className="profile-chips" aria-label={`Profils de ${name}`}>
          {u.profiles.map((p) => (
            <li key={p.id} title={p.last_watch ? `A regardé ${formatWhen(p.last_watch)}` : 'Rien regardé pour l\'instant'}>
              <Avatar user={p} size="sm" /> <span>{p.display_name}</span>
              <span className="muted">{p.last_watch ? formatWhen(p.last_watch) : 'jamais'}</span>
            </li>
          ))}
        </ul>
      )}
      {devicesOpen && <Devices user={u} self={self} />}
      {editing && (
        <form className="user-edit form-grid" onSubmit={save}>
          <label>Prénom ou surnom<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} /></label>
          <label>Rôle
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="viewer">Spectateur</option>
              <option value="admin">Administrateur</option>
            </select>
          </label>
          <label>Nouveau mot de passe <span className="muted small">(laisser vide pour garder)</span>
            <div className="input-action">
              <input value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} spellCheck={false} placeholder="••••••••" />
              <button type="button" className="icon-btn ghost" onClick={() => setPassword(generatePassword())} aria-label="Générer un mot de passe"><Icon name="key" size={16} /></button>
            </div>
          </label>
          <div className="row-actions form-actions">
            <button type="button" className="ghost-btn" onClick={() => setEditing(false)}>Annuler</button>
            <button type="submit" className="primary">Enregistrer</button>
          </div>
        </form>
      )}
      {notice && (
        <div className="notice small pw-notice">
          <span>Nouveau mot de passe : <code>{notice}</code> — transmets-le à la personne, il ne sera plus affiché.</span>
          <CopyButton text={notice} />
          <button className="link" onClick={() => setNotice(null)}>OK</button>
        </div>
      )}
      {error && <p className="alert small">{error}</p>}
    </li>
  );
}

/** Appareils connectes (sessions) d'un compte : derniere activite, deconnexion a distance. */
function Devices({ user, self }) {
  const { data: sessions, error, reload } = useApi(`/users/${user.id}/sessions`);
  const [msg, setMsg] = useState(null);

  async function run(fn, text) {
    setMsg(null);
    try { await fn(); setMsg({ ok: true, text }); reload(); } catch (err) { setMsg({ ok: false, text: err.message }); }
  }
  const others = sessions?.filter((x) => !x.current) || [];

  return (
    <div className="devices">
      <div className="report-head">
        <strong>Appareils connectés</strong>
        {others.length > 0 && (
          <button className="ghost-btn small-btn danger" onClick={() => run(() => api.del(`/users/${user.id}/sessions`), self ? 'Tes autres appareils sont déconnectés.' : 'Tous les appareils sont déconnectés.')}>
            <Icon name="logout" size={14} /> {self ? 'Déconnecter les autres' : 'Tout déconnecter'}
          </button>
        )}
      </div>
      {error && <p className="alert small">{error.message}</p>}
      {sessions?.length === 0 && <p className="muted small">Aucun appareil connecté.</p>}
      {sessions?.length > 0 && (
        <ul className="device-list">
          {sessions.map((x) => (
            <li key={x.id}>
              <div className="grow">
                <strong>{deviceName(x.user_agent)}</strong> {x.current && <span className="tag">Cet appareil</span>}
                <span className="muted small">
                  Connecté {formatWhen(x.created_at)} · actif {formatWhen(x.last_seen_at || x.created_at)}
                  {x.persistent ? '' : ' · session courte'}
                </span>
              </div>
              {!x.current && (
                <button className="icon-btn ghost danger" onClick={() => run(() => api.del(`/users/${user.id}/sessions/${x.id}`), 'Appareil déconnecté.')}
                  aria-label={`Déconnecter ${deviceName(x.user_agent)}`} title="Déconnecter cet appareil"><Icon name="logout" size={15} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className={`${msg.ok ? 'notice' : 'alert'} small`} role="status">{msg.text}</p>}
    </div>
  );
}
