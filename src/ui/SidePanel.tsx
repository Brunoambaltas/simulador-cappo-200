import { SPECS, type DeviceSpec } from '../engine/catalog';
import { SCENARIOS, type Scenario } from '../engine/scenarios';
import { searchDevices, searchScenarios } from '../engine/search';
import { toggleFavorite, useFavorites } from './favorites';
import { checkForUpdate, manualInApp, manualUrl, versionLabel, type UpdateResult } from '../remote';
import type { DeviceType } from '../engine/types';
import { isNarrow, useApp } from '../store/store';
import { useState } from 'react';

const CATS: DeviceSpec['category'][] = [
  'Sensores',
  'Transmissores e campo',
  'Pressão',
  'Fontes e acessórios',
];

function EquipButton({ type }: { type: DeviceType }) {
  const add = useApp((s) => s.addDevice);
  const favs = useFavorites('equip');
  const fav = favs.includes(type);
  const spec = SPECS[type];
  return (
    <div className="equip-row">
      <button className="equip-btn" onClick={() => add(type)} aria-label={`Adicionar ${spec.name}`}>
        <div>
          <b>{spec.name}</b>
          <span>{spec.description}</span>
        </div>
        <span className="plus" aria-hidden>
          +
        </span>
      </button>
      <button
        className={'fav' + (fav ? ' on' : '')}
        aria-pressed={fav}
        aria-label={fav ? `Tirar ${spec.name} dos favoritos` : `Marcar ${spec.name} como favorito`}
        title={fav ? 'Tirar dos favoritos' : 'Marcar como favorito'}
        onClick={() => toggleFavorite(type, 'equip')}
      >
        {fav ? '★' : '☆'}
      </button>
    </div>
  );
}

function Equip() {
  const favs = useFavorites('equip').filter((t) => t in SPECS) as DeviceType[];
  return (
    <div>
      {favs.length > 0 ? (
        <section className="fav-list">
          <h2>★ Meus favoritos ({favs.length})</h2>
          {favs.map((t) => (
            <EquipButton key={t} type={t} />
          ))}
        </section>
      ) : (
        <p className="fav-tip">
          Toque na estrela <b>☆</b> de um equipamento para guardá-lo em <b>Meus favoritos</b>, no topo desta
          lista.
        </p>
      )}
      {CATS.map((c) => (
        <section key={c}>
          <div className="cat">{c}</div>
          {(Object.values(SPECS) as DeviceSpec[])
            .filter((s) => s.category === c)
            .map((s) => (
              <EquipButton key={s.type} type={s.type as DeviceType} />
            ))}
        </section>
      ))}
    </div>
  );
}

/* ── Meu kit: o que o técnico tem em mãos → testes possíveis ── */
const KIT_KEY = 'simulador-cappo-200:kit';
const loadKit = (): DeviceType[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KIT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((t) => t in SPECS) : [];
  } catch {
    return [];
  }
};
/** Testes possíveis com cada equipamento (além dos cenários guiados). */
const TIPS: Partial<Record<DeviceType, string[]>> = {
  tc: [
    'Medir temperatura: Entrada › Termopar (Rj INTERNA).',
    'Comparar com padrão (Probe ou Smart Probe) no mesmo forno.',
  ],
  rtd: [
    'Medir Pt100 a 2, 3 ou 4 fios: Entrada › Termorresistência.',
    'Usar como Probe Pt100 (4 fios) com coeficientes do certificado.',
  ],
  refProbe: [
    'Padrão de temperatura: Entrada › Probe › PROBE 1/2/3 (Pt100 4 fios, TC R ou S).',
    'Teste rápido dos coeficientes: Config › Probe › TESTE.',
  ],
  smartProbe: [
    'Referência pela Smart Probe: Entrada › PROBE AUX ou Saída › PROBE AUX (2ª entrada, Δ e gráfico).',
  ],
  decade: [
    'Verificar a Entrada Ω/RTD do CAPPO.',
    'Simular Pt100 para um indicador ou transmissor (alternativa à Saída do CAPPO).',
  ],
  oven: ['Gerar a temperatura para sensores reais (termopar, Pt100, padrão).'],
  txTemp: ['Calibrar: Saída simula TC/Pt100 e a Entrada lê 4–20 mA (PASSIVO).'],
  txPress: ['Calibrar com bomba + módulo CP: Entrada mA, Saída › Pressão (2ª entrada).'],
  indicator: ['Aferir: Saída do CAPPO simula TC ou Pt100 (entre 3 e 1) e você compara o display.'],
  valve: ['Comandar e verificar curso: Saída › Corrente 4–20 mA (PASSIVO).'],
  ipConv: ['Aferir I/P: Saída mA + módulo CP 2 bar lendo a pressão (3–15 psi).'],
  supply24: ['Loop ativo: fonte externa alimenta o transmissor e o CAPPO mede em mA ATIVO.'],
  turbine: ['Medir frequência/vazão: Entrada › Frequência ou Contagem de pulsos.'],
  pump: ['Gerar pressão para manômetro, transmissor, pressostato e Leak Test.'],
  cpModule: ['Padrão de pressão: Entrada › Pressão (ZERO antes de medir).', 'Leak Test de estanqueidade.'],
  gauge: ['Calibrar manômetro: bomba + módulo CP; anote padrão × indicação subindo e descendo.'],
  pswitch: ['Ponto de atuação e histerese: Entrada › Pressão + Saída › Switch Teste.'],
  dmm: ['Aferir multímetro: Saída do CAPPO gera V (bornes 2-3) ou mA em série (bornes 1-2).'],
  charger: ['Carregar a bateria e trabalhar ligado à rede (ícone “P”).'],
};

