import { TC_COLORS } from './thermocouple';
import { certificateCoefs, probeTcType } from './probe';
import { CVD_IEC } from './rtd';
import type { Device, DevicePropsMap, DeviceType, Terminal, TerminalDef, TerminalKind } from './types';

export const RED = '#d32020';
export const BLACK = '#202020';
export const WHITE = '#f4f4f4';
export const HOSE = '#5b7fa6';
export const PLUG = '#3a3a3a';

export interface DeviceSpec<K extends DeviceType = DeviceType> {
  type: K;
  name: string;
  short: string;
  category: 'Instrumento' | 'Sensores' | 'Transmissores e campo' | 'Pressão' | 'Fontes e acessórios';
  w: number;
  h: number;
  defaults: () => DevicePropsMap[K];
  terminals: (props: DevicePropsMap[K]) => TerminalDef[];
  /** pares de bornes ligados internamente (mesmo nó) */
  internal?: (props: DevicePropsMap[K]) => [string, string][];
  description: string;
}

const t = (
  id: string,
  label: string,
  kind: TerminalKind,
  x: number,
  y: number,
  color: string,
  hint: string,
): TerminalDef => ({ id, label, kind, x, y, color, hint });

/* Geometria do CAPPO (vista frontal) */
/* Vista frontal conforme o manual (4.1 Layout): bornes no topo, display no meio,
   placa CAPPO 200 + botão liga/desliga, placa ECIL e conectores CP na base. */
export const CAPPO_W = 360;
export const CAPPO_H = 800;
/** área do display (conteúdo desenhado em 300×400 e escalado para caber aqui, 3:4 como o 240×320 real) */
export const CAPPO_SCREEN = { x: 52, y: 296, w: 256, h: 341 };
export const CAPPO_BORNE_X = [84, 142, 212, 270];
const bx = CAPPO_BORNE_X;
export const CAPPO_IN_Y = 122;
export const CAPPO_OUT_Y = 222;

const cappoTerminals = (): TerminalDef[] => [
  ...[1, 2, 3, 4].map((n, i) =>
    t(`in${n}`, String(n), 'eletrico', bx[i], CAPPO_IN_Y, n <= 2 ? RED : BLACK, `Borne ${n} da ENTRADA`),
  ),
  ...[1, 2, 3, 4].map((n, i) =>
    t(`out${n}`, String(n), 'eletrico', bx[i], CAPPO_OUT_Y, n <= 2 ? RED : BLACK, `Borne ${n} da SAÍDA`),
  ),
  t('sp', 'Smart Probe', 'plugSmartProbe', 150, 4, PLUG, 'Conector da Smart Probe (topo)'),
  t('cp1', 'CP1', 'plugCP', 140, CAPPO_H - 4, PLUG, 'Conector CP1 (módulo de pressão)'),
  t('cp2', 'CP2', 'plugCP', 220, CAPPO_H - 4, PLUG, 'Conector CP2 (módulo de pressão)'),
  t('usb', 'USB', 'plugUSB', CAPPO_W - 8, 560, PLUG, 'Entrada USB-B do carregador (lateral)'),
];

