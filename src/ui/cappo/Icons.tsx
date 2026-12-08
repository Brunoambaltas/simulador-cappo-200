/** Ícones quadrados coloridos dos menus do CAPPO 200 (desenhos simplificados, inspirados no manual). */
import type { ReactNode } from 'react';

const S = {
  stroke: '#fff',
  strokeWidth: 2,
  fill: 'none',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;
const K = { ...S, stroke: '#111' };

const tcSym = (c = '#fff', dark = false) => {
  const st = dark ? K : { ...S, stroke: c };
  return (
    <>
      <path d="M12,32 V18 L20,8 L28,18 V32" {...st} />
      <circle cx="20" cy="8" r="2" fill={dark ? '#111' : c} />
      <text x="7" y="35" fontSize="10" fill={dark ? '#111' : c} fontWeight="700">
        +
      </text>
      <text x="29" y="35" fontSize="10" fill={dark ? '#111' : c} fontWeight="700">
        −
      </text>
    </>
  );
};
const rtdSym = (st = S) => (
  <>
    <path d="M8,34 V22 M32,34 V22 M8,22 H14 M26,22 H32" {...st} />
    <rect x="14" y="17" width="12" height="9" fill="#fff" stroke={st.stroke} strokeWidth={1.5} />
    <path d="M12,30 L28,10 M24,10 H28 V14" {...st} />
  </>
);
const wave = <path d="M5,27 V13 H10 V27 H15 V13 H20 V27 H25 V13 H30 V27 H35 V13" {...S} strokeWidth={1.6} />;
const pulse = <path d="M6,27 H16 V13 H24 V27 H34" {...S} />;
const ramp = <path d="M6,6 V34 H36 M8,30 L16,30 L22,14 L30,14 L34,24" {...K} strokeWidth={1.8} />;
const scurve = <path d="M8,6 V34 H36 M10,31 C20,31 18,10 32,9" {...S} />;
const gauge = (
  <>
    <path d="M7,28 A14,14 0 1 1 33,28" {...S} />
    <path d="M20,26 L28,15" {...S} />
    <circle cx="20" cy="26" r="2.5" fill="#fff" />
  </>
);
const exitDoor = (
  <>
    <rect x="9" y="6" width="16" height="26" fill="#fff" />
    <path d="M9,6 L19,11 V36 L9,32 Z" fill="#7a2fb8" stroke="#111" strokeWidth="1" />
    <path d="M32,20 V30 H22 M25,27 L22,30 L25,33" {...K} />
  </>
);
const arrow = (dir: 1 | -1) => (
  <g transform={dir < 0 ? 'rotate(180 20 20)' : undefined}>
    <path
      d="M7,20 H31 M24,13 L31,20 L24,27"
      stroke="#f2ec3a"
      strokeWidth="4"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </g>
);
const mem = (up: boolean) => (
  <>
    <path
      d={up ? 'M20,4 L28,14 H23 V22 H17 V14 H12 Z' : 'M20,22 L28,12 H23 V4 H17 V12 H12 Z'}
      fill="#32e03a"
    />
    <text x="20" y="36" fontSize="12" fill="#f2c400" fontWeight="900" textAnchor="middle">
      M
    </text>
  </>
);
const txt = (lines: string[], color = '#111', size = 8) => (
  <>
    {lines.map((l, i) => (
      <text
        key={i}
        x="20"
        y={12 + i * 10}
        fontSize={size}
        fill={color}
        textAnchor="middle"
        fontFamily="monospace"
      >
        {l}
      </text>
    ))}
  </>
);

export /** Ícone COEF do manual: quadrantes A B / C R0, o coeficiente da vez em vermelho. */
const coefG = (on: 'A' | 'B' | 'C' | 'R0') => (
  <>
    {(
      [
        ['A', 3, 3],
        ['B', 20, 3],
        ['C', 3, 20],
        ['R0', 20, 20],
      ] as const
    ).map(([k, x, y]) => (
      <g key={k}>
        <rect x={x} y={y} width="17" height="17" fill={k === on ? '#e81c1c' : '#1438d8'} stroke="#fff" />
        <text x={x + 8.5} y={y + 13} fontSize={k === 'R0' ? 9 : 12} fill="#fff" textAnchor="middle">
          {k}
        </text>
      </g>
    ))}
  </>
);

const GLYPHS: Record<string, { bg: string; g: ReactNode }> = {
  // Entrada / Saída
  tc: { bg: '#e81c1c', g: tcSym() },
  rtd: { bg: '#1438d8', g: rtdSym() },
  ma: {
    bg: '#c8501e',
    g: (
      <>
        <circle cx="20" cy="22" r="11" {...S} />
        <path d="M20,30 V15 M16,19 L20,14 L24,19" {...S} />
        <path d="M7,4 V12 M5,4 H9 M5,12 H9" {...S} strokeWidth={1.5} />
      </>
    ),
  },
  v: {
    bg: '#b8981a',
    g: (
      <>
        <text x="5" y="14" fontSize="11" fill="#fff">
          V
        </text>
        <path d="M20,6 V16 M10,16 H30 M14,21 H26 M20,21 V32" {...S} />
        <text x="27" y="14" fontSize="9" fill="#fff">
          +
        </text>
      </>
    ),
  },
  ohm: { bg: '#20c03a', g: rtdSym() },
  escalaX: { bg: '#e2d61e', g: txt(['a--b', 'x--y', 'c--d'], '#333', 9) },
  pressure: { bg: '#22c8b8', g: gauge },
  probe: { bg: '#e81c1c', g: scurve },
  probeAux: {
    bg: '#e3a225',
    g: (
      <>
        <rect x="10" y="8" width="18" height="26" rx="2" {...K} />
        <rect x="14" y="13" width="10" height="5" {...K} strokeWidth={1.2} />
        <path d="M14,8 V5 H31 V28 H28" {...K} />
      </>
    ),
  },
  leak: {
    bg: '#d6d6d6',
    g: (
      <>
        <rect x="16" y="2" width="8" height="36" fill="#1438d8" />
        <rect x="13" y="16" width="14" height="10" rx="2" fill="#1438d8" />
        <path d="M8,6 L14,12" stroke="#111" strokeWidth="1.5" />
      </>
    ),
  },
  freq: { bg: '#7a30d8', g: wave },
  pulse: { bg: '#1f7a2e', g: pulse },
  store: { bg: '#1438d8', g: mem(false) },
  recall: { bg: '#1438d8', g: mem(true) },
  autoramp: { bg: '#ffffff', g: ramp },
  switch: {
    bg: '#5a1fb8',
    g: <path d="M5,22 H15 L27,14 M27,22 H35 M27,22 m-2,0 a2,2 0 1 0 4,0 a2,2 0 1 0 -4,0" {...S} />,
  },
  // Config
  colors: {
    bg: '#2a2a2a',
    g: (
      <>
        {['#e81c1c', '#f2c400', '#20c03a', '#22c8e8', '#1438d8', '#e81c1c'].map((c, i) => (
          <rect
            key={i}
            x={5 + i * 2.5}
            y={4 + i * 2.5}
            width={30 - i * 5}
            height={32 - i * 5}
            fill="none"
            stroke={c}
            strokeWidth="2"
          />
        ))}
      </>
    ),
  },
  header: {
    bg: '#111',
    g: (
      <>
        <rect x="4" y="3" width="32" height="6" fill="#e81c1c" />
        <rect x="6" y="12" width="28" height="11" rx="2" fill="none" stroke="#3a6cff" />
        <text x="20" y="21" fontSize="8" fill="#3a6cff" textAnchor="middle">
          Ch1
        </text>
        <rect x="6" y="25" width="28" height="11" rx="2" fill="none" stroke="#3a6cff" />
        <text x="20" y="34" fontSize="8" fill="#3a6cff" textAnchor="middle">
          Ch2
        </text>
      </>
    ),
  },
  probeCfg: { bg: '#e81c1c', g: scurve },
  probeN: { bg: '#1438d8', g: scurve },
  pt100: { bg: '#20c03a', g: rtdSym() },
  pType: { bg: '#7a5a20', g: txt(['mV mA', 'V  Tc', 'Pt100'], '#f2ec3a', 8) },
  pTag: { bg: '#1f8a2e', g: txt(['TIC', 'FIC', 'NOME?'], '#f2ec3a', 8) },
  coefA: { bg: '#fff', g: coefG('A') },
  coefB: { bg: '#fff', g: coefG('B') },
  coefC: { bg: '#fff', g: coefG('C') },
  coefR0: { bg: '#fff', g: coefG('R0') },
  pTest: { bg: '#8a2a3a', g: txt(['2+2', '2x2', '=4'], '#f2ec3a', 9) },
  ramp: { bg: '#ffffff', g: ramp },
  unit: { bg: '#7fc8b0', g: txt(['PRESS', '-----', 'TEMP'], '#fff', 8) },
  rj: {
    bg: '#22c8e8',
    g: (
      <>
        <rect x="16" y="4" width="8" height="24" rx="4" fill="#1438d8" />
        <circle cx="20" cy="30" r="7" fill="#1438d8" />
        <path d="M24,9 H28 M24,14 H28 M24,19 H28" stroke="#1438d8" strokeWidth="1.5" />
      </>
    ),
  },
  leakTime: {
    bg: '#c8a82a',
    g: (
      <>
        <path d="M10,4 H30 M10,36 H30 M12,4 C12,18 28,22 28,36 M28,4 C28,18 12,22 12,36" {...S} />
        <path d="M14,34 L20,26 L26,34 Z" fill="#fff" />
      </>
    ),
  },
  batSave: { bg: '#1a3a12', g: <path d="M23,3 L11,22 H19 L15,37 L29,17 H21 Z" fill="#f2ec3a" /> },
  lang: {
    bg: '#8a5ae8',
    g: (
      <>
        <circle cx="20" cy="20" r="14" {...K} />
        <ellipse cx="20" cy="20" rx="6" ry="14" {...K} />
        <path d="M6,20 H34 M9,12 H31 M9,28 H31" {...K} strokeWidth={1.4} />
      </>
    ),
  },
  protection: {
    bg: '#e81c1c',
    g: (
      <>
        <path d="M13,18 V13 A7,7 0 0 1 27,13 V18" stroke="#111" strokeWidth="3.5" fill="none" />
        <rect x="10" y="18" width="20" height="16" rx="2" fill="#111" />
      </>
    ),
  },
  freqOut: { bg: '#7a30d8', g: wave },
  pulseIn: { bg: '#1f7a2e', g: pulse },
  pulseOut: { bg: '#1f7a2e', g: pulse },
  // navegação
  exit: { bg: '#e8761e', g: exitDoor },
  next: { bg: '#4a6a22', g: arrow(1) },
  prev: { bg: '#4a6a22', g: arrow(-1) },
};

/** Cores dos ícones de tipo de termopar (tela 7.1 do manual). */
export const TC_ICON_BG: Record<string, [string, boolean]> = {
  J: ['#2b2f55', false],
  K: ['#f2d81c', true],
  N: ['#f0b020', true],
  E: ['#8a3ad8', false],
  T: ['#1a4fe0', false],
  R: ['#33cc22', true],
  S: ['#33cc22', true],
  B: ['#a8bccf', false],
};

export function Glyph({ id, size = 46 }: { id: string; size?: number }) {
  const gl = GLYPHS[id] ?? { bg: '#555', g: null };
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="glyph">
      <rect x="0.5" y="0.5" width="39" height="39" rx="3" fill={gl.bg} stroke="#ddd" />
      {gl.g}
    </svg>
  );
}

