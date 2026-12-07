import { SPECS, type DeviceSpec } from '../engine/catalog';
import { SCENARIOS } from '../engine/scenarios';
import type { DeviceType } from '../engine/types';
import { isNarrow, useApp } from '../store/store';
import { useState } from 'react';

const CATS: DeviceSpec['category'][] = [
  'Sensores',
  'Transmissores e campo',
  'Pressão',
  'Fontes e acessórios',
];

function Equip() {
  const add = useApp((s) => s.addDevice);
  return (
    <div>
      {CATS.map((c) => (
        <section key={c}>
          <div className="cat">{c}</div>
          {(Object.values(SPECS) as DeviceSpec[])
            .filter((s) => s.category === c)
            .map((s) => (
              <button
                key={s.type}
                className="equip-btn"
                onClick={() => add(s.type as DeviceType)}
                aria-label={`Adicionar ${s.name}`}
              >
                <div>
                  <b>{s.name}</b>
                  <span>{s.description}</span>
                </div>
                <span className="plus" aria-hidden>
                  +
                </span>
              </button>
            ))}
        </section>
      ))}
    </div>
  );
}

function Scen() {
  const load = useApp((s) => s.loadScenario);
  const active = useApp((s) => s.activeScenario);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      {SCENARIOS.map((sc) => (
        <article key={sc.id} className={'scen' + (active === sc.id ? ' active' : '')}>
          <h3>{sc.title}</h3>
          <p>{sc.summary}</p>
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
      ))}
    </div>
  );
}

function Help() {
  return (
    <div className="help">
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
      <h2>Norma dos sensores</h2>
      <p>
        Termopares ANSI MC96.1: o negativo é sempre <b style={{ color: '#d32020' }}>vermelho</b>. RTD ASTM
        E1137 (α 0,00385): vermelhos = lado A, brancos = lado B. No CAPPO use a curva Pt100 IEC (mesma α).
      </p>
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
  return (
    <aside className={'side' + (drawer ? ' open' : '')} aria-label="Painel lateral">
      <div className="tabs" role="tablist">
        {(
          [
            ['equip', 'Equipamentos'],
            ['scen', 'Cenários'],
            ['help', 'Como usar'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={panel === id} onClick={() => setPanel(id)}>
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
      <div className="side-body">
        {panel === 'equip' && <Equip />}
        {panel === 'scen' && <Scen />}
        {panel === 'help' && <Help />}
      </div>
    </aside>
  );
}
