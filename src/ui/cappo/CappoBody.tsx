import { CAPPO_BORNE_X, CAPPO_H, CAPPO_IN_Y, CAPPO_OUT_Y, CAPPO_SCREEN, CAPPO_W } from '../../engine/catalog';
import { useApp } from '../../store/store';
import { CappoScreen } from './Screen';

interface Props {
  onDragStart: (e: React.PointerEvent) => void;
  onDragMove: (e: React.PointerEvent) => void;
  onDragEnd: () => void;
}

const BODY =
  'M70,6 H290 Q354,6 354,72 L354,248 Q354,292 342,322 L336,600 Q336,640 346,676 L346,742 Q346,794 290,794 H70 Q14,794 14,742 L14,676 Q24,640 24,600 L18,322 Q6,292 6,248 L6,72 Q6,6 70,6 Z';

/** Borne dourado com capa vermelha ou preta (como na foto do manual). */
function Borne({ x, y, red }: { x: number; y: number; red: boolean }) {
  return (
    <g>
      <circle cx={x} cy={y + 2} r={21} fill="#000" opacity={0.45} />
      <circle
        cx={x}
        cy={y}
        r={20}
        fill={red ? 'url(#capRed)' : 'url(#capBlk)'}
        stroke="#000"
        strokeWidth={1.2}
      />
      <circle cx={x} cy={y} r={12.5} fill="url(#gold)" stroke="#7a5a10" strokeWidth={1} />
      <circle cx={x} cy={y} r={5} fill="#5a3f08" />
      <circle cx={x - 4} cy={y - 5} r={3} fill="#fff6c8" opacity={0.8} />
    </g>
  );
}

/** Etiqueta de um canal: "passive loop · mA · active loop · INPUT/OUTPUT", +/−, mV/V, resistor, 4W. */
function ChannelLabel({ y, title, fourWire }: { y: number; title: string; fourWire: boolean }) {
  const [b1, b2, b3, b4] = CAPPO_BORNE_X;
  const top = y - 44;
  const bot = y + 30;
  return (
    <g fill="#fff" fontFamily="Arial, Helvetica, sans-serif" fontSize={10}>
      <text x={b1 - 30} y={top}>
        passive loop
      </text>
      <text x={b2 - 7} y={top}>
        mA
      </text>
      <text x={b3 - 26} y={top}>
        active loop
      </text>
      <text x={b4 - 18} y={top}>
        {title}
      </text>
      {/* colchetes */}
      <path
        d={`M${b1 - 14},${top + 9} v-4 H${b2 + 12} v4 M${b2 + 22},${top + 9} v-4 H${b3 + 14} v4`}
        stroke="#fff"
        fill="none"
        strokeWidth={1}
      />
      <text x={b1 + 8} y={top + 18} fontSize={13} fontWeight={700}>
        + −
      </text>
      <text x={b2 + 26} y={top + 17} fontSize={9} fill="#ddd">
        mV/V
      </text>
      {/* linha inferior com resistor (W) e V */}
      <text x={b1 + 20} y={bot - 2} fontSize={13} fontWeight={700}>
        +
      </text>
      <path
        d={`M${b1 - 8},${bot + 4} H${(b2 + b3) / 2 - 9} M${(b2 + b3) / 2 + 9},${bot + 4} H${b3 + 14}`}
        stroke="#fff"
        strokeWidth={1}
      />
      <path
        d={`M${b3 + 14},${bot + 4} H${b4 + 22}`}
        stroke="#fff"
        strokeWidth={1}
        strokeDasharray={fourWire ? '3 2' : undefined}
      />
      <path
        d={`M${b2 + 12},${y + 10} L${(b2 + b3) / 2},${bot - 6} L${b3 - 12},${y + 10}`}
        stroke="#fff"
        fill="none"
        strokeWidth={1}
      />
      <circle cx={(b2 + b3) / 2} cy={bot + 4} r={8} fill="#2b2b2b" stroke="#fff" strokeWidth={1} />
      <path
        d={`M${(b2 + b3) / 2 - 5},${bot + 4} l1.6,-3 l1.7,6 l1.7,-6 l1.7,6 l1.6,-3`}
        stroke="#fff"
        fill="none"
        strokeWidth={1}
      />
      {/* ponto do Pt100 da junta de referência junto ao borne 3 */}
      <circle cx={b3 - 4} cy={y + 22} r={2.6} fill="#fff" />
      {fourWire && (
        <>
          <text x={b3 + 18} y={bot - 2} fontSize={13} fontWeight={700}>
            −
          </text>
          <text x={b4 + 24} y={bot + 7} fontSize={9}>
            4W
          </text>
        </>
      )}
      {/* números de referência (didático) */}
      {CAPPO_BORNE_X.map((x, i) => (
        <text key={i} x={x + 15} y={y + 22} fontSize={8.5} fill="#9a9a9a">
          {i + 1}
        </text>
      ))}
    </g>
  );
}

