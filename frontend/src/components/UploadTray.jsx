import { Link } from 'react-router-dom';
import { cancelUpload, clearFinished, retryUpload, useUploads } from '../uploads.js';
import { formatBytes } from '../files.js';
import Icon from './Icon.jsx';

/** « 2,4 Mo/s » */
const formatRate = (r) => `${formatBytes(r)}/s`;
/** « 3 min », « 1 h 05 », « moins d'une minute » */
function formatEta(seconds) {
  if (!Number.isFinite(seconds)) return null;
  if (seconds < 60) return 'moins d\'une minute';
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

const STATE_LABEL = { queued: 'En attente', uploading: 'Envoi', retrying: 'Reprise', done: 'Terminé', error: 'Échec' };

/** Panneau fixe listant les envois en cours, visible sur toutes les pages. */
export default function UploadTray() {
  const jobs = useUploads();
  if (!jobs.length) return null;
  const active = jobs.filter((j) => j.state !== 'done').length;
  // Temps restant total : tout ce qui reste a envoyer, au debit de l'envoi en cours (un seul envoi a la fois).
  const rate = jobs.find((j) => j.state === 'uploading' && j.rate)?.rate;
  const remaining = jobs.filter((j) => j.state !== 'done').reduce((t, j) => t + Math.max(0, j.size - j.sent), 0);
  const totalEta = rate ? formatEta(remaining / rate) : null;

  return (
    <aside className="upload-tray" aria-label="Envois en cours">
      <div className="tray-head">
        <strong>
          {active ? `Envoi de ${active} vidéo${active > 1 ? 's' : ''}` : 'Envois terminés'}
          {totalEta && <span className="tray-eta muted small"> · encore {totalEta}</span>}
        </strong>
        {jobs.some((j) => j.state === 'done') && <button className="link small" onClick={clearFinished}>Effacer les terminés</button>}
      </div>
      <ul>
        {jobs.map((j) => {
          const pct = j.size ? Math.floor((j.sent / j.size) * 100) : 0;
          return (
            <li key={j.episodeId} className={`job ${j.state}`}>
              <div className="job-line">
                <Link to={`/serie/${j.seriesId}`} className="job-name" title={j.name}>{j.name}</Link>
                {j.state === 'error' && <button className="icon-btn ghost" onClick={() => retryUpload(j.episodeId)} aria-label="Réessayer"><Icon name="refresh" size={16} /></button>}
                {j.state !== 'done' && <button className="icon-btn ghost" onClick={() => cancelUpload(j.episodeId)} aria-label="Annuler l'envoi"><Icon name="close" size={16} /></button>}
              </div>
              <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
              <div className="job-meta">
                <span>{STATE_LABEL[j.state]}{j.state !== 'done' ? ` · ${pct} %` : ''}{j.state === 'uploading' && j.rate ? ` · ${formatRate(j.rate)}` : ''}</span>
                <span>{formatBytes(j.sent)} / {formatBytes(j.size)}</span>
              </div>
              {j.error && <div className="job-error">{j.error}</div>}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
