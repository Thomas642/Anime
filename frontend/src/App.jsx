import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, onUnauthorized } from './api.js';
import { clearProgress, loadProgress } from './progress.js';
import { setManage } from './manage.js';
import { setViewAsViewer, useViewAs } from './viewas.js';
import { initSettings, useSettings } from './settings.js';
import { interceptLinks } from './transition.js';
import Seasonal, { currentSeason } from './components/Seasonal.jsx';
import UploadTray from './components/UploadTray.jsx';
import AccountMenu from './components/AccountMenu.jsx';
import Logo from './components/Logo.jsx';
import Splash from './components/Splash.jsx';
import { notifyError } from './components/Dialog.jsx';
import Login from './pages/Login.jsx';
import Library from './pages/Library.jsx';
import Series from './pages/Series.jsx';
import Watch from './pages/Watch.jsx';
import Admin from './pages/Admin.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Account from './pages/Account.jsx';
import History from './pages/History.jsx';
import WhoWatching from './pages/WhoWatching.jsx';
import MyList from './pages/MyList.jsx';
import Requests from './pages/Requests.jsx';
import Icon from './components/Icon.jsx';

// « Qui regarde ? » : demande une fois par session de navigateur (onglet), si le compte a plusieurs profils.
const PICKED_KEY = 'anime:profile-picked';
const picked = () => { try { return sessionStorage.getItem(PICKED_KEY) === '1'; } catch { return true; } };
const setPicked = (v) => { try { if (v) sessionStorage.setItem(PICKED_KEY, '1'); else sessionStorage.removeItem(PICKED_KEY); } catch { /* ignore */ } };

export default function App() {
  const [auth, setAuth] = useState(undefined);
  const [error, setError] = useState(null);
  const [choosing, setChoosing] = useState(false);

  const boot = useCallback(async () => {
    try {
      setError(null);
      const status = await api.refresh('/auth/status');
      if (status.authenticated) {
        if (status.user.role !== 'admin') { setManage(false); setViewAsViewer(false); }
        initSettings(status.user.settings);
        await loadProgress();
        setChoosing(status.profiles?.length > 1 && !picked());
      }
      setAuth(status);
    } catch (e) {
      // 429 (limite de requetes d'un proxy) ou serveur indisponible : nouvel essai automatique.
      const wait = e.status === 429 ? Math.min(600, e.retryAfter ?? 30) : 10;
      setError({ message: e.message, rateLimited: e.status === 429, retryAt: Date.now() + wait * 1000 });
    }
  }, []);

  useEffect(() => { boot(); }, [boot]);
  useEffect(() => {
    if (!error) return undefined;
    const t = setTimeout(boot, Math.max(0, error.retryAt - Date.now()));
    return () => clearTimeout(t);
  }, [error, boot]);
  useEffect(() => onUnauthorized(() => { api.clear(); clearProgress(); setAuth((a) => ({ ...a, authenticated: false, user: null })); }), []);

  const pickProfile = useCallback(async (p) => {
    try {
      await api.send('POST', '/me/profile', { id: p.id });
      setPicked(true);
      api.clear();
      clearProgress();
      // L'ecran se ferme apres le rechargement de l'identite (boot) : pas d'affichage avec l'ancien profil.
      await boot();
    } catch (e) {
      notifyError(e);
    }
  }, [boot]);

  const logout = useCallback(async () => {
    setPicked(false);
    await api.post('/auth/logout').catch(() => {});
    api.clear();
    clearProgress();
    setAuth((a) => ({ ...a, authenticated: false, user: null }));
  }, []);

  if (error) return <BootError error={error} onRetry={boot} />;
  if (auth === undefined) return <Splash />;
  if (!auth.authenticated) {
    return <Login configured={auth.configured} onLoggedIn={() => { api.clear(); setAuth(undefined); boot(); }} />;
  }
  if (choosing) {
    return <WhoWatching profiles={auth.profiles} onPick={pickProfile} />;
  }
  return <Shell realUser={auth.user} profiles={auth.profiles || []} onLogout={logout} onSwitchProfile={() => { setPicked(false); setChoosing(true); }} />;
}

