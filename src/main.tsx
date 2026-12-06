import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service worker só no site publicado (http/https), nunca no HTML único aberto por duplo clique.
if (
  !__SINGLE__ &&
  'serviceWorker' in navigator &&
  location.protocol.startsWith('http') &&
  import.meta.env.PROD
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
