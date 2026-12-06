import { RTD_RANGES } from './rtd';
import { TC_RANGES } from './thermocouple';
import type {
  C565,
  CappoConfig,
  CappoState,
  ChColors,
  ChannelOut,
  EscalaXCfg,
  InFn,
  OutFn,
  RampType,
  VRange,
} from './types';
import { tempIn, tempOut } from './units';

export const VERSION = '2.07 (sim)';

export const V_RANGES: Record<
  VRange,
  { min: number; max: number; res: number; unit: 'mV' | 'V'; label: string }
> = {
  mV210: { min: -21, max: 210, res: 0.001, unit: 'mV', label: '-21 a 210 mV' },
  mV2100: { min: -210, max: 2100, res: 0.01, unit: 'mV', label: '-210 a 2100 mV' },
  V20: { min: -2, max: 20, res: 0.0001, unit: 'V', label: '-2 a 20 V' },
};
export const OHM_RANGES = {
  500: { min: 0, max: 500, res: 0.001 },
  4000: { min: 0, max: 4000, res: 0.01 },
} as const;
export const MA_RES = 0.0001;
export const PRESS_MODULES = {
  20: { min: -1, max: 20, res: 0.001 },
  2: { min: -1, max: 2, res: 0.0001 },
} as const;

export const rgb = (r: number, g: number, b: number): C565 => ({ r, g, b });
export const c565css = (c: C565) =>
  `rgb(${Math.round((c.r / 31) * 255)},${Math.round((c.g / 63) * 255)},${Math.round((c.b / 31) * 255)})`;

const chDefault = (num: C565): ChColors => ({
  text: rgb(0, 0, 0),
  bg: rgb(31, 63, 31),
  frame: rgb(9, 20, 17),
  number: num,
});

export const DEFAULT_COLORS = (): CappoConfig['colors'] => ({
  header: { text: rgb(31, 63, 31), bg: rgb(9, 8, 17), frame: rgb(9, 8, 17), number: rgb(31, 63, 31) },
  ch1: chDefault(rgb(0, 0, 0)),
  ch2: chDefault(rgb(0, 20, 10)),
});

export function defaultConfig(): CappoConfig {
  return {
    lang: 'PT',
    tempUnit: '°C',
    pressUnit: 'bar',
    header: { text: 'ECIL CAPPO 200', size: 2 },
    colors: DEFAULT_COLORS(),
    probes: [
      { type: 'Pt100', tag: 'SP-001', A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12, R0: 100.012 },
      { type: 'Pt100', tag: 'SP-002', A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12, R0: 100.0 },
      { type: 'TC S', tag: 'SP-003', A: 0, B: 0, C: 0, R0: 0 },
    ],
    ramp: { type: 'ma', start: 4, end: 20, step: 4, tUp: 2, tDown: 2, holdHigh: 3, holdLow: 3, cycles: 1 },
    escalaX: { type: 'mA', rangeLo: 4, rangeHi: 20, dispLo: 0, dispHi: 100, unit: '%', fn: 'LINEAR' },
    rjExt: { ch1: 0, ch2: 0 },
    leakTime: 30,
    batSave: { dim: 2, off: 10 },
    protection: { password: '1234', locked: [] },
    freqOutAmp: 5,
    pulseIn: { mode: 'CONTIN.', time: 10 },
    pulseOut: { mode: 'ONESHOT', time: 10, amp: 5 },
    brightness: 80,
    volume: 50,
    memories: [null, null, null, null, null],
  };
}

export function defaultCappo(): CappoState {
  const common = {
    tcType: 'K' as const,
    rj: 'INT' as const,
    rtdCurve: 'Pt100 IEC' as const,
    loop: 'PASSIVO' as const,
    vRange: 'mV210' as const,
    ohmRange: 500 as const,
    cp: 'CP1' as const,
    probe: 1 as const,
  };
  return {
    input: { ...common, fn: null, wires: 4 },
    output: { ...common, fn: null, value: 0 },
    config: defaultConfig(),
    rt: {
      power: 'off',
      battery: 4.05,
      zero: { CP1: 0, CP2: 0 },
      leak: { state: 'idle', remaining: 0, pStart: 0, pEnd: 0 },
      ramp: { phase: 'PARADA', value: 0, cycle: 0, timer: 0 },
      sw: { state: '—', closeAt: null, openAt: null },
      delta: false,
      pulseCount: 0,
      pulseTimer: 0,
      idle: 0,
      dimmed: false,
      history: [],
      clock: 0,
    },
  };
}

/* ───────────── Menus ───────────── */

