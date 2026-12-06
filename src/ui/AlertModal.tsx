import { useEffect, useRef } from 'react';
import { useApp } from '../store/store';

export function AlertModal() {
  const m = useApp((s) => s.modal);
  const close = useApp((s) => s.closeModal);
  const undo = useApp((s) => s.undoModal);
  const flash = useApp((s) => s.showFlash);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (m) ref.current?.focus();
  }, [m]);
  if (!m) return null;
  const refs = m.bornesCorretos.length ? m.bornesCorretos : m.bornesEnvolvidos;
  return (
    <div className="modal-bg" role="presentation" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="mt" aria-describedby="md">
        <header id="mt">⚠ {m.titulo}</header>
        <div className="bd" id="md">
          <div>{m.explicacao}</div>
          <div className="fixbox">
            <b>Como corrigir:</b> {m.comoCorrigir}
          </div>
        </div>
        <footer>
          {m.wireId && (
            <button className="primary" ref={ref} onClick={undo}>
              Desfazer esta ligação
            </button>
          )}
          {refs.length > 0 && (
            <button
              onClick={() => {
                flash(refs);
                close();
              }}
            >
              Mostrar bornes corretos
            </button>
          )}
          <button ref={m.wireId ? undefined : ref} onClick={close}>
            Entendi
          </button>
        </footer>
      </div>
    </div>
  );
}
