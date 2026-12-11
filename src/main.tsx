import { StrictMode, Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { Provider } from './state';
import './styles.css';
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="fatal">
        <h1>Une petite pause technique.</h1>
        <p>Vos données locales n’ont pas été effacées.</p>
        <button onClick={() => location.reload()}>Réessayer</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <Provider>
        <App />
      </Provider>
    </Boundary>
  </StrictMode>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let refreshing = false;
  let controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (controlled && !refreshing) {
      refreshing = true;
      location.reload();
    }
    controlled = true;
  });
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => {
        const notify = () => window.dispatchEvent(new CustomEvent('flow-update', { detail: reg }));
        if (reg.waiting) notify();
        reg.addEventListener('updatefound', () => {
          reg.installing?.addEventListener('statechange', () => {
            if (reg.waiting && navigator.serviceWorker.controller) notify();
          });
        });
      })
      .catch(() => {});
  });
}
