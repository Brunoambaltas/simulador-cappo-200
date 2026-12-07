import ecilLogo from '../assets/ecil-logo.png';
import { useEffect, useState } from 'react';
import { isNarrow, useApp } from '../store/store';

/** Acompanha se a tela é estreita (gaveta) ou larga (painel fixo). */
export function useNarrow() {
  const [n, setN] = useState(isNarrow);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 820px)');
    const f = () => setN(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return n;
}

export function TopBar() {
  const clearWires = useApp((s) => s.clearWires);
  const resetAll = useApp((s) => s.resetAll);
  const drawer = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  const sideHidden = useApp((s) => s.sideHidden);
  const setSideHidden = useApp((s) => s.setSideHidden);
  const narrow = useNarrow();
  const open = narrow ? drawer : !sideHidden;
  return (
    <header className="topbar">
      <button
        className="tb-btn burger"
        aria-label={narrow || sideHidden ? 'Abrir painel' : 'Ocultar painel'}
        title={open ? 'Ocultar painel' : 'Mostrar painel'}
        aria-expanded={open}
        onClick={() => (narrow ? setDrawer(!drawer) : setSideHidden(!sideHidden))}
      >
        ☰
      </button>
      <img className="tb-logo" src={ecilLogo} alt="ECIL" draggable={false} />
      <h1>
        Simulador CAPPO 200 <small>· multicalibrador</small>
      </h1>
      <div className="sp" />
      <button className="tb-btn txt-hide" aria-label="Soltar cabos" onClick={clearWires}>
        ✂<span> Soltar cabos</span>
      </button>
      <button
        className="tb-btn txt-hide"
        aria-label="Recomeçar"
        onClick={() => {
          if (confirm('Recomeçar do zero? A bancada e as configurações do CAPPO voltam ao padrão.'))
            resetAll();
        }}
      >
        ↺<span> Recomeçar</span>
      </button>
    </header>
  );
}
