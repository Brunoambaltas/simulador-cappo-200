import type { ReactNode } from 'react';
import { tr } from '../../engine/cappo';
import { useApp } from '../../store/store';
import { Glyph, TcGlyph } from './Icons';
import { useLongPress } from './useLongPress';

export const useLang = () => useApp((s) => s.cappo.config.lang);

export function Title({
  children,
  back = true,
  onBack,
}: {
  children: ReactNode;
  back?: boolean;
  /** saída com "DESEJA SALVAR AS ALTERAÇÕES?" (manual 6.1, 6.5) */
  onBack?: () => void;
}) {
  const pop = useApp((s) => s.pop);
  const touch = useApp((s) => s.touch);
  const lang = useLang();
  return (
    <div className="s-title">
      {back && (
        <button className="back" aria-label={tr('back', lang)} onClick={() => (touch(), (onBack ?? pop)())}>
          ◀
        </button>
      )}
      {children}
    </div>
  );
}

/** Botão da tela com bipe e ajuda por toque longo. */
export function SBtn({
  children,
  onClick,
  help,
  className = 's-btn',
  label,
  style,
}: {
  children: ReactNode;
  onClick: () => void;
  help?: { title: string; text: string };
  className?: string;
  label?: string;
  style?: React.CSSProperties;
}) {
  const touch = useApp((s) => s.touch);
  const push = useApp((s) => s.push);
  const h = useLongPress(
    () => (touch(), onClick()),
    help ? () => (touch(), push({ id: 'help', ...help })) : undefined,
  );
  return (
    <button className={className} aria-label={label} style={style} {...h}>
      {children}
    </button>
  );
}

export function Dialog({
  question,
  options,
  pick,
}: {
  question?: string;
  options: [string, string];
  pick: (i: 0 | 1) => void;
}) {
  const touch = useApp((s) => s.touch);
  const pop = useApp((s) => s.pop);
  const lang = useLang();
  return (
    <div className="dlg-wrap">
      <div className="dlg" role="dialog" aria-label="CAPPO 200 ?">
        <h2>CAPPO 200</h2>
        <div className="in">
          <div className="q">
            <span className="qm" aria-hidden>
              ?
            </span>
            <span>{question ?? tr('selectOpt', lang)}</span>
          </div>
          <div className="opts">
            {options.map((o, i) => (
              <button key={o} onClick={() => (touch(), pick(i as 0 | 1))}>
                {o}
              </button>
            ))}
          </div>
        </div>
      </div>
      <button className="s-btn" onClick={() => (touch(), pop())}>
        ESC
      </button>
    </div>
  );
}

/** Lista simples ou, com `icons`, grade de ícones (ex.: tipos de termopar) com "Sair". */
export function List({
  title,
  items,
  icons,
  pick,
}: {
  title: string;
  items: string[];
  icons?: string[];
  pick: (i: number) => void;
}) {
  const touch = useApp((s) => s.touch);
  const home = useApp((s) => s.home);
  const lang = useLang();
  if (icons)
    return (
      <>
        <Title>{title}</Title>
        <div className="s-list icons">
          {items.map((it, i) => (
            <button key={it + i} aria-label={it} onClick={() => (touch(), pick(i))}>
              {icons[i].startsWith('tc:') ? <TcGlyph type={icons[i].slice(3)} /> : <Glyph id={icons[i]} />}
              {it}
            </button>
          ))}
          <button aria-label={tr('exit', lang)} onClick={() => (touch(), home())}>
            <Glyph id="exit" />
            {tr('exit', lang)}
          </button>
        </div>
      </>
    );
  return (
    <>
      <Title>{title}</Title>
      <div className="s-list">
        {items.map((it, i) => (
          <button key={it + i} onClick={() => (touch(), pick(i))}>
            {it}
          </button>
        ))}
      </div>
    </>
  );
}

export function Help({ title, text }: { title: string; text: string }) {
  const home = useApp((s) => s.home);
  const touch = useApp((s) => s.touch);
  const lang = useLang();
  return (
    <div className="help">
      <div className="hh">
        <span className="ht">CAPPO 200</span>
        <button className="home" aria-label="Home" onClick={() => (touch(), home())}>
          ⌂
        </button>
      </div>
      <h3>
        {tr('help', lang)}: {title}
      </h3>
      <p>{text}</p>
    </div>
  );
}

/** Linhas de configuração: rótulo à esquerda, valor à direita. */
export interface Row {
  label: string;
  value?: string;
  onTap?: () => void;
}
export function Rows({ rows }: { rows: Row[] }) {
  const touch = useApp((s) => s.touch);
  return (
    <div className="s-list">
      {rows.map((r, i) =>
        r.onTap ? (
          <button key={r.label + i} onClick={() => (touch(), r.onTap!())}>
            {r.label} <span className="v">{r.value}</span>
          </button>
        ) : (
          <div key={r.label + i} className="ro">
            {r.label} <span>{r.value}</span>
          </div>
        ),
      )}
    </div>
  );
}
