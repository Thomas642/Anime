import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApi } from '../hooks.js';
import Icon from '../components/Icon.jsx';
import { confirmDialog, notify, notifyError } from '../components/Dialog.jsx';

const STATUS = { pending: 'En attente', added: 'Ajoutée', refused: 'Refusée' };
// Dates SQL (« AAAA-MM-JJ HH:MM:SS », UTC) ou ISO.
const toDate = (v) => new Date(String(v).includes('T') ? v : `${String(v).replace(' ', 'T')}Z`);
const dateLabel = (v) => toDate(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Demandes d'animes. Spectateur : formulaire + ses demandes et les reponses.
 * Administrateur : toutes les demandes de la famille, a marquer ajoutees ou refusees.
 */
export default function Requests({ user }) {
  const isAdmin = user.role === 'admin';
  const { data: rows, error } = useApi('/requests');
  const [filter, setFilter] = useState('pending');
  const pending = (rows || []).filter((r) => r.status === 'pending');
  const shown = !isAdmin ? rows || [] : (rows || []).filter((r) => filter === 'all' || (filter === 'pending' ? r.status === 'pending' : r.status !== 'pending'));

  return (
    <div className="requests-page">
      <header className="page-head dash-head">
        <div>
          <span className="eyebrow">{isAdmin ? 'Administration' : 'Demandes'}</span>
          <h1>{isAdmin ? 'Demandes de la famille' : 'Demander un animé'}</h1>
        </div>
      </header>

      <RequestForm />

      {error && <p className="alert">{error.message}</p>}
      {!rows && !error && <div aria-busy="true">{[0, 1].map((i) => <div key={i} className="sk-line w70" />)}</div>}

      {rows && (
        <section className="shelf">
          <div className="shelf-head">
            <h2>{isAdmin ? 'Demandes' : 'Mes demandes'} <span className="count">{isAdmin ? pending.length : rows.length}</span></h2>
            {isAdmin && (
              <div className="seg-opts" role="group" aria-label="Filtrer les demandes">
                {[['pending', 'En attente'], ['done', 'Traitées'], ['all', 'Toutes']].map(([v, l]) => (
                  <button key={v} className={filter === v ? 'sel' : ''} aria-pressed={filter === v} onClick={() => setFilter(v)}>{l}</button>
                ))}
              </div>
            )}
          </div>
          {shown.length === 0 ? (
            <p className="empty">{isAdmin && filter === 'pending' ? 'Aucune demande en attente.' : 'Aucune demande pour l\'instant.'}</p>
          ) : (
            <ul className="request-list">
              {shown.map((r) => <RequestItem key={r.id} r={r} admin={isAdmin} me={user} />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function RequestForm() {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/requests', { title, note });
      setTitle(''); setNote('');
      notify('Demande envoyée.');
    } catch (err) { notifyError(err); } finally { setBusy(false); }
  }
  return (
    <form className="card request-form" onSubmit={submit}>
      <label>Titre de l'animé
        <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder="ex. Frieren, saison 2" />
      </label>
      <label><span>Précision <span className="muted small">(facultatif)</span></span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Saison, version, pourquoi tu aimerais le voir…" />
      </label>
      <div className="row-actions start">
        <button className="primary" disabled={busy || !title.trim()}>{busy ? <span className="spinner" /> : <Icon name="plus" size={16} />} Envoyer la demande</button>
      </div>
    </form>
  );
}

/** Une demande. `admin` : actions de traitement (ajoutee avec lien vers la serie, refusee, remise en attente, suppression). */
export function RequestItem({ r, admin, me, compact = false }) {
  const [mode, setMode] = useState(null); // null | 'added' | 'refused'
  const mine = r.user_id === me?.id;

  async function remove() {
    if (!(await confirmDialog({ title: `Retirer la demande « ${r.title} » ?`, danger: true, confirmLabel: 'Retirer' }))) return;
    try { await api.del(`/requests/${r.id}`); } catch (err) { notifyError(err); }
  }
  async function reopen() {
    try { await api.put(`/requests/${r.id}`, { status: 'pending' }); } catch (err) { notifyError(err); }
  }

  return (
    <li className={`request-item st-${r.status}`}>
      <div className="request-main">
        <div className="grow">
          <strong className="request-title">{r.title}</strong>
          <span className="muted small">
            {admin && !mine ? `${r.user_name} · ` : ''}{dateLabel(r.created_at)}
          </span>
          {r.note && <p className="request-note">{r.note}</p>}
        </div>
        <span className={`req-status st-${r.status}`}>{STATUS[r.status]}</span>
      </div>

      {(r.reply || r.series_id) && r.status !== 'pending' && (
        <div className="request-reply">
          {r.reply && <p>{r.reply}</p>}
          {r.series_id && <Link to={`/serie/${r.series_id}`} className="small"><Icon name="play" size={14} /> {r.series_title || 'Voir la série'}</Link>}
          {r.handled_by && <span className="muted small">{r.handled_by}{r.handled_at ? ` · ${dateLabel(r.handled_at)}` : ''}</span>}
        </div>
      )}

      {mode && <HandleForm r={r} status={mode} onDone={() => setMode(null)} />}

      {!mode && (
        <div className="row-actions start request-actions">
          {admin && r.status === 'pending' && (
            <>
              <button className="ghost-btn small-btn" onClick={() => setMode('added')}><Icon name="check" size={15} /> Ajoutée</button>
              <button className="ghost-btn small-btn" onClick={() => setMode('refused')}><Icon name="close" size={15} /> Refuser</button>
            </>
          )}
          {admin && r.status !== 'pending' && !compact && <button className="link small" onClick={reopen}>Remettre en attente</button>}
          {(admin || (mine && r.status === 'pending')) && !compact && (
            <button className="icon-btn ghost danger" onClick={remove} aria-label={`Retirer la demande ${r.title}`} title="Retirer"><Icon name="trash" size={15} /></button>
          )}
        </div>
      )}
    </li>
  );
}

function HandleForm({ r, status, onDone }) {
  const { data: series } = useApi(status === 'added' ? '/series' : null);
  const [seriesId, setSeriesId] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put(`/requests/${r.id}`, { status, reply, series_id: seriesId || null });
      notify(status === 'added' ? `« ${r.title} » marquée ajoutée.` : `« ${r.title} » refusée.`);
      onDone();
    } catch (err) { notifyError(err); setBusy(false); }
  }
  return (
    <form className="handle-form" onSubmit={save}>
      {status === 'added' && (
        <label><span>Série correspondante <span className="muted small">(facultatif)</span></span>
          <select value={seriesId} onChange={(e) => setSeriesId(e.target.value)}>
            <option value="">— Aucune —</option>
            {(series || []).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </label>
      )}
      <label><span>Message pour {r.user_name} <span className="muted small">(facultatif)</span></span>
        <input value={reply} onChange={(e) => setReply(e.target.value)} maxLength={500}
          placeholder={status === 'added' ? 'C\'est en ligne !' : 'Pas disponible pour le moment…'} autoFocus />
      </label>
      <div className="row-actions start">
        <button className={status === 'added' ? 'primary' : 'danger-btn'} disabled={busy}>{status === 'added' ? 'Marquer ajoutée' : 'Refuser'}</button>
        <button type="button" className="ghost-btn" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}
