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
  RampCfg,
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
/** Módulos de pressão externos (manual 3, tabela "Módulo de Pressão Externo"); res em bar. */
export interface PressModule {
  fs: number;
  abs: boolean;
  min: number;
  res: number;
  label: string;
}
export const PRESS_MODULES: PressModule[] = [
  { fs: 0.1, abs: false, min: -0.1, res: 1e-6, label: '−100 a 100 mbar' },
  { fs: 0.5, abs: false, min: -0.5, res: 1e-5, label: '−500 a 500 mbar' },
  { fs: 2, abs: false, min: -1, res: 1e-5, label: '−1 a 2 bar' },
  { fs: 2, abs: true, min: 0, res: 1e-5, label: '0 a 2 bar (ABS)' },
  { fs: 10, abs: false, min: -1, res: 1e-4, label: '−1 a 10 bar' },
  { fs: 20, abs: false, min: -1, res: 1e-4, label: '−1 a 20 bar' },
  { fs: 20, abs: true, min: 0, res: 1e-4, label: '0 a 20 bar (ABS)' },
  { fs: 40, abs: false, min: -1, res: 1e-3, label: '−1 a 40 bar' },
  { fs: 70, abs: false, min: 0, res: 1e-3, label: '0 a 70 bar' },
  { fs: 150, abs: false, min: 0, res: 1e-3, label: '0 a 150 bar' },
  { fs: 350, abs: false, min: 0, res: 1e-2, label: '0 a 350 bar' },
  { fs: 700, abs: false, min: 0, res: 1e-2, label: '0 a 700 bar' },
  { fs: 1000, abs: false, min: 0, res: 1e-2, label: '0 a 1000 bar' },
];
export const pressModule = (fs: number, abs = false): PressModule =>
  PRESS_MODULES.find((m) => m.fs === fs && m.abs === !!abs) ?? PRESS_MODULES[5];
/** pressão atmosférica somada pelos módulos absolutos (bar) */
export const P_ATM = 1.01325;

/** Resolução da frequência por faixa (manual 3: 1–999 Hz 0,001; 1000–9999 Hz 0,01; 10000–50000 Hz 0,1). */
export const freqRes = (hz: number) => (hz < 1000 ? 0.001 : hz < 10000 ? 0.01 : 0.1);

/** Faixa do sinal da Escala X por TIPO (manual 6.5). */
export function escalaXSignal(e: EscalaXCfg): { min: number; max: number; res: number; unit: string } {
  if (e.type === 'mA') return { min: 0, max: e.loop === 'ATIVO' ? 51 : 21, res: MA_RES, unit: 'mA' };
  const r = V_RANGES[e.type];
  return { min: r.min, max: r.max, res: r.res, unit: r.unit };
}
export const escalaXTypeLabel = (e: EscalaXCfg) =>
  e.type === 'mA'
    ? `CORRENTE ${e.loop}`
    : e.type === 'mV210'
      ? '200 mV'
      : e.type === 'mV2100'
        ? '2000 mV'
        : '20 V';
/** limites do display da Escala X: ±999999 com o ponto decimal escolhido (3 casas → ±999.999) */
export const escalaXDispLimit = (dec: number) => 999999 / 10 ** dec;

export const rgb = (r: number, g: number, b: number): C565 => ({ r, g, b });
export const c565css = (c: C565) =>
  `rgb(${Math.round((c.r / 31) * 255)},${Math.round((c.g / 63) * 255)},${Math.round((c.b / 31) * 255)})`;

/* Padrão do manual: fundo escuro, textos verdes, moldura e números brancos. */
const GREEN = rgb(7, 47, 9);
const chDefault = (): ChColors => ({
  text: GREEN,
  bg: rgb(1, 2, 1),
  frame: rgb(31, 63, 31),
  number: rgb(31, 63, 31),
});

export const DEFAULT_COLORS = (): CappoConfig['colors'] => ({
  header: { text: GREEN, bg: rgb(4, 8, 4), frame: rgb(4, 8, 4), number: GREEN },
  ch1: chDefault(),
  ch2: chDefault(),
});

