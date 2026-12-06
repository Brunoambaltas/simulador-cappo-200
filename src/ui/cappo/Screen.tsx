import { tr, VERSION } from '../../engine/cappo';
import { useApp } from '../../store/store';
import { Dialog, Help, List } from './Common';
import { ConfigPage } from './ConfigPages';
import { Graph } from './Graph';
import { Home } from './Home';
import { AlphaKeypad, NumKeypad } from './Keypads';
import { Menu } from './Menus';

function Boot() {
  const setRt = useApp((s) => s.setRt);
  const push = useApp((s) => s.push);
  const touch = useApp((s) => s.touch);
  return (
    <button
      className="boot"
      aria-label="Tela de abertura: toque para iniciar"
      onClick={() => (touch(), setRt({ power: 'on' }))}
    >
      <div className="logo">ECIL</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: '#4b1f8c' }}>CAPPO 200</div>
      <div style={{ fontSize: 12 }}>Multicalibrador · versão {VERSION}</div>
      <span
        role="button"
        tabIndex={0}
        className="s-btn"
        style={{ display: 'inline-grid', placeItems: 'center', minWidth: 80 }}
        onClick={(e) => {
          e.stopPropagation();
          touch();
          setRt({ power: 'on' });
          push({ id: 'intro' });
        }}
      >
        Info
      </span>
      <div style={{ fontSize: 11, opacity: 0.7, marginTop: 20 }}>toque para continuar</div>
    </button>
  );
}

function Intro() {
  const pop = useApp((s) => s.pop);
  return (
    <div
      className="msg"
      style={{ color: '#222', fontWeight: 400, fontSize: 13, textAlign: 'left', alignItems: 'stretch' }}
    >
      <b style={{ color: '#4b1f8c', fontSize: 16 }}>CAPPO 200 — introdução</b>
      <p style={{ margin: 0 }}>Dois canais isolados:</p>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        <li>ENTRADA (canal 1): mede TC, RTD, mA, V, Ω, frequência, pulso, pressão e probe.</li>
        <li>SAÍDA (canal 2): gera/simula TC, RTD, mA, V, Ω, frequência e pulso, ou vira 2ª entrada.</li>
      </ul>
      <p style={{ margin: 0 }}>Mantenha um ícone pressionado por 1,5 s para ver a ajuda dele.</p>
      <button className="s-btn" style={{ minHeight: 40 }} onClick={pop}>
        OK
      </button>
    </div>
  );
}

export function CappoScreen() {
  const power = useApp((s) => s.cappo.rt.power);
  const dimmed = useApp((s) => s.cappo.rt.dimmed);
  const bright = useApp((s) => s.cappo.config.brightness);
  const lang = useApp((s) => s.cappo.config.lang);
  const nav = useApp((s) => s.nav);
  const msg = useApp((s) => s.message);
  const touch = useApp((s) => s.touch);
  const top = nav[nav.length - 1];

  if (power === 'off')
    return (
      <div className="scr off" aria-label="Tela desligada" data-testid="cappo-screen" data-screen="off" />
    );
  if (power === 'boot')
    return (
      <div className="scr" data-testid="cappo-screen" data-screen="boot">
        <Boot />
      </div>
    );
  if (power === 'shutdown')
    return (
      <div className="scr" data-testid="cappo-screen" data-screen="shutdown">
        <div className="msg">
          <div>{tr('shutdown1', lang)}</div>
          <div>{tr('shutdown2', lang)}</div>
        </div>
      </div>
    );

  let body: React.ReactNode;
  switch (top.id) {
    case 'home':
      body = <Home />;
      break;
    case 'intro':
      body = <Intro />;
      break;
    case 'menu':
      body = <Menu which={top.which} page={top.page} />;
      break;
    case 'dialog':
      body = <Dialog question={top.question} options={top.options} pick={top.pick} />;
      break;
    case 'list':
      body = <List title={top.title} items={top.items} pick={top.pick} />;
      break;
    case 'keypad':
      body = <NumKeypad key={nav.length} {...top} />;
      break;
    case 'alpha':
      body = <AlphaKeypad key={nav.length} {...top} />;
      break;
    case 'cfg':
      body = <ConfigPage page={top.page} />;
      break;
    case 'help':
      body = <Help title={top.title} text={top.text} />;
      break;
    case 'graph':
      body = <Graph />;
      break;
    case 'message':
      body = (
        <div className="msg" onClick={() => useApp.getState().pop()}>
          {top.text}
          {top.sub && <small>{top.sub}</small>}
        </div>
      );
      break;
  }
  return (
    <div
      className={'scr' + (dimmed ? ' dim' : '')}
      style={{ filter: `brightness(${0.55 + (bright / 100) * 0.45})` }}
      data-testid="cappo-screen"
      data-screen={top.id}
      onPointerDownCapture={() => dimmed && touch()}
    >
      {body}
      {msg && (
        <div className="toast-scr" role="status">
          {msg.text}
        </div>
      )}
    </div>
  );
}
