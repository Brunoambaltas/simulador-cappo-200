import { CAPPO_H, CAPPO_IN_Y, CAPPO_OUT_Y, CAPPO_SCREEN, CAPPO_W } from '../../engine/catalog';
import { useApp } from '../../store/store';
import { CappoScreen } from './Screen';

interface Props {
  onDragStart: (e: React.PointerEvent) => void;
  onDragMove: (e: React.PointerEvent) => void;
  onDragEnd: () => void;
}

/** Corpo verde do CAPPO 200 (vista frontal). */
export function CappoBody({ onDragStart, onDragMove, onDragEnd }: Props) {
  const power = useApp((s) => s.cappo.rt.power);
  const battery = useApp((s) => s.cappo.rt.battery);
  const press = useApp((s) => s.power);
  const on = power !== 'off';
  const low = on && battery <= 3.2;
  const drag = {
    onPointerDown: onDragStart,
    onPointerMove: onDragMove,
    onPointerUp: onDragEnd,
    onPointerCancel: onDragEnd,
  };
  return (
    <>
      <div className="cappo-body" {...drag} style={{ cursor: 'move' }} />
      <div className="cappo-brand" style={{ pointerEvents: 'none' }}>
        ECIL <span>CAPPO 200</span>
      </div>
      <div className="cappo-lbl" style={{ left: 205, top: 4 }}>
        SMART PROBE
      </div>
      <div className="cappo-lbl" style={{ left: CAPPO_W - 34, top: 270, writingMode: 'vertical-rl' }}>
        USB-B 9V
      </div>
      <div
        className="cappo-screen-wrap"
        style={{ left: CAPPO_SCREEN.x - 6, top: CAPPO_SCREEN.y - 6 }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <CappoScreen />
      </div>
      <div className="panel-blk" style={{ pointerEvents: 'none' }}>
        <div className="lbl" style={{ top: CAPPO_IN_Y - 480 - 40 }}>
          ENTRADA <small>INPUT · CH1</small>
        </div>
        <div className="lbl" style={{ top: CAPPO_OUT_Y - 480 - 40 }}>
          SAÍDA <small>OUTPUT · CH2</small>
        </div>
        <div className="tag" style={{ top: 6 }}>
          passive loop · mA · active loop
          <br />
          mV/V · 4W
        </div>
        <div className="tag" style={{ top: CAPPO_OUT_Y - 480 - 40 }}>
          <svg width="44" height="12" aria-hidden>
            <path
              d="M0,6 h8 l3,-5 l5,10 l5,-10 l5,10 l5,-10 l3,5 h10"
              stroke="#9c9"
              fill="none"
              strokeWidth="1.5"
            />
          </svg>
          <br />
          Ω/RTD 3→1
        </div>
        {[1, 2, 3, 4].map((n, i) => (
          <div
            key={n}
            style={{
              position: 'absolute',
              left: 96 + i * 56 - 34 - 6 - 2,
              top: 150,
              color: '#ddd',
              fontSize: 10,
              width: 12,
              textAlign: 'center',
            }}
          >
            {n}
          </div>
        ))}
      </div>
      <button
        className="pwr"
        aria-label={on ? 'Desligar CAPPO (ON/OFF)' : 'Ligar CAPPO (ON/OFF)'}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={press}
        data-testid="power"
      >
        ⏻
      </button>
      <span
        className={'led' + (on ? ' on' : '') + (low ? ' blink' : '')}
        aria-label={on ? 'LED ligado' : 'LED apagado'}
      />
      <div className="cappo-lbl" style={{ left: 96, top: CAPPO_H - 30 }}>
        CP1
      </div>
      <div className="cappo-lbl" style={{ left: 252, top: CAPPO_H - 30 }}>
        CP2
      </div>
    </>
  );
}
