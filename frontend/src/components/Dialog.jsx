// Boites de dialogue et messages au style du site, a la place de window.confirm / prompt / alert.
// Appel impératif : `if (!(await confirmDialog({ ... }))) return;` — un seul <DialogHost /> monte dans l'application.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Icon from './Icon.jsx';

let current = null;   // { kind: 'confirm' | 'prompt', ...options, resolve }
let notices = [];     // messages temporaires { id, text, error }
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function open(kind, options) {
  return new Promise((resolve) => {
    current?.resolve(kind === 'prompt' ? null : false); // une seule boite a la fois
    current = { kind, ...options, resolve };
    emit();
  });
}

/** Confirmation : resolue a true (confirme) ou false (annule, Echap, clic hors de la boite). */
export const confirmDialog = ({ title, message, confirmLabel = 'Confirmer', danger = false }) =>
  open('confirm', { title, message, confirmLabel, danger });

/** Saisie d'un texte : resolue au texte saisi, ou null si annule. */
export const promptDialog = ({ title, message, label, value = '', placeholder = '', confirmLabel = 'Enregistrer', maxLength = 200 }) =>
  open('prompt', { title, message, label, value, placeholder, confirmLabel, maxLength });

let seq = 0;
/** Message temporaire en bas de l'ecran (5 s ; 8 s pour une erreur). */
export function notify(text, { error = false } = {}) {
  const id = ++seq;
  notices = [...notices, { id, text, error }];
  emit();
  setTimeout(() => { notices = notices.filter((n) => n.id !== id); emit(); }, error ? 8000 : 5000);
}
export const notifyError = (err) => notify(err?.message || String(err), { error: true });

function close(result) {
  const c = current;
  current = null;
  emit();
  c?.resolve(result);
}

export function DialogHost() {
  const dialog = useSyncExternalStore(subscribe, () => current);
  const list = useSyncExternalStore(subscribe, () => notices);
  return (
    <>
      {dialog && <Modal key={dialog.title + dialog.kind} d={dialog} />}
      <div className="notices" role="status" aria-live="polite">
        {list.map((n) => (
          <div key={n.id} className={`notice-toast${n.error ? ' error' : ''}`} role={n.error ? 'alert' : undefined}>
            <Icon name={n.error ? 'alert' : 'check'} size={16} /> <span>{n.text}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Modal({ d }) {
  const ref = useRef(null);
  const [value, setValue] = useState(d.value ?? '');
  // <dialog> natif en mode modal : focus piege, Echap, reste de la page inerte.
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);

  const result = (ok) => (d.kind === 'prompt' ? (ok ? value : null) : ok);
  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => { e.preventDefault(); close(result(false)); }}
      onClick={(e) => { if (e.target === ref.current) close(result(false)); }}
    >
      <form method="dialog" onSubmit={(e) => { e.preventDefault(); close(result(true)); }}>
        <h2 id="dialog-title">{d.danger && <Icon name="alert" size={20} />} {d.title}</h2>
        {d.message && <p className="muted">{d.message}</p>}
        {d.kind === 'prompt' && (
          <label>{d.label}
            <input value={value} onChange={(e) => setValue(e.target.value)} placeholder={d.placeholder} maxLength={d.maxLength} autoFocus />
          </label>
        )}
        <div className="row-actions">
          <button type="button" className="ghost-btn" onClick={() => close(result(false))} autoFocus={d.kind !== 'prompt' && d.danger}>Annuler</button>
          <button type="submit" className={d.danger ? 'danger-btn' : 'primary'} autoFocus={d.kind !== 'prompt' && !d.danger}>{d.confirmLabel}</button>
        </div>
      </form>
    </dialog>
  );
}