export interface MenuItem<T extends string = string> {
  id: T;
  pt: string;
  en: string;
  icon: string;
  help: string;
}

export const IN_MENU: MenuItem<InFn>[][] = [
  [
    {
      id: 'tc',
      pt: 'Termopar',
      en: 'Thermocouple',
      icon: 'TC',
      help: 'Mede termopar nos bornes 2(+) e 3(−) da ENTRADA. Escolha o tipo e a junta de referência (INTERNA ou EXTERNA).',
    },
    {
      id: 'rtd',
      pt: 'Termorres.',
      en: 'RTD',
      icon: 'RTD',
      help: 'Mede RTD a 3 fios (1-2 / 3) ou 4 fios (1-2 / 3-4).',
    },
    {
      id: 'ma',
      pt: 'Corrente',
      en: 'Current',
      icon: 'mA',
      help: 'Loop PASSIVO: o CAPPO alimenta com 24 V (Tx+ no 1, Tx− no 2), até 21 mA. Loop ATIVO: fonte externa, Tx− no 2 e borne 3 na Fonte−, até 51 mA.',
    },
    {
      id: 'v',
      pt: 'Tensão',
      en: 'Voltage',
      icon: 'V',
      help: 'Mede tensão entre os bornes 2(+) e 3(−). Faixas 210 mV, 2100 mV e 20 V.',
    },
    {
      id: 'ohm',
      pt: 'Resistência',
      en: 'Resistance',
      icon: 'Ω',
      help: 'Mede resistência a 3 ou 4 fios, faixas 500 Ω e 4000 Ω.',
    },
    {
      id: 'escalaX',
      pt: 'Escala X',
      en: 'X Scale',
      icon: 'X',
      help: 'Lê mA ou V e converte para a unidade de engenharia configurada em Config > Escala X.',
    },
    {
      id: 'probe',
      pt: 'Probe',
      en: 'Probe',
      icon: 'SP',
      help: 'Lê a Smart Probe do conector do topo, com os coeficientes do Probe 1–3.',
    },
    {
      id: 'leak',
      pt: 'Leak Test',
      en: 'Leak Test',
      icon: 'LK',
      help: 'Teste de vazamento: registra a pressão inicial e final no tempo de Config > Tempo Leak Test.',
    },
    {
      id: 'pressure',
      pt: 'Pressão',
      en: 'Pressure',
      icon: 'P',
      help: 'Lê o módulo de pressão em CP1 ou CP2. Botão ZERO aplica offset (Z).',
    },
  ],
  [
    {
      id: 'probeAux',
      pt: 'Probe Aux',
      en: 'Probe Aux',
      icon: 'SP2',
      help: 'Smart Probe como entrada auxiliar.',
    },
    {
      id: 'freq',
      pt: 'Frequência',
      en: 'Frequency',
      icon: 'Hz',
      help: 'Mede frequência entre os bornes 2(+) e 3(−), 1 Hz a 50 kHz.',
    },
    {
      id: 'pulse',
      pt: 'Pulso',
      en: 'Pulse',
      icon: 'PL',
      help: 'Conta pulsos entre os bornes 2(+) e 3(−). Modo e tempo em Config > Pulso Entrada.',
    },
  ],
];

export type OutMenuId = OutFn | 'store' | 'recall';

