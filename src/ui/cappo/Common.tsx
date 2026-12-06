import type { ReactNode } from 'react';
import { tr } from '../../engine/cappo';
import { useApp } from '../../store/store';
import { useLongPress } from './useLongPress';

export const useLang = () => useApp((s) => s.cappo.config.lang);

export function Title({ children, back = true }: { children: ReactNode; back?: boolean }) {
  const pop = useApp((s) => s.pop);
  const touch = useApp((s) => s.touch);
  const lang = useLang();
  return (
    <div className="s-title">
      {back && (
        <button className="back" aria-label={tr('back', lang)} onClick={() => (touch(), pop())}>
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
  return (
    <div className="dlg" role="dialog" aria-label="CAPPO 200 ?">
      <h2>CAPPO 200 ?</h2>
      {question && <p>{question}</p>}
      <div className="opts">
        {options.map((o, i) => (
          <button key={o} onClick={() => (touch(), pick(i as 0 | 1))}>
            {o}
          </button>
        ))}
      </div>
      <button className="s-btn" onClick={() => (touch(), pop())}>
        ESC
      </button>
    </div>
  );
}

export function List({ title, items, pick }: { title: string; items: string[]; pick: (i: number) => void }) {
  const touch = useApp((s) => s.touch);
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
    <div
      className="msg"
      style={{ color: '#222', fontWeight: 400, fontSize: 14, justifyContent: 'flex-start', paddingTop: 0 }}
    >
      <div className="s-title" style={{ width: 'calc(100% + 20px)', margin: '0 -10px' }}>
        {tr('help', lang)}: {title}
      </div>
      <p style={{ lineHeight: 1.4, textAlign: 'left', flex: 1 }}>{text}</p>
      <button
        className="s-btn"
        style={{ fontSize: 20, minWidth: 80, minHeight: 44 }}
        aria-label="Home"
        onClick={() => (touch(), home())}
      >
        ⌂
      </button>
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