export const SPECS: { [K in DeviceType]: DeviceSpec<K> } = {
  cappo: {
    type: 'cappo',
    name: 'CAPPO 200',
    short: 'CAPPO',
    category: 'Instrumento',
    w: CAPPO_W,
    h: CAPPO_H,
    defaults: () => ({}),
    terminals: cappoTerminals,
    description: 'Multicalibrador portátil Ecil.',
  },
  oven: {
    type: 'oven',
    name: 'Forno / banho de calibração',
    short: 'Forno de calibração',
    category: 'Fontes e acessórios',
    w: 220,
    h: 200,
    defaults: () => ({ setpoint: 100, temp: 23 }),
    terminals: () => [],
    description: 'Gera a temperatura em que os sensores ficam imersos (dinâmica de 1ª ordem, τ ≈ 4 s).',
  },
  tc: {
    type: 'tc',
    name: 'Termopar',
    short: 'Sensor termopar',
    category: 'Sensores',
    w: 170,
    h: 165,
    defaults: () => ({ tcType: 'K', inOven: true }),
    terminals: (p) => [
      t('+', '+', 'eletrico', 55, 165, TC_COLORS[p.tcType].pos, `Fio positivo (${TC_COLORS[p.tcType].name})`),
      t(
        '-',
        '−',
        'eletrico',
        115,
        165,
        TC_COLORS[p.tcType].neg,
        `Fio negativo (${TC_COLORS[p.tcType].negName}, ${TC_COLORS[p.tcType].norma})`,
      ),
    ],
    description: 'Cores ANSI MC96.1: o negativo é sempre vermelho (R e S: + preto, capa verde).',
  },
  rtd: {
    type: 'rtd',
    name: 'Termorresistência (ASTM E1137)',
    short: 'Sensor Pt100 (termorresistência)',
    category: 'Sensores',
    w: 190,
    h: 197,
    defaults: () => ({ element: 'Pt100', wires: 4, grade: 'A', inOven: true }),
    terminals: (p) => {
      const out: TerminalDef[] = [t('A1', 'V1', 'eletrico', 30, 197, RED, 'Fio vermelho (lado A)')];
      if (p.wires === 4) out.push(t('A2', 'V2', 'eletrico', 75, 197, RED, 'Fio vermelho (lado A)'));
      if (p.wires === 3) out.push(t('A2', 'V2', 'eletrico', 80, 197, RED, 'Fio vermelho (lado A)'));
      out.push(t('B1', 'B1', 'eletrico', p.wires === 2 ? 160 : 120, 197, WHITE, 'Fio branco (lado B)'));
      if (p.wires === 4) out.push(t('B2', 'B2', 'eletrico', 165, 197, WHITE, 'Fio branco (lado B)'));
      return out;
    },
    internal: (p) => {
      const l: [string, string][] = [];
      if (p.wires >= 3) l.push(['A1', 'A2']);
      if (p.wires === 4) l.push(['B1', 'B2']);
      return l;
    },
    description: 'Pt100 IEC α 0,00385. Vermelhos = lado A, brancos = lado B.',
  },
  decade: {
    type: 'decade',
    name: 'Década resistiva 0–4000 Ω',
    short: 'Década resistiva',
    category: 'Fontes e acessórios',
    w: 190,
    h: 198,
    defaults: () => ({ ohms: 100 }),
    terminals: () => [
      t('a', 'A', 'eletrico', 55, 198, RED, 'Borne A da década'),
      t('b', 'B', 'eletrico', 135, 198, BLACK, 'Borne B da década'),
    ],
    description: 'Resistência ajustável para testar a entrada Ω/RTD.',
  },
  smartProbe: {
    type: 'smartProbe',
    name: 'Smart Probe (Probe AUX: Pt100, TC R ou TC S)',
    short: 'Smart Probe (Probe AUX)',
    category: 'Sensores',
    w: 200,
    h: 150,
    defaults: () => ({
      kind: 'Pt100',
      coefs: { A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12, R0: 100.012 },
      inOven: true,
      tag: 'SP-001',
    }),
    terminals: () => [
      t('plug', 'Plugue', 'plugSmartProbe', 85, 150, PLUG, 'Plugue da Smart Probe (vai no topo do CAPPO)'),
    ],
    description:
      'Probe auxiliar Ecil (Pt100, termopar R ou S) com a curva de calibração gravada. Plugue no topo; Entrada › PROBE AUX.',
  },
  txTemp: {
    type: 'txTemp',
    name: 'Transmissor de temperatura 4–20 mA',
    short: 'Transmissor de temperatura (TT)',
    category: 'Transmissores e campo',
    w: 210,
    h: 232,
    defaults: () => ({ input: 'TC', tcType: 'K', lo: 0, hi: 500, zeroErr: 0.06, spanErr: -0.09 }),
    terminals: (p) => [
      t('+', 'LOOP +', 'eletrico', 40, 232, RED, 'Loop + (alimentação 4–20 mA)'),
      t('-', 'LOOP −', 'eletrico', 85, 232, BLACK, 'Loop − (4–20 mA)'),
      t(
        'i+',
        p.input === 'TC' ? 'TC +' : 'RTD A',
        'eletrico',
        135,
        232,
        p.input === 'TC' ? TC_COLORS[p.tcType].pos : RED,
        p.input === 'TC' ? `Entrada TC + (fio ${TC_COLORS[p.tcType].name})` : 'Entrada RTD A (fio vermelho)',
      ),
      t(
        'i-',
        p.input === 'TC' ? 'TC −' : 'RTD B',
        'eletrico',
        180,
        232,
        p.input === 'TC' ? TC_COLORS[p.tcType].neg : WHITE,
        p.input === 'TC' ? 'Entrada TC − (fio vermelho)' : 'Entrada RTD B (fio branco)',
      ),
    ],
    description: 'Transmissor a 2 fios. Vem com erro de zero e span para você ajustar.',
  },
  txPress: {
    type: 'txPress',
    name: 'Transmissor de pressão 0–10 bar',
    short: 'Transmissor de pressão (PT)',
    category: 'Transmissores e campo',
    w: 190,
    h: 182,
    defaults: () => ({ lo: 0, hi: 10, zeroErr: 0.04, spanErr: -0.06 }),
    terminals: () => [
      t('+', 'LOOP +', 'eletrico', 45, 182, RED, 'Loop + (4–20 mA)'),
      t('-', 'LOOP −', 'eletrico', 95, 182, BLACK, 'Loop − (4–20 mA)'),
      t('p', 'Tomada', 'pneumatico', 155, 182, HOSE, 'Tomada de pressão'),
    ],
    description: 'Transmissor 4–20 mA a 2 fios com tomada pneumática.',
  },
  indicator: {
    type: 'indicator',
    name: 'Indicador de temperatura de painel',
    short: 'Indicador de temperatura (TI)',
    category: 'Transmissores e campo',
    w: 190,
    h: 130,
    defaults: () => ({ input: 'Pt100', tcType: 'K', wires: 2 }),
    terminals: (p) =>
      p.input === 'TC'
        ? [
            t(
              'i+',
              'TC +',
              'eletrico',
              65,
              130,
              TC_COLORS[p.tcType].pos,
              `Entrada TC + (fio ${TC_COLORS[p.tcType].name})`,
            ),
            t('i-', 'TC −', 'eletrico', 125, 130, TC_COLORS[p.tcType].neg, 'Entrada TC − (fio vermelho)'),
          ]
        : p.wires === 3
          ? [
              t('i+', 'RTD A', 'eletrico', 45, 130, RED, 'Entrada RTD A (fio vermelho)'),
              t('i-', 'RTD B', 'eletrico', 95, 130, WHITE, 'Entrada RTD B (fio branco)'),
              t('ib', 'RTD B', 'eletrico', 145, 130, WHITE, 'Entrada RTD B, 3º fio (fio branco)'),
            ]
          : [
              t('i+', 'RTD A', 'eletrico', 65, 130, RED, 'Entrada RTD A (fio vermelho)'),
              t('i-', 'RTD B', 'eletrico', 125, 130, WHITE, 'Entrada RTD B (fio branco)'),
            ],
    description: 'Indicador alimentado pela rede; entrada TC ou Pt100 a 2 ou 3 fios.',
  },
  valve: {
    type: 'valve',
    name: 'Válvula com posicionador 4–20 mA',
    short: 'Válvula com posicionador',
    category: 'Transmissores e campo',
    w: 170,
    h: 205,
    defaults: () => ({ position: 0 }),
    terminals: () => [
      t('+', '+', 'eletrico', 55, 205, RED, 'Posicionador + (4–20 mA)'),
      t('-', '−', 'eletrico', 115, 205, BLACK, 'Posicionador − (4–20 mA)'),
    ],
    description: 'Recebe 4–20 mA: 4 mA = fechada, 20 mA = aberta.',
  },
  supply24: {
    type: 'supply24',
    name: 'Fonte 24 Vdc externa',
    short: 'Fonte de alimentação 24 Vdc',
    category: 'Fontes e acessórios',
    w: 190,
    h: 132,
    defaults: () => ({ on: true }),
    terminals: () => [
      t('+', '+24V', 'eletrico', 50, 132, RED, 'Saída +24 V'),
      t('-', '0V', 'eletrico', 110, 132, BLACK, 'Saída 0 V (−)'),
    ],
    description: 'Fonte para loop ativo, limitada em 100 mA.',
  },
  turbine: {
    type: 'turbine',
    name: 'Medidor de vazão tipo turbina',
    short: 'Medidor de vazão tipo turbina',
    category: 'Transmissores e campo',
    w: 200,
    h: 170,
    defaults: () => ({ flow: 36, kFactor: 36 }),
    terminals: () => [
      t('+', 'PULSO +', 'eletrico', 70, 170, RED, 'Saída de pulsos +'),
      t('-', 'PULSO −', 'eletrico', 130, 170, BLACK, 'Saída de pulsos −'),
    ],
    description: 'Gera frequência proporcional à vazão (K = pulsos por litro).',
  },
  pump: {
    type: 'pump',
    name: 'Bomba manual de pressão',
    short: 'Bomba manual de pressão',
    category: 'Pressão',
    w: 220,
    h: 245,
    defaults: () => ({ pressure: 0, target: 0, leak: false }),
    terminals: () => [
      t('p1', 'Saída 1', 'pneumatico', 70, 245, HOSE, 'Saída de pressão 1'),
      t('p2', 'Saída 2', 'pneumatico', 150, 245, HOSE, 'Saída de pressão 2'),
    ],
    internal: () => [['p1', 'p2']],
    description: 'Gera de −0,9 a 25 bar. As duas saídas estão na mesma câmara.',
  },
  cpModule: {
    type: 'cpModule',
    name: 'Módulo de pressão CP',
    short: 'Módulo de pressão CP',
    category: 'Pressão',
    w: 150,
    h: 130,
    defaults: () => ({ fs: 20 }),
    terminals: () => [
      t('plug', 'Cabo', 'plugCP', 45, 0, PLUG, 'Plugue do módulo (vai no CP1 ou CP2 do CAPPO)'),
      t('p', 'Tomada', 'pneumatico', 105, 130, HOSE, 'Tomada de pressão do módulo'),
    ],
    description: 'Módulo de referência de pressão; liga no CP1 ou CP2.',
  },
  pswitch: {
    type: 'pswitch',
    name: 'Pressostato',
    short: 'Pressostato (chave de pressão)',
    category: 'Pressão',
    w: 180,
    h: 165,
    defaults: () => ({ close: 6.0, open: 5.5, closed: false }),
    terminals: () => [
      t('C', 'C', 'eletrico', 40, 165, BLACK, 'Contato comum (C)'),
      t('NA', 'NA', 'eletrico', 90, 165, BLACK, 'Contato normalmente aberto (NA)'),
      t('p', 'Tomada', 'pneumatico', 145, 165, HOSE, 'Tomada de pressão'),
    ],
    description: 'Contato NA fecha ao subir e abre ao descer (histerese).',
  },
  charger: {
    type: 'charger',
    name: 'Carregador 9 V / 1 A (USB)',
    short: 'Carregador USB 9 V',
    category: 'Fontes e acessórios',
    w: 170,
    h: 112,
    defaults: () => ({}),
    terminals: () => [t('plug', 'USB-B', 'plugUSB', 70, 0, PLUG, 'Plugue USB-B (lateral do CAPPO)')],
    description: 'Carrega a bateria do CAPPO; aparece "P" no ícone.',
  },
  refProbe: {
    type: 'refProbe',
    name: 'Sensor padrão calibrado (Probe 1/2/3)',
    short: 'Sensor padrão calibrado (Probe)',
    category: 'Sensores',
    w: 250,
    h: 205,
    defaults: () => ({ kind: 'Pt100', coefs: certificateCoefs('Pt100'), tag: 'PADRAO-1', inOven: true }),
    terminals: (p) =>
      p.kind === 'Pt100'
        ? [
            t('A1', 'V1', 'eletrico', 35, 205, RED, 'Fio vermelho (lado A) — borne 1 da ENTRADA'),
            t('A2', 'V2', 'eletrico', 85, 205, RED, 'Fio vermelho (lado A) — borne 2 da ENTRADA'),
            t('B1', 'B1', 'eletrico', 165, 205, WHITE, 'Fio branco (lado B) — borne 3 da ENTRADA'),
            t('B2', 'B2', 'eletrico', 215, 205, WHITE, 'Fio branco (lado B) — borne 4 da ENTRADA'),
          ]
        : [
            t(
              '+',
              '+',
              'eletrico',
              85,
              205,
              TC_COLORS[probeTcType(p.kind)].pos,
              'Fio positivo (preto, ANSI R/S)',
            ),
            t(
              '-',
              '−',
              'eletrico',
              165,
              205,
              TC_COLORS[probeTcType(p.kind)].neg,
              'Fio negativo (vermelho, ANSI)',
            ),
          ],
    internal: (p) =>
      p.kind === 'Pt100'
        ? [
            ['A1', 'A2'],
            ['B1', 'B2'],
          ]
        : [],
    description:
      'Pt100 a 4 fios ou termopar R/S com certificado (coeficientes A, B, C, R0). Entrada › Probe › Probe 1/2/3.',
  },
  gauge: {
    type: 'gauge',
    name: 'Manômetro (sob teste)',
    short: 'Manômetro sob teste',
    category: 'Pressão',
    w: 240,
    h: 240,
    defaults: () => ({ fs: 10, zeroErr: 0.05, spanErr: -0.08, res: 0.1 }),
    terminals: () => [t('p', 'Tomada', 'pneumatico', 120, 240, HOSE, 'Tomada de pressão do manômetro')],
    description: 'Só indica a pressão (ponteiro). Compare com o módulo CP e anote o erro em cada ponto.',
  },
  dmm: {
    type: 'dmm',
    name: 'Multímetro digital (sob teste)',
    short: 'Multímetro digital sob teste',
    category: 'Fontes e acessórios',
    w: 220,
    h: 200,
    defaults: () => ({ mode: 'V', zeroErr: 0.0012, spanErr: 0.0015 }),
    terminals: (p) => [
      t('com', 'COM', 'eletrico', 65, 200, BLACK, 'COM (−) do multímetro'),
      p.mode === 'V'
        ? t('v', 'V', 'eletrico', 155, 200, RED, 'Entrada V (+) do multímetro')
        : t('ma', 'mA', 'eletrico', 155, 200, RED, 'Entrada mA (+) do multímetro'),
    ],
    description: 'Multímetro a aferir: a Saída do CAPPO gera V ou mA padrão e você compara a leitura.',
  },
  ipConv: {
    type: 'ipConv',
    name: 'Conversor I/P 4–20 mA → 3–15 psi',
    short: 'Conversor I/P (corrente → pressão)',
    category: 'Transmissores e campo',
    w: 240,
    h: 185,
    defaults: () => ({ zeroErr: 0.004, spanErr: -0.006 }),
    terminals: () => [
      t('+', '+', 'eletrico', 45, 185, RED, 'Entrada 4–20 mA (+)'),
      t('-', '−', 'eletrico', 105, 185, BLACK, 'Entrada 4–20 mA (−)'),
      t('p', 'Saída ar', 'pneumatico', 190, 185, HOSE, 'Saída pneumática 0,2–1,0 bar'),
    ],
    description:
      'Recebe 4–20 mA e gera 0,2–1,0 bar (3–15 psi). Saída mA do CAPPO + módulo CP lendo a pressão.',
  },
};

