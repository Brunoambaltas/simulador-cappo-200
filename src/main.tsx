import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { goRemoteIfOnline, REMOTE_URL } from './remote';

const root = document.getElementById('root')!;
const render = () =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

// No APK: com internet, abre a versão publicada mais nova; sem internet, usa a cópia embutida.
if (REMOTE_URL && 'Capacitor' in window && location.hostname === 'localhost') {
  root.innerHTML =
    '<p style="font:16px system-ui;color:#3f5f4b;text-align:center;margin-top:40vh">Verificando atualização…</p>';
  goRemoteIfOnline().then((went) => {
    if (!went) {
      root.innerHTML = '';
      render();
    }
  });
} else render();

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