function Kit() {
  const [kit, setKit] = useState<DeviceType[]>(loadKit);
  const load = useApp((s) => s.loadScenario);
  const setPanel = useApp((s) => s.setPanel);
  const toggle = (t: DeviceType) => {
    const next = kit.includes(t) ? kit.filter((x) => x !== t) : [...kit, t];
    setKit(next);
    try {
      localStorage.setItem(KIT_KEY, JSON.stringify(next));
    } catch {
      /* ignora */
    }
  };
  const ranked = SCENARIOS.map((sc) => ({ sc, missing: sc.needs.filter((n) => !kit.includes(n)) }));
  const can = ranked.filter((r) => r.missing.length === 0);
  const near = ranked.filter(
    (r) => r.missing.length > 0 && r.missing.length <= 2 && r.sc.needs.some((n) => kit.includes(n)),
  );
  const name = (t: DeviceType) => SPECS[t].name;
  return (
    <div className="kit">
      <p className="kit-intro">
        Marque o que você tem em mãos além do <b>CAPPO 200</b> e dos cabos/jumpers. O simulador mostra os
        testes que você consegue fazer e monta a bancada para treinar.
      </p>
      {CATS.map((c) => (
        <fieldset key={c}>
          <legend>{c}</legend>
          {(Object.values(SPECS) as DeviceSpec[])
            .filter((s) => s.category === c)
            .map((s) => (
              <label key={s.type} className="kit-item">
                <input
                  type="checkbox"
                  checked={kit.includes(s.type as DeviceType)}
                  onChange={() => toggle(s.type as DeviceType)}
                />
                {s.name}
              </label>
            ))}
        </fieldset>
      ))}
      <div className="kit-actions">
        <button onClick={() => (setKit([]), localStorage.removeItem(KIT_KEY))}>Limpar seleção</button>
      </div>
      <h2>✓ Você pode fazer ({can.length})</h2>
      {can.map(({ sc }) => (
        <article key={sc.id} className="scen kit-scen">
          <h3>{sc.title}</h3>
          <p>{sc.summary}</p>
          <p className="kit-need">
            Usa: {sc.needs.length ? sc.needs.map(name).join(' · ') : 'só o CAPPO e 2 jumpers'}
          </p>
          <div className="btns">
            <button className="primary" onClick={() => (load(sc.id, 'full'), setPanel('scen'))}>
              Treinar no simulador
            </button>
          </div>
        </article>
      ))}
      {kit.length > 0 && (
        <>
          <h2>Outros testes com o seu kit</h2>
          <ul className="kit-tips">
            {kit.flatMap((t) =>
              (TIPS[t] ?? []).map((tip, i) => (
                <li key={t + i}>
                  <b>{SPECS[t].short}:</b> {tip}
                </li>
              )),
            )}
          </ul>
        </>
      )}
      {near.length > 0 && (
        <>
          <h2>Falta pouco</h2>
          {near.map(({ sc, missing }) => (
            <article key={sc.id} className="scen kit-scen near">
              <h3>{sc.title}</h3>
              <p className="kit-need">
                Falta: <b>{missing.map(name).join(' + ')}</b>
              </p>
            </article>
          ))}
        </>
      )}
    </div>
  );
}

