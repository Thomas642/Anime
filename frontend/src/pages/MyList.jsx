import { Link } from 'react-router-dom';
import { useApi } from '../hooks.js';
import { PosterCard } from './Library.jsx';

/** Ma liste : les series mises de cote avec le marque-page (page dediee, accessible depuis la barre d'onglets). */
export default function MyList() {
  const { data: series, error } = useApi('/series');
  const list = (series || []).filter((s) => s.in_list);
  return (
    <div className="mylist-page">
      <header className="page-head dash-head">
        <div>
          <span className="eyebrow">Ma liste</span>
          <h1>À regarder</h1>
        </div>
      </header>
      {error && <p className="alert">{error.message}</p>}
      {!series && !error && <div className="poster-grid" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="sk-block" style={{ aspectRatio: '2 / 3', borderRadius: 12 }} />)}</div>}
      {series && list.length === 0 && (
        <p className="empty">Ta liste est vide. Sur la page d'une série, le bouton « Ma liste » la met de côté ici. <Link to="/">Parcourir les séries</Link></p>
      )}
      {list.length > 0 && (
        <ul className="poster-grid">
          {list.map((s, i) => <li key={s.id} style={{ '--i': i }}><PosterCard s={s} /></li>)}
        </ul>
      )}
    </div>
  );
}
