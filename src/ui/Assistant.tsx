import { useApp } from '../store/store';

const ICON = { ok: '✓', info: 'i', aviso: '!', erro: '!' } as const;

export function Assistant() {
  const diags = useApp((s) => s.diags);
  const open = useApp((s) => s.assistant);
  const setOpen = useApp((s) => s.setAssistant);
  const flash = useApp((s) => s.showFlash);
  const nErr = diags.filter((d) => d.nivel === 'erro').length;
  const nWarn = diags.filter((d) => d.nivel === 'aviso').length;
  return (
    <section className="assist" aria-label="Assistente de ligação" data-testid="assistente">
      <header>
        Assistente de ligação
        <span className="count">
          {nErr > 0 && <span style={{ color: 'var(--erro)' }}>{nErr} erro(s) </span>}
          {nWarn > 0 && <span style={{ color: 'var(--aviso)' }}>{nWarn} aviso(s)</span>}
          {nErr + nWarn === 0 && <span style={{ color: 'var(--ok)' }}>tudo certo</span>}
        </span>
        <button
          aria-label={open ? 'Recolher assistente' : 'Abrir assistente'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? '▾' : '▴'}
        </button>
      </header>
      {open && (
        <ul>
          {diags.map((d) => {
            const refs = d.bornesCorretos.length ? d.bornesCorretos : d.bornesEnvolvidos;
            return (
              <li key={d.id} data-nivel={d.nivel}>
                <span className={'badge ' + d.nivel} aria-label={d.nivel}>
                  {ICON[d.nivel]}
                </span>
                <div>
                  <b>{d.titulo}</b>
                  <p>{d.explicacao}</p>
                  {d.comoCorrigir && <p className="fix">→ {d.comoCorrigir}</p>}
                </div>
                {refs.length > 0 && (
                  <button className="ver" onClick={() => flash(refs)} aria-label={`Ver bornes: ${d.titulo}`}>
                    ver
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