export function defaultConfig(): CappoConfig {
  return {
    lang: 'PT',
    tempUnit: '°C',
    pressUnit: 'bar',
    header: { text: 'CAPPO 200', size: 3 },
    colors: DEFAULT_COLORS(),
    probes: [
      { type: 'Pt100', rj: 'INT', tag: 'PT-01', A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12, R0: 100 },
      { type: 'TC S', rj: 'INT', tag: 'TCS-01', A: 0, B: 0, C: 0, R0: 0 },
      { type: 'TC R', rj: 'INT', tag: 'TCR-01', A: 0, B: 0, C: 0, R0: 0 },
    ],
    ramp: {
      type: 'ma',
      tcType: 'K',
      rj: 'INT',
      loop: 'PASSIVO',
      start: 4,
      end: 20,
      step: 4,
      tUp: 2,
      tDown: 2,
      holdHigh: 3,
      holdLow: 3,
      cycles: 1,
    },
    escalaX: {
      type: 'mA',
      loop: 'PASSIVO',
      dec: 2,
      rangeLo: 4,
      rangeHi: 20,
      dispLo: 0,
      dispHi: 100,
      unit: '%',
      fn: 'LINEAR',
    },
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
      pt: 'TERMOPAR',
      en: 'THERMOCOUPLE',
      icon: 'TC',
      help: 'Mede termopar nos bornes 2(+) e 3(−) da ENTRADA. Escolha o tipo e a junta de referência (INTERNA ou EXTERNA).',
    },
    {
      id: 'rtd',
      pt: 'TERMO RESISTÊNCIA',
      en: 'RTD',
      icon: 'RTD',
      help: 'Mede RTD a 3 fios (1-2 / 3) ou 4 fios (1-2 / 3-4). Pt100 IEC (α 0,00385).',
    },
    {
      id: 'ma',
      pt: 'CORRENTE',
      en: 'CURRENT',
      icon: 'mA',
      help: 'Loop PASSIVO: o CAPPO alimenta com 24 V (Tx+ no 1, Tx− no 2), até 21 mA. Loop ATIVO: fonte externa, Tx− no 2 e borne 3 na Fonte−, até 51 mA.',
    },
    {
      id: 'v',
      pt: 'TENSÃO',
      en: 'VOLTAGE',
      icon: 'V',
      help: 'Mede tensão entre os bornes 2(+) e 3(−). Faixas 210 mV, 2100 mV e 20 V.',
    },
    {
      id: 'ohm',
      pt: 'RESISTÊNCIA',
      en: 'RESISTANCE',
      icon: 'Ω',
      help: 'Mede resistência a 3 ou 4 fios, faixas 500 Ω e 4000 Ω.',
    },
    {
      id: 'escalaX',
      pt: 'ESCALA X',
      en: 'X SCALE',
      icon: 'X',
      help: 'Lê o sinal escolhido em Config › Escala X (200 mV, 2000 mV, 20 V ou corrente com loop) e mostra na unidade de engenharia.',
    },
    {
      id: 'pressure',
      pt: 'PRESSÃO',
      en: 'PRESSURE',
      icon: 'P',
      help: 'Lê o módulo de pressão em CP1 ou CP2. Botão ZERO aplica offset (Z).',
    },
    {
      id: 'probe',
      pt: 'PROBE',
      en: 'PROBE',
      icon: 'SP',
      help: 'Lineariza um probe R, S ou Pt100 pelos coeficientes A, B, C e R0 de Config › Probe.',
    },
    {
      id: 'probeAux',
      pt: 'PROBE AUX',
      en: 'PROBE AUX',
      icon: 'SP2',
      help: 'Smart Probe (Probe Auxiliar) no conector do topo.',
    },
    {
      id: 'leak',
      pt: 'LEAK TEST',
      en: 'LEAK TEST',
      icon: 'LK',
      help: 'Teste de vazamento: registra a pressão inicial e final no tempo de Config › Tempo Leak Test.',
    },
  ],
  [
    {
      id: 'freq',
      pt: 'FREQUÊNCIA',
      en: 'FREQUENCY',
      icon: 'Hz',
      help: 'Mede frequência entre os bornes 2(+) e 3(−), 1 Hz a 50 kHz.',
    },
    {
      id: 'pulse',
      pt: 'PULSO',
      en: 'PULSE',
      icon: 'PL',
      help: 'Conta pulsos entre os bornes 2(+) e 3(−). Modo e tempo em Config › Pulso Entrada.',
    },
  ],
];

export type OutMenuId = OutFn | 'store' | 'recall';

