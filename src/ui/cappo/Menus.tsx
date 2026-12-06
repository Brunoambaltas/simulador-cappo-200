import { tr, type MenuItem } from '../../engine/cappo';
import { useApp } from '../../store/store';
import { Title, useLang } from './Common';
import { isLocked, MENUS, selectCfg, selectIn, selectOut } from './flows';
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
  return (
    <button
      className={'s-icon' + (isLocked(`${prefix}:${item.id}`) ? ' locked' : '')}
      aria-label={label}
      data-icon={`${prefix}:${item.id}`}
      {...h}
    >
      <span className="g">{item.icon}</span>
      {label}
    </button>
  );
}

export function Menu({ which, page }: { which: 'in' | 'out' | 'cfg'; page: number }) {
  const lang = useLang();
  const replace = useApp((s) => s.replace);
  const touch = useApp((s) => s.touch);
  const pages = MENUS[which];
  const items = pages[page] as MenuItem[];
  const pick = (id: string) =>
    which === 'in'
      ? selectIn(id as never)
      : which === 'out'
        ? selectOut(id as never)
        : selectCfg(id as never);
  const title =
    which === 'in' ? tr('input', lang) : which === 'out' ? tr('output', lang) : tr('config', lang);
  return (
    <>
      <Title>
        {title} · {page + 1}/{pages.length}
      </Title>
      <div className="s-grid">
        {items.map((it) => (
          <Icon key={it.id} item={it} prefix={which} onPick={() => pick(it.id)} />
        ))}
      </div>
      <div className="s-pager">
        <button
          disabled={page === 0}
          aria-label="Página anterior"
          onClick={() => (touch(), replace({ id: 'menu', which, page: page - 1 }))}
        >
          ◀
        </button>
        {tr('page', lang)} {page + 1}/{pages.length}
        <button
          disabled={page === pages.length - 1}
          aria-label="Próxima página"
          onClick={() => (touch(), replace({ id: 'menu', which, page: page + 1 }))}
        >
          ▶
        </button>
      </div>
    </>
  );
}
