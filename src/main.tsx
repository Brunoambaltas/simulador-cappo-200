import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service worker só no site publicado (http/https): nunca no HTML único aberto por duplo clique
// nem no app Android (Capacitor), que já traz os arquivos e não deve servir versão antiga do cache.
const nativeApp = 'Capacitor' in window;
if (
  !__SINGLE__ &&
  !nativeApp &&
  'serviceWorker' in navigator &&
  location.protocol.startsWith('http') &&
  import.meta.env.PROD
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