/** Corpo do CAPPO 200 — vista frontal conforme "4.1 Layout" do manual. */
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
  const sc = CAPPO_SCREEN;
  const k = sc.w / 300;
  return (
    <>
      <svg
        className="cappo-svg"
        width={CAPPO_W}
        height={CAPPO_H}
        viewBox={`0 0 ${CAPPO_W} ${CAPPO_H}`}
        style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', cursor: 'move' }}
        {...drag}
        aria-hidden
      >
        <defs>
          <linearGradient id="bodyG" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#2f9e2c" />
            <stop offset="0.18" stopColor="#5fd94e" />
            <stop offset="0.5" stopColor="#47c43a" />
            <stop offset="0.85" stopColor="#3cb431" />
            <stop offset="1" stopColor="#2a8f28" />
          </linearGradient>
          <linearGradient id="gloss" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
            <stop offset="0.25" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="capRed" cx="0.4" cy="0.35" r="0.7">
            <stop offset="0" stopColor="#ff5a4a" />
            <stop offset="0.6" stopColor="#c8160f" />
            <stop offset="1" stopColor="#6e0806" />
          </radialGradient>
          <radialGradient id="capBlk" cx="0.4" cy="0.35" r="0.7">
            <stop offset="0" stopColor="#5a5a5a" />
            <stop offset="0.6" stopColor="#1c1c1c" />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          <radialGradient id="gold" cx="0.4" cy="0.35" r="0.75">
            <stop offset="0" stopColor="#fff2a8" />
            <stop offset="0.45" stopColor="#e8b628" />
            <stop offset="1" stopColor="#8a6008" />
          </radialGradient>
          <radialGradient id="metal" cx="0.4" cy="0.35" r="0.8">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.5" stopColor="#c7ccd0" />
            <stop offset="1" stopColor="#6c7378" />
          </radialGradient>
          <pattern id="stripes" width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="4" height="2.6" fill="#fff" />
          </pattern>
        </defs>

        {/* conector da Smart Probe (topo) */}
        <rect x={132} y={-6} width={36} height={16} rx={4} fill="#1d1d1d" stroke="#000" />
        {/* conectores CP (base) e USB (lateral direita) */}
        <rect x={124} y={786} width={32} height={14} rx={3} fill="#1d1d1d" stroke="#000" />
        <rect x={204} y={786} width={32} height={14} rx={3} fill="#1d1d1d" stroke="#000" />
        <rect x={340} y={546} width={14} height={28} rx={3} fill="#1d1d1d" stroke="#000" />

        {/* corpo verde brilhante */}
        <path d={BODY} fill="#1f6e1c" transform="translate(0,4)" opacity={0.5} />
        <path d={BODY} fill="url(#bodyG)" stroke="#1f7a1d" strokeWidth={2} />
        <path d={BODY} fill="url(#gloss)" />
        <path d="M40,280 Q180,268 320,280" stroke="#2c8a27" strokeWidth={2} fill="none" opacity={0.6} />
        <path d="M30,652 Q180,640 330,652" stroke="#2c8a27" strokeWidth={2} fill="none" opacity={0.6} />

        {/* painel dos bornes */}
        <rect x={34} y={44} width={292} height={222} rx={14} fill="#2e2e2e" stroke="#111" strokeWidth={2} />
        <rect x={38} y={48} width={284} height={214} rx={11} fill="none" stroke="#444" />
        <ChannelLabel y={CAPPO_IN_Y} title="INPUT" fourWire />
        <ChannelLabel y={CAPPO_OUT_Y} title="OUTPUT" fourWire={false} />
        {CAPPO_BORNE_X.map((x, i) => (
          <Borne key={`i${i}`} x={x} y={CAPPO_IN_Y} red={i < 2} />
        ))}
        {CAPPO_BORNE_X.map((x, i) => (
          <Borne key={`o${i}`} x={x} y={CAPPO_OUT_Y} red={i < 2} />
        ))}

        {/* moldura do display */}
        <rect
          x={sc.x - 13}
          y={sc.y - 13}
          width={sc.w + 26}
          height={sc.h + 26}
          rx={10}
          fill="#cfd3cf"
          stroke="#8e948e"
        />
        <rect x={sc.x - 3} y={sc.y - 3} width={sc.w + 6} height={sc.h + 6} rx={3} fill="#111" />

        {/* placa CAPPO 200 + botão liga/desliga */}
        <rect x={40} y={664} width={280} height={78} rx={14} fill="#2b2b2b" stroke="#111" strokeWidth={2} />
        <text
          x={64}
          y={699}
          fill="#fff"
          fontFamily="Arial Black, Arial, sans-serif"
          fontWeight={900}
          fontSize={30}
        >
          CAPPO
        </text>
        <text x={64} y={731} fill="#fff" fontFamily="Arial, sans-serif" fontWeight={300} fontSize={30}>
          200
        </text>
        <circle cx={268} cy={703} r={27} fill="#111" />
        <circle cx={268} cy={703} r={24} fill="url(#metal)" stroke="#555" />
        <circle
          className={'pwr-ring' + (on ? ' on' : '') + (low ? ' blink' : '')}
          cx={268}
          cy={703}
          r={15}
          fill="none"
          strokeWidth={4}
        />
        <circle cx={268} cy={703} r={11} fill="url(#metal)" />

        {/* placa ECIL */}
        <rect x={112} y={750} width={136} height={36} rx={9} fill="#2b2b2b" stroke="#111" strokeWidth={2} />
        <text
          x={180}
          y={779}
          textAnchor="middle"
          fill="url(#stripes)"
          fontFamily="Arial Black, Arial, sans-serif"
          fontStyle="italic"
          fontWeight={900}
          fontSize={28}
          letterSpacing={3}
        >
          ECIL
        </text>
      </svg>

      <div
        className="cappo-screen-wrap"
        style={{ left: sc.x, top: sc.y, width: sc.w, height: sc.h }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div style={{ transform: `scale(${k})`, transformOrigin: '0 0', width: 300, height: 400 }}>
          <CappoScreen />
        </div>
      </div>

      <button
        className="pwr-btn"
        style={{ left: 268 - 26, top: 703 - 26 }}
        aria-label={on ? 'Desligar CAPPO (ON/OFF)' : 'Ligar CAPPO (ON/OFF)'}
        title="Botão Liga/Desliga"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={press}
        data-testid="power"
      />
    </>
  );
}
