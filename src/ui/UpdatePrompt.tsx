import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  applyUpdate,
  getPendingUpdate,
  postponeUpdate,
  subscribeUpdate,
  versionLabel,
  watchForUpdates,
} from '../remote';

/** Aviso de nova versão: aparece sozinho na tela inicial, com "Atualizar agora" e "Mais tarde". */
export function UpdatePrompt() {
  const p = useSyncExternalStore(subscribeUpdate, getPendingUpdate);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => watchForUpdates(), []);
  useEffect(() => {
    if (p) ref.current?.focus();
  }, [p]);
  if (!p) return null;
  return (
    <div className="modal-bg" role="presentation" onKeyDown={(e) => e.key === 'Escape' && postponeUpdate()}>
      <div
        className="modal update"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ut"
        aria-describedby="ud"
      >
        <header id="ut">⟳ Nova versão disponível</header>
        <div className="bd" id="ud">
          <div>
            Versão de <b>{p.when}</b>.
          </div>
          <div className="small">Aberta agora: {versionLabel()}.</div>
          {p.file && (
            <div className="fixbox">
              Este arquivo HTML não se atualiza sozinho: “Atualizar agora” abre o site com a versão nova.
            </div>
          )}
        </div>
        <footer>
          <button className="primary" ref={ref} onClick={applyUpdate}>
            Atualizar agora
          </button>
          <button onClick={postponeUpdate}>Mais tarde</button>
        </footer>
      </div>
    </div>
  );
}