function BootError({ error, onRetry }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const seconds = Math.max(0, Math.ceil((error.retryAt - now) / 1000));
  return (
    <div className="center-screen">
      <div className="card boot-error">
        <p className="alert">{error.rateLimited ? 'Trop de requêtes : le proxy devant le site bloque temporairement les accès.' : `Serveur injoignable : ${error.message}`}</p>
        {error.rateLimited && <p className="muted small">Cela arrive après beaucoup de requêtes rapprochées (par exemple l'envoi d'une grosse vidéo). Le site réessaie tout seul.</p>}
        <p className="muted small">Nouvel essai dans {seconds} s.</p>
        <button onClick={onRetry}>Réessayer maintenant</button>
      </div>
    </div>
  );
}

function Shell({ realUser, profiles, onLogout, onSwitchProfile }) {
  // « Voir comme un spectateur » : tout le site prend le role spectateur (l'API aussi, via l'en-tete X-View-As).
  const viewAs = useViewAs() && realUser.role === 'admin';
  const user = viewAs ? { ...realUser, role: 'viewer' } : realUser;
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef(null);
  const prevPath = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const isAdmin = user.role === 'admin';
  const settings = useSettings();
  const season = currentSeason();
  // Decor de saison : jamais pendant la lecture d'un episode, ni sur les pages d'administration (chiffres lisibles).
  const showSeason = settings.seasonal !== false && !location.pathname.startsWith('/regarder') && !location.pathname.startsWith('/admin');
  // Nouvelle page : retour en haut immediat (sinon scroll-behavior: smooth fait defiler toute la page),
  // puis focus clavier et lecteur d'ecran sur le contenu (sauf au premier affichage).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    // Comparaison avec la page precedente (et non un simple drapeau « premier rendu ») : le double appel
    // des effets du mode strict de React ne doit pas voler le focus au chargement.
    const prev = prevPath.current;
    prevPath.current = location.pathname;
    if (prev !== null && prev !== location.pathname) mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);
  // Liens internes : fondu enchaine entre les pages (View Transitions API, si disponible).
  useEffect(() => interceptLinks(navigate), [navigate]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="layout">
      <a href="#contenu" className="skip-link">Aller au contenu</a>
      <header className={`topbar${scrolled ? ' scrolled' : ''}`}>
        <Link to="/" className="brand" aria-label="Accueil"><Logo size={34} /></Link>
        <AccountMenu user={user} realAdmin={realUser.role === 'admin'} profiles={profiles} onLogout={onLogout} onSwitchProfile={onSwitchProfile} />
      </header>
      {viewAs && (
        <div className="viewas-bar" role="status">
          <Icon name="eye" size={16} />
          <span><strong>Vue spectateur</strong> : le site s'affiche comme pour un compte spectateur.</span>
          <button className="ghost-btn small-btn" onClick={() => { setViewAsViewer(false); api.clear(); api.invalidate(); }}>Quitter</button>
        </div>
      )}
      <main id="contenu" tabIndex={-1} ref={mainRef} className="page" key={location.pathname}>
        <Routes>
          <Route path="/" element={<Library user={user} />} />
          <Route path="/serie/:id" element={<Series user={user} />} />
          <Route path="/regarder/:id" element={<Watch user={user} />} />
          <Route path="/compte" element={<Account user={user} />} />
          <Route path="/historique" element={<History />} />
          <Route path="/ma-liste" element={<MyList />} />
          <Route path="/demandes" element={<Requests user={user} />} />
          {isAdmin && <Route path="/admin" element={<Dashboard user={user} />} />}
          {isAdmin && <Route path="/admin/comptes" element={<Admin me={user} />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">
        <Logo size={22} />
        <span>Pour regarder ensemble, en VOSTFR.</span>
      </footer>
      {!location.pathname.startsWith('/regarder') && <BottomNav />}
      {isAdmin && <UploadTray />}
      {showSeason && <Seasonal season={season} />}
    </div>
  );
}

// Barre d'onglets en bas de l'ecran sur telephone (masquee en CSS sur grand ecran et pendant la lecture).
const TABS = [
  ['/', 'home', 'Accueil'],
  ['/ma-liste', 'bookmark', 'Ma liste'],
  ['/demandes', 'inbox', 'Demandes'],
  ['/historique', 'history', 'Historique'],
  ['/compte', 'user', 'Compte'],
];
function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="bottom-nav" aria-label="Navigation principale">
      {TABS.map(([to, icon, label]) => {
        const current = to === '/' ? pathname === '/' || pathname.startsWith('/serie/') : pathname.startsWith(to);
        return (
          <Link key={to} to={to} className={current ? 'on' : ''} aria-current={current ? 'page' : undefined}>
            <Icon name={icon} size={22} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