export const OUT_MENU: MenuItem<OutMenuId>[][] = [
  [
    {
      id: 'store',
      pt: 'Store',
      en: 'Store',
      icon: 'ST',
      help: 'Grava a configuração e o valor da Saída em uma memória (M1 a M5).',
    },
    {
      id: 'recall',
      pt: 'Recall',
      en: 'Recall',
      icon: 'RC',
      help: 'Recupera uma configuração de Saída gravada.',
    },
    {
      id: 'tc',
      pt: 'Termopar',
      en: 'Thermocouple',
      icon: 'TC',
      help: 'Simula termopar nos bornes 2(+) e 3(−) da SAÍDA, gerando E(T) − E(Tjf).',
    },
    {
      id: 'rtd',
      pt: 'Termorres.',
      en: 'RTD',
      icon: 'RTD',
      help: 'Simula RTD a 2 fios entre os bornes 3 e 1. A excitação do instrumento deve ENTRAR no 3.',
    },
    {
      id: 'ma',
      pt: 'Corrente',
      en: 'Current',
      icon: 'mA',
      help: 'Gera 0–51 mA. PASSIVO: carga+ no 1, carga− no 2. ATIVO: Fonte+ na carga+, carga− no 2, borne 3 na Fonte−.',
    },
    { id: 'v', pt: 'Tensão', en: 'Voltage', icon: 'V', help: 'Gera tensão nos bornes 2(+) e 3(−).' },
    {
      id: 'ohm',
      pt: 'Resistência',
      en: 'Resistance',
      icon: 'Ω',
      help: 'Simula resistência entre 3 e 1. Excitação: 150 µA–3 mA até 500 Ω; 100–400 µA até 4 kΩ.',
    },
    {
      id: 'pressure',
      pt: 'Pressão',
      en: 'Pressure',
      icon: 'P',
      help: 'Usa a Saída como segunda entrada de pressão (CP1/CP2), com Δ e gráfico.',
    },
    {
      id: 'freq',
      pt: 'Frequência',
      en: 'Frequency',
      icon: 'Hz',
      help: 'Gera onda quadrada 1 Hz–50 kHz nos bornes 2(+) e 3(−). Amplitude em Config.',
    },
  ],
  [
    {
      id: 'pulse',
      pt: 'Pulso',
      en: 'Pulse',
      icon: 'PL',
      help: 'Gera um número de pulsos no tempo de Config > Pulso Saída.',
    },
    {
      id: 'escalaX',
      pt: 'Escala X',
      en: 'X Scale',
      icon: 'X',
      help: 'Digite o valor em unidade de engenharia; o CAPPO gera o mA/V correspondente.',
    },
    {
      id: 'probeAux',
      pt: 'Probe Aux',
      en: 'Probe Aux',
      icon: 'SP2',
      help: 'Smart Probe como segunda entrada, com Δ e gráfico.',
    },
    {
      id: 'autoramp',
      pt: 'Autorampa',
      en: 'Autoramp',
      icon: 'AR',
      help: 'Rampa automática conforme Config > Autorampa. START/RESET na tela inicial.',
    },
    {
      id: 'switch',
      pt: 'Switch Teste',
      en: 'Switch Test',
      icon: 'SW',
      help: 'Ligue o contato do pressostato nos bornes 2 e 3 da SAÍDA. Mostra OPEN/CLOSED e memoriza a Entrada em cada transição.',
    },
  ],
];

export type CfgId =
  | 'colors'
  | 'header'
  | 'probe1'
  | 'probe2'
  | 'probe3'
  | 'ramp'
  | 'escalaX'
  | 'unit'
  | 'rj'
  | 'leakTime'
  | 'batSave'
  | 'lang'
  | 'protection'
  | 'freqOut'
  | 'pulseIn'
  | 'pulseOut';

export const CFG_MENU: MenuItem<CfgId>[][] = [
  [
    {
      id: 'colors',
      pt: 'Cores',
      en: 'Colors',
      icon: 'RGB',
      help: 'Cores do cabeçalho, Ch1 e Ch2 (padrão RGB 565).',
    },
    { id: 'header', pt: 'Cabeçalho', en: 'Header', icon: 'H', help: 'Texto e tamanho do cabeçalho.' },
    {
      id: 'probe1',
      pt: 'Probe 1',
      en: 'Probe 1',
      icon: 'P1',
      help: 'Tipo, TAG e coeficientes do certificado.',
    },
    {
      id: 'probe2',
      pt: 'Probe 2',
      en: 'Probe 2',
      icon: 'P2',
      help: 'Tipo, TAG e coeficientes do certificado.',
    },
    {
      id: 'probe3',
      pt: 'Probe 3',
      en: 'Probe 3',
      icon: 'P3',
      help: 'Tipo, TAG e coeficientes do certificado.',
    },
    { id: 'ramp', pt: 'Autorampa', en: 'Autoramp', icon: 'AR', help: 'Parâmetros da autorampa.' },
    {
      id: 'escalaX',
      pt: 'Escala X',
      en: 'X Scale',
      icon: 'X',
      help: 'Faixa do sinal, faixa de display, unidade e função.',
    },
    { id: 'unit', pt: 'Unidade', en: 'Unit', icon: 'U', help: '°C/°F e unidade de pressão.' },
    {
      id: 'rj',
      pt: 'Junta Refer.',
      en: 'Ref. Junct.',
      icon: 'RJ',
      help: 'Valores da junta de referência externa e leitura das internas.',
    },
  ],
  [
    {
      id: 'leakTime',
      pt: 'Tempo Leak',
      en: 'Leak Time',
      icon: 'LT',
      help: 'Tempo do Leak Test (1 a 1800 s).',
    },
    {
      id: 'batSave',
      pt: 'Economiza Bat.',
      en: 'Battery Save',
      icon: 'BAT',
      help: 'Tempo para reduzir o brilho e para desligar (0 = nunca).',
    },
    {
      id: 'lang',
      pt: 'Language',
      en: 'Language',
      icon: 'LG',
      help: 'Idioma das telas: Português ou English.',
    },
    {
      id: 'protection',
      pt: 'Proteção',
      en: 'Protection',
      icon: 'PW',
      help: 'Senha que bloqueia e libera ícones.',
    },
    {
      id: 'freqOut',
      pt: 'Freq. Saída',
      en: 'Freq. Out',
      icon: 'FQ',
      help: 'Amplitude da frequência gerada (3 a 20 V).',
    },
    {
      id: 'pulseIn',
      pt: 'Pulso Entr.',
      en: 'Pulse In',
      icon: 'PI',
      help: 'Modo e tempo da contagem de pulsos.',
    },
    {
      id: 'pulseOut',
      pt: 'Pulso Saída',
      en: 'Pulse Out',
      icon: 'PO',
      help: 'Modo, tempo e amplitude dos pulsos gerados.',
    },
  ],
];