function ScenarioCard({
  sc,
  open,
  setOpen,
}: {
  sc: Scenario;
  open: string | null;
  setOpen: (id: string) => void;
}) {
  const load = useApp((s) => s.loadScenario);
  const startGuide = useApp((s) => s.startGuide);
  const active = useApp((s) => s.activeScenario);
  const favs = useFavorites();
  const fav = favs.includes(sc.id);
  return (
    <article className={'scen' + (active === sc.id ? ' active' : '')}>
      <div className="scen-head">
        <h3>{sc.title}</h3>
        <button
          className={'fav' + (fav ? ' on' : '')}
          aria-pressed={fav}
          aria-label={fav ? `Tirar ${sc.title} dos favoritos` : `Marcar ${sc.title} como favorito`}
          title={fav ? 'Tirar dos favoritos' : 'Marcar como favorito'}
          onClick={() => toggleFavorite(sc.id)}
        >
          {fav ? '★' : '☆'}
        </button>
      </div>
      <p>{sc.summary}</p>
      <button className="guide-start" onClick={() => (startGuide(sc.id), setOpen(sc.id))}>
        🧭 Modo guiado <small>passo a passo, com ajuda</small>
      </button>
      <div className="btns">
        <button onClick={() => (load(sc.id, 'equip'), setOpen(sc.id))}>Só equipamentos</button>
        <button onClick={() => (load(sc.id, 'wires'), setOpen(sc.id))}>Montar ligações</button>
        <button className="primary" onClick={() => (load(sc.id, 'full'), setOpen(sc.id))}>
          Ligações + configurar CAPPO
        </button>
      </div>
      <details open={open === sc.id || active === sc.id}>
        <summary style={{ cursor: 'pointer', fontSize: 13, marginTop: 6 }}>Passos</summary>
        <ol>
          {sc.steps.map((st, i) => (
            <li key={i}>{st}</li>
          ))}
        </ol>
      </details>
    </article>
  );
}

function Scen() {
  const [open, setOpen] = useState<string | null>(null);
  const favs = useFavorites();
  const favList = SCENARIOS.filter((sc) => favs.includes(sc.id));
  return (
    <div>
      {favList.length > 0 && (
        <section className="fav-list">
          <h2>★ Meus favoritos ({favList.length})</h2>
          {favList.map((sc) => (
            <ScenarioCard key={sc.id} sc={sc} open={open} setOpen={setOpen} />
          ))}
          <h2>Todos os cenários</h2>
        </section>
      )}
      {favList.length === 0 && (
        <p className="fav-tip">
          Toque na estrela <b>☆</b> de um cenário para guardá-lo em <b>Meus favoritos</b>, no topo desta
          lista.
        </p>
      )}
      {SCENARIOS.map((sc) => (
        <ScenarioCard key={sc.id} sc={sc} open={open} setOpen={setOpen} />
      ))}
    </div>
  );
}

const EXAMPLES = ['calibrar transmissor pt100 3 fios', 'termopar no forno', 'manômetro', 'válvula 4-20 mA'];