export function specOf<K extends DeviceType>(type: K): DeviceSpec<K> {
  return SPECS[type] as DeviceSpec<K>;
}

export function terminalsOf(d: Device): Terminal[] {
  const spec = specOf(d.type) as DeviceSpec;
  return spec
    .terminals(d.props as never)
    .map((def) => ({ ...def, ref: `${d.id}:${def.id}`, deviceId: d.id }));
}

export function internalLinks(d: Device): [string, string][] {
  const spec = specOf(d.type) as DeviceSpec;
  return (spec.internal?.(d.props as never) ?? []).map(([a, b]) => [`${d.id}:${a}`, `${d.id}:${b}`]);
}

export function makeDevice<K extends DeviceType>(type: K, id: string, x: number, y: number): Device {
  return { id, type, x, y, props: specOf(type).defaults() } as Device;
}

export const splitRef = (ref: string): [string, string] => {
  const i = ref.indexOf(':');
  return [ref.slice(0, i), ref.slice(i + 1)];
};

export const CAPPO_ID = 'cappo';
export const C = (tid: string) => `${CAPPO_ID}:${tid}`;

/** Compatibilidade entre tipos de borne. */
export function compatible(a: TerminalKind, b: TerminalKind): boolean {
  return a === b;
}

export const CVD_DEFAULT = CVD_IEC;