/* ───────────── Saída: faixas para o teclado ───────────── */

export interface ValueSpec {
  min: number;
  max: number;
  res: number;
  unit: string;
}

export function escalaXForward(x: number, e: EscalaXCfg): number {
  let f = (x - e.rangeLo) / (e.rangeHi - e.rangeLo);
  if (e.fn === 'QUADR.') f = Math.sqrt(Math.max(0, f));
  return e.dispLo + f * (e.dispHi - e.dispLo);
}
export function escalaXInverse(d: number, e: EscalaXCfg): number {
  let f = (d - e.dispLo) / (e.dispHi - e.dispLo);
  if (e.fn === 'QUADR.') f = f * f;
  return e.rangeLo + f * (e.rangeHi - e.rangeLo);
}

/** Faixa e unidade do valor da Saída, na unidade de exibição. */
export function outputSpec(out: ChannelOut, cfg: CappoConfig): ValueSpec | null {
  const tu = cfg.tempUnit;
  switch (out.fn) {
    case 'tc': {
      const r = TC_RANGES[out.tcType];
      return { min: tempOut(r.min, tu), max: tempOut(r.max, tu), res: r.res, unit: tu };
    }
    case 'rtd': {
      const r = RTD_RANGES[out.rtdCurve];
      return { min: tempOut(r.min, tu), max: tempOut(r.max, tu), res: r.res, unit: tu };
    }
    case 'ma':
      return { min: 0, max: 51, res: MA_RES, unit: 'mA' };
    case 'v': {
      const r = V_RANGES[out.vRange];
      return { min: r.min, max: r.max, res: r.res, unit: r.unit };
    }
    case 'ohm': {
      const r = OHM_RANGES[out.ohmRange];
      return { ...r, unit: 'Ω' };
    }
    case 'freq':
      return { min: 1, max: 50000, res: 0.01, unit: 'Hz' };
    case 'pulse':
      return { min: 1, max: 99999, res: 1, unit: 'pulsos' };
    case 'escalaX': {
      const e = cfg.escalaX;
      return {
        min: Math.min(e.dispLo, e.dispHi),
        max: Math.max(e.dispLo, e.dispHi),
        res: 0.01,
        unit: e.unit,
      };
    }
    default:
      return null;
  }
}

/** Converte valor exibido (unidade do usuário) para unidade-base e vice-versa. */
export function outToBase(out: ChannelOut, cfg: CappoConfig, v: number): number {
  if (out.fn === 'tc' || out.fn === 'rtd') return tempIn(v, cfg.tempUnit);
  if (out.fn === 'v' && out.vRange === 'V20') return v * 1000;
  return v;
}
export function baseToOut(out: ChannelOut, cfg: CappoConfig, v: number): number {
  if (out.fn === 'tc' || out.fn === 'rtd') return tempOut(v, cfg.tempUnit);
  if (out.fn === 'v' && out.vRange === 'V20') return v / 1000;
  return v;
}

export const DEFAULT_OUT_VALUE: Partial<Record<OutFn, number>> = {
  tc: 100,
  rtd: 100,
  ma: 4,
  v: 10,
  ohm: 100,
  freq: 100,
  pulse: 100,
  escalaX: 50,
};

/** Tipo efetivo que os bornes da Saída estão gerando (autorampa e Escala X viram mA/V/TC…). */
export interface EffectiveOut {
  kind: 'tc' | 'rtd' | 'ma' | 'v' | 'ohm' | 'freq' | 'pulse' | 'none';
  /** valor-base: °C (tc/rtd), mA, mV, Ω, Hz, pulsos */
  value: number;
}