function SearchResults({ q, setQ }: { q: string; setQ: (q: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const scen = searchScenarios(q);
  const devs = searchDevices(q);
  return (
    <div className="search-results" aria-live="polite">
      {scen.length > 0 && <h2>Cenários ({scen.length})</h2>}
      {scen.map(({ item }) => (
        <ScenarioCard key={item.id} sc={item} open={open} setOpen={setOpen} />
      ))}
      {devs.length > 0 && <h2>Equipamentos</h2>}
      {devs.map(({ item: t }) => (
        <EquipButton key={t} type={t} />
      ))}
      {!scen.length && !devs.length && (
        <div className="search-empty">
          <p>
            Nada encontrado para “<b>{q}</b>”. Tente com outras palavras, por exemplo:
          </p>
          <div className="chips">
            {EXAMPLES.map((e) => (
              <button key={e} onClick={() => setQ(e)}>
                {e}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Help() {
  return (
    <div className="help">
      <ManualLink />
      <h2>Ligar o CAPPO</h2>
      <p>
        Toque no botão ON/OFF (embaixo, à esquerda, com LED). Na tela de abertura, toque em qualquer lugar.
      </p>
      <h2>Fazer ligações</h2>
      <ul>
        <li>
          Toque em um borne e depois em outro: o cabo aparece. Uma linha tracejada mostra o cabo em andamento.
        </li>
        <li>
          Toque num cabo para selecionar e use <b>Remover cabo</b> (ou a tecla Delete).
        </li>
        <li>
          Mangueiras ligam tomadas de pressão; plugues só encaixam no conector certo do CAPPO (CP1/CP2, Smart
          Probe, USB).
        </li>
      </ul>
      <h2>Bancada</h2>
      <ul>
        <li>Arraste o fundo para mover; roda do mouse ou pinça para zoom; botões + / − / ⤢ (enquadrar).</li>
        <li>
          <b>TELA</b> centraliza a tela do CAPPO.
        </li>
        <li>Arraste um equipamento pela barra escura do título.</li>
      </ul>
      <h2>Tela do CAPPO</h2>
      <ul>
        <li>
          Rodapé: <b>Entrada · Saída · Config</b>. Toque na caixa da Saída para digitar o valor.
        </li>
        <li>Mantenha qualquer ícone pressionado por 1,5 s para abrir a ajuda dele; ⌂ volta.</li>
        <li>Entrar em um menu interrompe rampa, leak test e contagens, como no aparelho.</li>
        <li>
          Senha de demonstração da Proteção: <b>1234</b>.
        </li>
      </ul>
      <h2>Assistente de ligação</h2>
      <p>
        Mostra em tempo real o que está certo (✓), informações (i), avisos (!) e erros (!). O botão <b>ver</b>{' '}
        faz piscar os bornes corretos. Ligação errada abre um alerta com o jeito de corrigir.
      </p>
      <h2>Novidades desta versão</h2>
      <ul>
        <li>
          <b>Modo guiado</b> (opcional): em cada cenário, toque em <b>🧭 Modo guiado</b>. O simulador mostra
          um passo por vez, pisca os bornes certos e avança sozinho quando você acerta. Travou? Toque em{' '}
          <b>Me mostra</b>.
        </li>
        <li>
          <b>Favoritos nos equipamentos</b>: toque na <b>☆</b> ao lado do equipamento e ele aparece no topo da
          lista.
        </li>
        <li>
          <b>Busca</b> no topo do painel: digite o que quer fazer (ex.: “calibrar transmissor Pt100”) e veja
          os cenários e equipamentos. Toque na <b>☆</b> para guardar o cenário em <b>Meus favoritos</b>.
        </li>
        <li>
          Pt100 em curto (fios A e B no mesmo borne): o indicador mostra <b>CURTO</b> e o transmissor vai a{' '}
          <b>3,6 mA</b>, como um instrumento real.
        </li>
        <li>
          <b>Pt100 a 3 fios</b> também no transmissor (cenário 23). A 3 fios, os dois vermelhos vão juntos no
          borne 3 da SAÍDA e o branco no borne 1.
        </li>
        <li>
          <b>Baixar manual do CAPPO 200</b> (PDF) no topo de Como usar.
        </li>
        <li>
          <b>Aviso de nova versão</b> ao abrir, com “Atualizar agora” ou “Mais tarde”; e o botão{' '}
          <b>Verificar atualização</b> (final desta página) com a data e hora (Brasília) da última
          atualização.
        </li>
        <li>
          <b>Meu kit</b>: marque os equipamentos que você tem e veja os testes possíveis.
        </li>
        <li>
          <b>Probe 1/2/3</b> como no manual: Pt100 IEC sempre a 4 fios (bornes 1-2 e 3-4) ou termopar R/S (+
          no 2, − no 3), com coeficientes A, B, C e R0 do certificado. <b>PROBE AUX</b> = Smart Probe no topo.
        </li>
        <li>Novos equipamentos: manômetro, multímetro, conversor I/P e sensor padrão calibrado.</li>
        <li>Pt100 a 2 fios (manual): sensor entre os bornes 2 e 3, jumper 1-2 e Entrada em 3 FIOS.</li>
      </ul>
      <h2>Norma dos sensores</h2>
      <p>
        Termopares ANSI MC96.1: o negativo é sempre <b style={{ color: '#d32020' }}>vermelho</b> (R e S: +
        preto, capa verde). RTD ASTM E1137 (α 0,00385): vermelhos = lado A, brancos = lado B. No CAPPO use a
        curva Pt100 IEC (mesma α).
      </p>
      <p className="disclaimer">{versionLabel()}</p>
      <UpdateButton />
      <p className="disclaimer">
        Simulador didático baseado no manual do CAPPO 200; não substitui o manual nem a calibração real.
      </p>
    </div>
  );
}

export function SidePanel() {
  const panel = useApp((s) => s.panel);
  const setPanel = useApp((s) => s.setPanel);
  const drawer = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  const setSideHidden = useApp((s) => s.setSideHidden);
  const [q, setQ] = useState('');
  return (
    <aside className={'side' + (drawer ? ' open' : '')} aria-label="Painel lateral">
      <div className="tabs" role="tablist">
        {(
          [
            ['equip', 'Equipamentos'],
            ['kit', 'Meu kit'],
            ['scen', 'Cenários'],
            ['help', 'Como usar'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={!q.trim() && panel === id}
            onClick={() => (setQ(''), setPanel(id))}
          >
            {label}
          </button>
        ))}
        <button
          className="side-hide"
          aria-label="Ocultar painel"
          title="Ocultar painel"
          onClick={() => (isNarrow() ? setDrawer(false) : setSideHidden(true))}
        >
          «
        </button>
      </div>
      <div className="search-box" role="search">
        <span aria-hidden="true">🔍</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="O que você quer fazer? Ex.: calibrar transmissor Pt100"
          aria-label="Buscar o que você quer fazer"
        />
        {q && (
          <button aria-label="Limpar busca" onClick={() => setQ('')}>
            ✕
          </button>
        )}
      </div>
      <div className="side-body">
        {q.trim() ? (
          <SearchResults q={q} setQ={setQ} />
        ) : (
          <>
            {panel === 'equip' && <Equip />}
            {panel === 'kit' && <Kit />}
            {panel === 'scen' && <Scen />}
            {panel === 'help' && <Help />}
          </>
        )}
      </div>
    </aside>
  );
}

function UpdateButton() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<UpdateResult | null>(null);
  return (
    <div className="update-box">
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setRes(null);
          const r = await checkForUpdate();
          setRes(r);
          setBusy(false);
        }}
      >
        {busy && !res ? 'Verificando…' : 'Verificar atualização'}
      </button>
      {res && (
        <p className={`update-msg ${res.kind}`} role="status">
          {res.msg}
        </p>
      )}
    </div>
  );
}

function ManualLink() {
  const inApp = manualInApp();
  const url = manualUrl();
  const [tapped, setTapped] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <a
        className="manual-dl"
        href={url}
        {...(inApp ? {} : { target: '_blank', rel: 'noreferrer', download: 'Manual_CAPPO_200.pdf' })}
        onClick={(e) => {
          if (!inApp) return;
          // no app: navegar para fora do site faz o Android abrir o navegador, que baixa o PDF
          e.preventDefault();
          setTapped(true);
          window.location.href = url;
        }}
      >
        <span aria-hidden="true">⬇</span>
        <span>
          <b>Baixar manual do CAPPO 200</b>
          <small>PDF, 7 MB · precisa de internet</small>
        </span>
      </a>
      {inApp && tapped && (
        <div className="manual-hint" role="status">
          O download é feito pelo navegador do celular: veja a notificação ou a pasta <b>Downloads</b>. Se
          nada abrir, copie o link e cole no navegador.
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
              } catch {
                window.prompt('Copie o link do manual:', url);
              }
            }}
          >
            {copied ? 'Link copiado ✓' : 'Copiar link do manual'}
          </button>
        </div>
      )}
    </>
  );
}