export const OUT_MENU: MenuItem<OutMenuId>[][] = [
  [
    {
      id: 'tc',
      pt: 'TERMOPAR',
      en: 'THERMOCOUPLE',
      icon: 'TC',
      help: 'Simula termopar nos bornes 2(+) e 3(−) da SAÍDA, gerando E(T) − E(Tjf).',
    },
    {
      id: 'rtd',
      pt: 'TERMO RESISTÊNCIA',
      en: 'RTD',
      icon: 'RTD',
      help: 'Simula RTD a 2 fios entre os bornes 3 e 1. A corrente de excitação do instrumento deve ENTRAR no 3 e sair pelo 1.',
    },
    {
      id: 'ma',
      pt: 'CORRENTE',
      en: 'CURRENT',
      icon: 'mA',
      help: 'Gera 0–51 mA. PASSIVO: carga+ no 1, carga− no 2. ATIVO: Fonte+ na carga+, carga− no 2, borne 3 na Fonte−.',
    },
    { id: 'v', pt: 'TENSÃO', en: 'VOLTAGE', icon: 'V', help: 'Gera tensão nos bornes 2(+) e 3(−).' },
    {
      id: 'ohm',
      pt: 'RESISTÊNCIA',
      en: 'RESISTANCE',
      icon: 'Ω',
      help: 'Simula resistência entre 3 e 1. Excitação: 150 µA–3 mA até 500 Ω; 100–400 µA até 4 kΩ.',
    },
    {
      id: 'pressure',
      pt: 'PRESSÃO',
      en: 'PRESSURE',
      icon: 'P',
      help: 'Usa a Saída como segunda entrada de pressão (CP1/CP2), com Δ e gráfico.',
    },
    {
      id: 'store',
      pt: 'STORE',
      en: 'STORE',
      icon: 'ST',
      help: 'Grava a configuração e o valor da Saída em uma memória (M1 a M5).',
    },
    {
      id: 'recall',
      pt: 'RECALL',
      en: 'RECALL',
      icon: 'RC',
      help: 'Recupera uma configuração de Saída gravada.',
    },
    {
      id: 'freq',
      pt: 'FREQUÊNCIA',
      en: 'FREQUENCY',
      icon: 'Hz',
      help: 'Gera onda quadrada 1 Hz–50 kHz nos bornes 2(+) e 3(−). Amplitude em Config › Frequência Saída.',
    },
    {
      id: 'pulse',
      pt: 'PULSO',
      en: 'PULSE',
      icon: 'PL',
      help: 'Gera um número de pulsos no tempo de Config › Pulso Saída.',
    },
  ],
  [
    {
      id: 'autoramp',
      pt: 'AUTORAMPA',
      en: 'AUTORAMP',
      icon: 'AR',
      help: 'Rampa automática conforme Config › Autorampa. START/RESET na tela inicial.',
    },
    {
      id: 'switch',
      pt: 'SWITCH TESTE',
      en: 'SWITCH TEST',
      icon: 'SW',
      help: 'Calibração de termostatos e pressostatos: contato seco nos bornes 1 e 2 da SAÍDA (contato energizado, até 24 Vdc, nos bornes 2 e 3). Mostra OPEN/CLOSED e memoriza a Entrada em cada transição.',
    },
    {
      id: 'escalaX',
      pt: 'ESCALA X',
      en: 'X SCALE',
      icon: 'X',
      help: 'Digite o valor em unidade de engenharia; o CAPPO gera o mV, V ou mA configurado em Config › Escala X.',
    },
    {
      id: 'probeAux',
      pt: 'PROBE AUX',
      en: 'PROBE AUX',
      icon: 'SP2',
      help: 'Smart Probe como segunda entrada, com Δ e gráfico.',
    },
  ],
];