export function TcGlyph({ type, size = 46 }: { type: string; size?: number }) {
  const [bg, dark] = TC_ICON_BG[type] ?? ['#555', false];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="glyph">
      <rect x="0.5" y="0.5" width="39" height="39" rx="3" fill={bg} stroke="#ddd" />
      {tcSym('#fff', dark)}
    </svg>
  );
}

/** Ícones do rodapé da Tela Inicial: chip "CAPPO" com seta e engrenagem. */
export function FootIcon({ kind }: { kind: 'in' | 'out' | 'cfg' }) {
  if (kind === 'cfg')
    return (
      <svg width="46" height="46" viewBox="0 0 40 40" aria-hidden>
        <g fill="#2f6fd8">
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} x="17" y="1" width="6" height="8" rx="1" transform={`rotate(${i * 45} 20 20)`} />
          ))}
          <circle cx="20" cy="20" r="14" />
        </g>
        <circle cx="20" cy="20" r="10" fill="#8a3ab8" />
        <circle cx="20" cy="20" r="7" fill="#c8a0e0" />
        <circle cx="20" cy="20" r="4.5" fill="#2f6fd8" />
        <circle cx="20" cy="20" r="2.5" fill="#d8e83a" />
      </svg>
    );
  const up = kind === 'out';
  return (
    <svg width="46" height="52" viewBox="0 0 40 46" aria-hidden>
      <path
        d={up ? 'M20,1 L29,11 H24 V19 H16 V11 H11 Z' : 'M20,19 L29,9 H24 V1 H16 V9 H11 Z'}
        fill="#3cc84a"
      />
      <rect x="6" y="20" width="28" height="24" rx="2" fill="#a9b860" stroke="#6d7a32" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <circle cx={11 + i * 4} cy="25" r="1.3" fill={i < 2 ? '#111' : '#d01c1c'} />
          <circle cx={11 + i * 4} cy="29" r="1.3" fill={i < 2 ? '#111' : '#d01c1c'} />
        </g>
      ))}
      <text x="20" y="40" fontSize="6.5" fill="#e8e078" textAnchor="middle" fontFamily="monospace">
        CAPPO
      </text>
    </svg>
  );
}