export function effectiveOutput(s: CappoState): EffectiveOut {
  const o = s.output;
  if (s.rt.power !== 'on') return { kind: 'none', value: 0 };
  switch (o.fn) {
    case 'tc':
    case 'rtd':
    case 'ma':
    case 'v':
    case 'ohm':
    case 'freq':
    case 'pulse':
      return { kind: o.fn, value: o.value };
    case 'escalaX': {
      const x = escalaXInverse(o.value, s.config.escalaX);
      return s.config.escalaX.type === 'mA' ? { kind: 'ma', value: x } : { kind: 'v', value: x * 1000 };
    }
    case 'autoramp': {
      const t: RampType = s.config.ramp.type;
      if (s.rt.ramp.phase === 'PARADA') return { kind: t, value: s.config.ramp.start };
      return { kind: t, value: s.rt.ramp.value };
    }
    default:
      return { kind: 'none', value: 0 };
  }
}

/** Saída usada como segunda entrada? */
export const outIsSecondInput = (fn: OutFn | null) => fn === 'pressure' || fn === 'probeAux';

export function rampUnit(t: RampType, cfg: CappoConfig): string {
  return t === 'ma' ? 'mA' : t === 'v' ? 'mV' : t === 'ohm' ? 'Ω' : cfg.tempUnit;
}

/* ───────────── Textos PT/EN ───────────── */

const DICT = {
  input: ['ENTRADA', 'INPUT'],
  output: ['SAÍDA', 'OUTPUT'],
  config: ['CONFIG', 'CONFIG'],
  noFn: ['SEM FUNÇÃO', 'NO FUNCTION'],
  touchToSet: ['TOQUE PARA AJUSTAR', 'TOUCH TO SET'],
  outOfLimits: ['FORA DOS LIMITES', 'OUT OF LIMITS'],
  protected: ['ÍCONE PROTEGIDO', 'PROTECTED ICON'],
  shutdown1: ['TECLA ON/OFF ACIONADA', 'ON/OFF KEY PRESSED'],
  shutdown2: ['DESLIGANDO O INSTRUMENTO', 'TURNING OFF'],
  page: ['PÁG.', 'PAGE'],
  back: ['VOLTAR', 'BACK'],
  noModule: ['SEM MÓDULO', 'NO MODULE'],
  noProbe: ['SEM PROBE', 'NO PROBE'],
  start: ['START', 'START'],
  reset: ['RESET', 'RESET'],
  zero: ['ZERO', 'ZERO'],
  password: ['SENHA', 'PASSWORD'],
  wrongPassword: ['SENHA INCORRETA', 'WRONG PASSWORD'],
  changePassword: ['ALTERAR SENHA', 'CHANGE PASSWORD'],
  initial: ['INICIAL', 'INITIAL'],
  final: ['FINAL', 'FINAL'],
  diff: ['DIFERENÇA', 'DIFFERENCE'],
  remaining: ['RESTANTE', 'REMAINING'],
  brightness: ['BRILHO', 'BRIGHTNESS'],
  volume: ['VOLUME BIPE', 'BEEP VOLUME'],
  hyst: ['HISTERESE', 'HYSTERESIS'],
  open: ['ABRIU EM', 'OPENED AT'],
  close: ['FECHOU EM', 'CLOSED AT'],
  memory: ['MEMÓRIA', 'MEMORY'],
  empty: ['VAZIA', 'EMPTY'],
  saved: ['GRAVADO', 'SAVED'],
  loopOpen: ['MALHA ABERTA', 'OPEN LOOP'],
  help: ['AJUDA', 'HELP'],
} as const;

export type TextKey = keyof typeof DICT;
export const tr = (k: TextKey, lang: 'PT' | 'EN') => DICT[k][lang === 'PT' ? 0 : 1];

export const RAMP_PHASE_LABEL: Record<string, [string, string]> = {
  PARADA: ['PARADA', 'STOPPED'],
  SUBIDA: ['RAMPA DE SUBIDA', 'RAMP UP'],
  PATAMAR_SUP: ['PATAMAR SUPERIOR', 'UPPER DWELL'],
  DESCIDA: ['RAMPA DE DESCIDA', 'RAMP DOWN'],
  PATAMAR_INF: ['PATAMAR INFERIOR', 'LOWER DWELL'],
  FINALIZADA: ['FINALIZADA', 'FINISHED'],
};