export type CfgId =
  | 'colors'
  | 'header'
  | 'probe'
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
      pt: 'CORES',
      en: 'COLORS',
      icon: 'RGB',
      help: 'Cores do cabeçalho, Ch1 e Ch2 (padrão RGB 565).',
    },
    { id: 'header', pt: 'CABEÇALHO', en: 'HEADER', icon: 'H', help: 'Texto e tamanho do cabeçalho.' },
    {
      id: 'probe',
      pt: 'PROBE',
      en: 'PROBE',
      icon: 'P',
      help: 'Probe 1 a 3: tipo, TAG e coeficientes A, B, C e R0 do certificado; TESTE.',
    },
    { id: 'ramp', pt: 'AUTORAMPA', en: 'AUTORAMP', icon: 'AR', help: 'Parâmetros da autorampa.' },
    {
      id: 'escalaX',
      pt: 'ESCALA X',
      en: 'X SCALE',
      icon: 'X',
      help: 'TIPO (200 mV, 2000 mV, 20 V, corrente), RANGE, DISPLAY com ponto decimal, unidade de até 4 caracteres e função.',
    },
    { id: 'unit', pt: 'UNIDADE', en: 'UNIT', icon: 'U', help: '°C/°F e unidade de pressão.' },
    {
      id: 'rj',
      pt: 'JUNTA REFER.',
      en: 'REF. JUNCT.',
      icon: 'RJ',
      help: 'Temperaturas dos Pt100 internos (CH1/CH2 INT) e valores da junta externa (CH1/CH2 EXT).',
    },
    {
      id: 'leakTime',
      pt: 'TEMPO LEAK TEST',
      en: 'LEAK TEST TIME',
      icon: 'LT',
      help: 'Duração do Leak Test (1 a 1800 s).',
    },
    {
      id: 'batSave',
      pt: 'ECONOMIZA BATERIA',
      en: 'BATTERY SAVE',
      icon: 'BAT',
      help: 'Tempo para reduzir o brilho e para desligar (0 = nunca).',
    },
    {
      id: 'lang',
      pt: 'LANGUAGE',
      en: 'LANGUAGE',
      icon: 'LG',
      help: 'Idioma das telas: Português ou English.',
    },
  ],
  [
    {
      id: 'protection',
      pt: 'PROTEÇÃO',
      en: 'PROTECTION',
      icon: 'PW',
      help: 'Senha numérica (até 6 dígitos) que bloqueia ou libera os 9 ícones da página 1 do Menu Configuração.',
    },
    {
      id: 'freqOut',
      pt: 'FREQUÊNCIA SAÍDA',
      en: 'FREQ. OUTPUT',
      icon: 'FQ',
      help: 'Amplitude da frequência gerada (3 a 20 V).',
    },
    {
      id: 'pulseIn',
      pt: 'PULSO ENTRADA',
      en: 'PULSE INPUT',
      icon: 'PI',
      help: 'Modo e tempo da contagem de pulsos.',
    },
    {
      id: 'pulseOut',
      pt: 'PULSO SAÍDA',
      en: 'PULSE OUTPUT',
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
      return { min: 1, max: 50000, res: 0.001, unit: 'Hz' };
    case 'pulse':
      return { min: 1, max: 99999, res: 1, unit: 'pulsos' };
    case 'escalaX': {
      const e = cfg.escalaX;
      return {
        min: Math.min(e.dispLo, e.dispHi),
        max: Math.max(e.dispLo, e.dispHi),
        res: 10 ** -e.dec,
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
      const e = s.config.escalaX;
      const x = escalaXInverse(o.value, e);
      if (e.type === 'mA') return { kind: 'ma', value: x };
      return { kind: 'v', value: e.type === 'V20' ? x * 1000 : x };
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

/** Loop e termopar que os bornes da Saída usam (autorampa e Escala X têm os seus na Config). */
export function outLoop(s: CappoState): ChannelOut['loop'] {
  if (s.output.fn === 'autoramp') return s.config.ramp.loop;
  if (s.output.fn === 'escalaX') return s.config.escalaX.loop;
  return s.output.loop;
}
export function outTc(s: CappoState): { tcType: ChannelOut['tcType']; rj: ChannelOut['rj'] } {
  if (s.output.fn === 'autoramp') return { tcType: s.config.ramp.tcType, rj: s.config.ramp.rj };
  return { tcType: s.output.tcType, rj: s.output.rj };
}

/** Limites do teclado da Autorampa por TIPO (°C para TC/RTD). */
export function rampSpec(r: RampCfg): { min: number; max: number; res: number } {
  switch (r.type) {
    case 'tc':
      return TC_RANGES[r.tcType];
    case 'rtd':
      return RTD_RANGES['Pt100 IEC'];
    case 'ma':
      return { min: 0, max: 51, res: MA_RES };
    case 'v':
      return { min: V_RANGES.mV2100.min, max: V_RANGES.mV2100.max, res: V_RANGES.mV2100.res };
    case 'ohm':
      return { min: 0, max: 4000, res: OHM_RANGES[4000].res };
  }
}
export function rampTypeLabel(r: RampCfg): string {
  switch (r.type) {
    case 'tc':
      return `TC ${r.tcType} Rj ${r.rj === 'INT' ? 'Interna' : 'Externa'}`;
    case 'rtd':
      return 'Pt 100 IEC';
    case 'ma':
      return `mA Loop ${r.loop === 'ATIVO' ? 'Ativo' : 'Passivo'}`;
    case 'v':
      return 'TENSÃO (mV)';
    case 'ohm':
      return 'RESISTÊNCIA';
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
  exit: ['Sair', 'Exit'],
  nextP: ['PRÓX.', 'NEXT'],
  prevP: ['ANT.', 'PREV'],
  limits: ['Limites', 'Limits'],
  selectOpt: ['SELECIONE A OPÇÃO', 'SELECT AN OPTION'],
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
  lowBattery: ['BATERIA BAIXA', 'LOW BATTERY'],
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
