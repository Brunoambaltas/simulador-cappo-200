import { tr, type MenuItem } from '../../engine/cappo';
import { useApp } from '../../store/store';
import { useLang } from './Common';
import { isLocked, MENUS, selectCfg, selectIn, selectOut } from './flows';
import { Glyph } from './Icons';
import { useLongPress } from './useLongPress';

function Icon({ item, prefix, onPick }: { item: MenuItem; prefix: string; onPick: () => void }) {
  const lang = useLang();
  const touch = useApp((s) => s.touch);
  const push = useApp((s) => s.push);
  useApp((s) => s.cappo.config.protection.locked); // re-render ao mudar bloqueios
  const label = lang === 'PT' ? item.pt : item.en;
  const h = useLongPress(
    () => (touch(), onPick()),
    () => (touch(), push({ id: 'help', title: label, text: item.help })),
  );
  const glyph = prefix === 'cfg' && item.id === 'probe' ? 'probeCfg' : item.id;
  return (
    <button
      className={'s-icon' + (isLocked(`${prefix}:${item.id}`) ? ' locked' : '')}
      aria-label={label}
      data-icon={`${prefix}:${item.id}`}
      {...h}
    >
      <Glyph id={glyph} />
      <span>{label}</span>
    </button>
  );
}

function NavIcon({
  id,
  label,
  aria,
  onClick,
}: {
  id: string;
  label: string;
  aria: string;
  onClick: () => void;
}) {
  const touch = useApp((s) => s.touch);
  return (
    <button className="s-icon nav" aria-label={aria} onClick={() => (touch(), onClick())}>
      <Glyph id={id} />
      <span>{label}</span>
    </button>
  );
}

const cap = (t: string) => t.charAt(0) + t.slice(1).toLowerCase();

/** Menu de ícones (Entrada / Saída / Config), como nas telas do manual. */
export function Menu({ which, page }: { which: 'in' | 'out' | 'cfg'; page: number }) {
  const lang = useLang();
  const replace = useApp((s) => s.replace);
  const home = useApp((s) => s.home);
  const pages = MENUS[which];
  const items = pages[page] as MenuItem[];
  const pick = (id: string) =>
    which === 'in'
      ? selectIn(id as never)
      : which === 'out'
        ? selectOut(id as never)
        : selectCfg(id as never);
  const title = cap(
    which === 'in' ? tr('input', lang) : which === 'out' ? tr('output', lang) : tr('config', lang),
  );
  const last = page === pages.length - 1;
  return (
    <div className="s-menu" data-page={page + 1}>
      <div className="mt">
        {title} {page + 1}/{pages.length}
      </div>
      <div className="s-grid">
        {page > 0 && (
          <NavIcon
            id="prev"
            label={tr('prevP', lang)}
            aria="Página anterior"
            onClick={() => replace({ id: 'menu', which, page: page - 1 })}
          />
        )}
        {items.map((it) => (
          <Icon key={it.id} item={it} prefix={which} onPick={() => pick(it.id)} />
        ))}
        <NavIcon id="exit" label={tr('exit', lang)} aria="Sair" onClick={home} />
        {!last && (
          <NavIcon
            id="next"
            label={tr('nextP', lang)}
            aria="Próxima página"
            onClick={() => replace({ id: 'menu', which, page: page + 1 })}
          />
        )}
      </div>
    </div>
  );
}
