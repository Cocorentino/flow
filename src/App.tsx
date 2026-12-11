import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  LayoutGrid,
  CircleCheck,
  Utensils,
  ShoppingBasket,
  ListTodo,
  Heart,
  Users,
  Settings2,
  Leaf,
  Menu,
  X,
  CloudOff,
  Cloud,
  Check,
  WifiOff,
} from 'lucide-react';
import { useFlow } from './state';
import { Dashboard } from './pages/Dashboard';
import { Habits } from './pages/Habits';
import { Meals } from './pages/Meals';
import { Groceries } from './pages/Groceries';
import { Tasks } from './pages/Tasks';
import { Wellbeing } from './pages/Wellbeing';
import { Family } from './pages/Family';
import { WidgetStudio } from './pages/WidgetStudio';
import { DesktopWidgets } from './pages/DesktopWidgets';
import { WidgetBridge } from './widgets/bridge';
import { Settings } from './pages/Settings';
import { DevicePreview } from './components/DevicePreview';
import { useReminders } from './reminders';
import { useAuth } from './data/auth';
import { PasswordRecovery } from './components/PasswordRecovery';
export type Page =
  'accueil' | 'routines' | 'repas' | 'courses' | 'taches' | 'bienetre' | 'famille' | 'reglages' | 'widgets';
const navigation = [
  { id: 'accueil', label: 'Aujourd’hui', icon: LayoutDashboard },
  { id: 'routines', label: 'Mes routines', icon: CircleCheck },
  { id: 'repas', label: 'Mes repas', icon: Utensils },
  { id: 'courses', label: 'Mes courses', icon: ShoppingBasket },
  { id: 'taches', label: 'Mes tâches', icon: ListTodo },
  { id: 'bienetre', label: 'Pour moi', icon: Heart },
  { id: 'famille', label: 'Famille', icon: Users },
  { id: 'widgets', label: 'Widget Studio', icon: LayoutGrid },
  { id: 'reglages', label: 'Réglages', icon: Settings2 },
] as const;
export default function App() {
  const { recovery } = useAuth();
  const { ready, scope, online, user, pending, conflicts, syncStatus } = useFlow();
  const [page, setPage] = useState<Page>(()=>{const requested=new URLSearchParams(location.search).get('page')||sessionStorage.getItem('flow-page');return navigation.some(n=>n.id===requested)?requested as Page:'accueil';}),
    [menu, setMenu] = useState(false),
    [update, setUpdate] = useState<ServiceWorkerRegistration | null>(null);
  useReminders();
  const go = (p: Page) => {
    setPage(p);
    setMenu(false);
    sessionStorage.setItem('flow-page', p);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  useEffect(() => {
    const fn = (e: Event) => setUpdate((e as CustomEvent<ServiceWorkerRegistration>).detail);
    window.addEventListener('flow-update', fn);
    return () => window.removeEventListener('flow-update', fn);
  }, []);
  if (recovery !== 'none') return <PasswordRecovery />;
  if (new URLSearchParams(location.search).has('device-preview')) return <DevicePreview />;
  if (new URLSearchParams(location.search).get('widget') === 'desktop') return <><WidgetBridge/><DesktopWidgets key={scope}/></>;
  return (
    <div className="app-shell">
      <WidgetBridge/>
      <a href="#main" className="skip-link">
        Aller au contenu
      </a>
      <header className="mobile-header">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            go('accueil');
          }}
        >
          <span className="brand-icon" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            flow<span className="brand-flow">.</span>
          </span>
        </a>
        <button className="icon-button" aria-label="Ouvrir la navigation" onClick={() => setMenu(!menu)}>
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      {menu && <div className="nav-overlay" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            go('accueil');
          }}
        >
          <span className="brand-icon" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            flow<span className="brand-flow">.</span>
          </span>
        </a>
        <p className="brand-tagline">YOUR LIFE. YOUR RHYTHM.</p>
        <p className="nav-label">MON ESPACE</p>
        <nav aria-label="Navigation principale">
          {navigation.map(({ id, label, icon: Icon }, i) => (
            <button
              key={id}
              className={`${page === id ? 'active' : ''} ${i === 5 ? 'nav-divider' : ''}`}
              aria-current={page === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={19} />
              <span>{label}</span>
              {id === 'famille' && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-quote">
            <Leaf size={21} />
            <p>
              Les petits pas font
              <br />
              les belles journées.
            </p>
          </div>
          <button className="profile" onClick={() => go('reglages')}>
            <span className="avatar">{user ? 'C' : 'M'}</span>
            <span>
              <strong>{user ? 'Mon compte' : 'Mon espace local'}</strong>
              <small>{user ? 'Synchronisation activée' : 'Sur cet appareil'}</small>
            </span>
            <Settings2 size={15} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <div className="topbar">
          <span>
            Mon espace <span className="crumb">/ {navigation.find((n) => n.id === page)?.label}</span>
          </span>
          <div className="connection">
            <span className={`status-dot ${!online ? 'offline' : ''}`} />
            {!online
              ? 'Hors ligne'
              : pending
                ? `${pending} en attente`
                : user
                  ? `Cloud · ${syncStatus}`
                  : 'Enregistré sur cet appareil'}
            {user &&
              online &&
              !pending &&
              (syncStatus === 'À jour' ? <Check size={12} /> : <Cloud size={12} />)}
            {conflicts.length > 0 && (
              <button onClick={() => go('reglages')}>{conflicts.length} conflit(s)</button>
            )}
          </div>
        </div>
        {!online && (
          <div className="offline-banner">
            <WifiOff size={15} />
            Hors ligne. Vos modifications sont conservées sur cet appareil.
          </div>
        )}
        {update && (
          <div className="update-banner">
            Une nouvelle version est prête.
            <button
              className="button small"
              onClick={() => {
                update.waiting?.postMessage({ type: 'SKIP_WAITING' });
                setUpdate(null);
              }}
            >
              Mettre à jour
            </button>
          </div>
        )}
        <main id="main" className="main-content" key={scope}>
          {!ready ? (
            <p className="loading">Votre espace se prépare…</p>
          ) : page === 'routines' ? (
            <Habits />
          ) : page === 'repas' ? (
            <Meals />
          ) : page === 'courses' ? (
            <Groceries />
          ) : page === 'taches' ? (
            <Tasks />
          ) : page === 'bienetre' ? (
            <Wellbeing key={scope} />
          ) : page === 'famille' ? (
            <Family />
          ) : page === 'widgets' ? (
            <WidgetStudio key={scope} go={go}/>
          ) : page === 'reglages' ? (
            <Settings />
          ) : (
            <Dashboard go={go} />
          )}
        </main>
        <footer className="app-footer">
          <span>flow.</span>
          <span>Your life. Your rhythm.</span>
          <span>
            v2.0 ·{' '}
            {user ? (
              'Compte connecté'
            ) : (
              <>
                <CloudOff size={12} /> Local
              </>
            )}
          </span>
        </footer>
      </div>
      <nav className="mobile-bottom" aria-label="Navigation mobile">
        {navigation.slice(0, 4).map(({ id, label, icon: Icon }) => (
          <button key={id} className={page === id ? 'active' : ''} onClick={() => go(id)}>
            <Icon size={20} />
            <span>{label.replace('Mes ', '')}</span>
          </button>
        ))}
        <button onClick={() => setMenu(true)}>
          <Menu size={20} />
          <span>Plus</span>
        </button>
      </nav>
    </div>
  );
}
