import ecilLogo from '../assets/ecil-logo.png';
import { useApp } from '../store/store';

export function TopBar() {
  const clearWires = useApp((s) => s.clearWires);
  const resetAll = useApp((s) => s.resetAll);
  const drawer = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  return (
    <header className="topbar">
      <button
        className="tb-btn burger"
        aria-label="Abrir painel"
        aria-expanded={drawer}
        onClick={() => setDrawer(!drawer)}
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
