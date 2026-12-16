import type { TcType } from './thermocouple';
import type { ProbeCoefs, ProbeKind } from './probe';
import type { CvdCoefs, RtdCurve } from './rtd';
import type { PressureUnit, TempUnit } from './units';

/* ───────────── Bancada ───────────── */

export type TerminalKind = 'eletrico' | 'pneumatico' | 'plugCP' | 'plugSmartProbe' | 'plugUSB';

/** Referência global de um borne: "idDoEquipamento:idDoBorne". */
export type TerminalRef = string;

export interface TerminalDef {
  id: string;
  label: string;
  kind: TerminalKind;
  /** posição relativa ao canto superior esquerdo do equipamento (px) */
  x: number;
  y: number;
  /** cor do borne / do fio que sai dele */
  color: string;
  /** descrição curta para aria-label e dicas */
  hint: string;
}

export interface Terminal extends TerminalDef {
  ref: TerminalRef;
  deviceId: string;
}

export type DeviceType =
  | 'cappo'
  | 'oven'
  | 'tc'
  | 'rtd'
  | 'decade'
  | 'smartProbe'
  | 'txTemp'
  | 'txPress'
  | 'indicator'
  | 'valve'
  | 'supply24'
  | 'turbine'
  | 'pump'
  | 'cpModule'
  | 'pswitch'
  | 'charger'
  | 'refProbe'
  | 'gauge'
  | 'dmm'
  | 'ipConv';

export type SensorInput = 'TC' | 'Pt100';

export interface DevicePropsMap {
  cappo: Record<string, never>;
  oven: { setpoint: number; temp: number };
  tc: { tcType: TcType; inOven: boolean };
  rtd: { element: 'Pt100' | 'Pt1000'; wires: 2 | 3 | 4; grade: 'A' | 'B'; inOven: boolean };
  decade: { ohms: number };
  smartProbe: { kind: ProbeKind; coefs: CvdCoefs; inOven: boolean; tag: string };
  txTemp: {
    input: SensorInput;
    tcType: TcType;
    wires: 2 | 3;
    lo: number;
    hi: number;
    zeroErr: number;
    spanErr: number;
  };
  txPress: { lo: number; hi: number; zeroErr: number; spanErr: number };
  indicator: { input: SensorInput; tcType: TcType; wires: 2 | 3 };
  valve: { position: number };
  supply24: { on: boolean };
  turbine: { flow: number; kFactor: number };
  pump: { pressure: number; target: number; leak: boolean };
  /** fundo de escala em bar (manual: 13 faixas); abs = módulo absoluto (0 a fs bar ABS) */
  cpModule: { fs: number; abs?: boolean };
  pswitch: { close: number; open: number; closed: boolean };
  charger: Record<string, never>;
  /** sensor-padrão calibrado (Probe 1/2/3): Pt100 a 4 fios ou termopar R/S, com certificado */
  refProbe: { kind: ProbeKind; coefs: ProbeCoefs; tag: string; inOven: boolean };
  /** manômetro sob teste (só indica) */
  gauge: { fs: number; zeroErr: number; spanErr: number; res: number };
  /** multímetro digital sob teste */
  dmm: { mode: 'V' | 'mA'; zeroErr: number; spanErr: number };
  /** conversor I/P 4–20 mA → 0,2–1,0 bar (3–15 psi) */
  ipConv: { zeroErr: number; spanErr: number };
}

export type Device = {
  [K in DeviceType]: { id: string; type: K; x: number; y: number; props: DevicePropsMap[K] };
}[DeviceType];

export type DeviceOf<K extends DeviceType> = Extract<Device, { type: K }>;

export type WireKind = 'cabo' | 'mangueira' | 'plugue';

export interface Wire {
  id: string;
  a: TerminalRef;
  b: TerminalRef;
  kind: WireKind;
}

export interface Bench {
  devices: Device[];
  wires: Wire[];
  /** temperatura ambiente (°C) — também é a temperatura dos bornes do CAPPO */
  ambient: number;
}

/* ───────────── CAPPO 200 ───────────── */

export type InFn =
  | 'tc'
  | 'rtd'
  | 'ma'
  | 'v'
  | 'ohm'
  | 'escalaX'
  | 'probe'
  | 'leak'
  | 'pressure'
  | 'probeAux'
  | 'freq'
  | 'pulse';

export type OutFn =
  | 'tc'
  | 'rtd'
  | 'ma'
  | 'v'
  | 'ohm'
  | 'pressure'
  | 'freq'
  | 'pulse'
  | 'escalaX'
  | 'probeAux'
  | 'autoramp'
  | 'switch';

export type VRange = 'mV210' | 'mV2100' | 'V20';
export type Loop = 'PASSIVO' | 'ATIVO';
export type CpSlot = 'CP1' | 'CP2';

export interface ChannelCommon {
  tcType: TcType;
  rj: 'INT' | 'EXT';
  rtdCurve: RtdCurve;
  loop: Loop;
  vRange: VRange;
  ohmRange: 500 | 4000;
  cp: CpSlot;
  probe: 1 | 2 | 3;
}

export interface ChannelIn extends ChannelCommon {
  fn: InFn | null;
  wires: 3 | 4;
}

export interface ChannelOut extends ChannelCommon {
  fn: OutFn | null;
  /** valor programado na unidade-base (°C, mA, mV, Ω, Hz, pulsos ou unidade da Escala X) */
  value: number;
}

export interface ProbeCfg {
  type: ProbeKind;
  /** junta de referência (só termopar R/S) */
  rj: 'INT' | 'EXT';
  tag: string;
  A: number;
  B: number;
  C: number;
  R0: number;
}

export type RampType = 'ma' | 'v' | 'tc' | 'rtd' | 'ohm';

export interface RampCfg {
  type: RampType;
  /** termopar da rampa e junta de referência (manual 6.4: escolhidos no TIPO) */
  tcType: TcType;
  rj: 'INT' | 'EXT';
  /** loop da corrente da rampa (manual 6.4: PASSIVO/ATIVO no TIPO) */
  loop: Loop;
  start: number;
  end: number;
  step: number;
  tUp: number;
  tDown: number;
  holdHigh: number;
  holdLow: number;
  cycles: number;
}

/** manual 6.5: TIPO 200 mV, 2000 mV, 20 V ou CORRENTE (com loop PASSIVO/ATIVO) */
export type EscalaXType = VRange | 'mA';

export interface EscalaXCfg {
  type: EscalaXType;
  loop: Loop;
  /** casas decimais do display (manual: "AJUSTE PONTO DECIMAL") */
  dec: number;
  rangeLo: number;
  rangeHi: number;
  dispLo: number;
  dispHi: number;
  unit: string;
  fn: 'LINEAR' | 'QUADR.';
}

/** Cor RGB 565: r 0–31, g 0–63, b 0–31 */
export interface C565 {
  r: number;
  g: number;
  b: number;
}

export interface ChColors {
  text: C565;
  bg: C565;
  frame: C565;
  number: C565;
}

export interface Memory {
  out: ChannelOut;
}

export interface CappoConfig {
  lang: 'PT' | 'EN';
  tempUnit: TempUnit;
  pressUnit: PressureUnit;
  header: { text: string; size: 1 | 2 | 3 | 4 };
  colors: { header: ChColors; ch1: ChColors; ch2: ChColors };
  probes: [ProbeCfg, ProbeCfg, ProbeCfg];
  ramp: RampCfg;
  escalaX: EscalaXCfg;
  rjExt: { ch1: number; ch2: number };
  leakTime: number;
  batSave: { dim: number; off: number };
  protection: { password: string; locked: string[] };
  freqOutAmp: number;
  pulseIn: { mode: 'CONTIN.' | 'ONESHOT'; time: number };
  pulseOut: { mode: 'CONTIN.' | 'ONESHOT'; time: number; amp: number };
  brightness: number;
  volume: number;
  memories: (Memory | null)[];
}

export type RampPhase = 'PARADA' | 'SUBIDA' | 'PATAMAR_SUP' | 'DESCIDA' | 'PATAMAR_INF' | 'FINALIZADA';

export interface CappoRuntime {
  power: 'off' | 'boot' | 'on' | 'shutdown';
  battery: number;
  zero: Record<CpSlot, number>;
  leak: { state: 'idle' | 'running' | 'done'; remaining: number; pStart: number; pEnd: number };
  ramp: { phase: RampPhase; value: number; cycle: number; timer: number };
  sw: { state: 'OPEN' | 'CLOSED' | '—'; closeAt: number | null; openAt: number | null };
  delta: boolean;
  pulseCount: number;
  pulseTimer: number;
  idle: number;
  dimmed: boolean;
  /** histórico para o gráfico: [t, ch1, ch2] */
  history: [number, number, number][];
  clock: number;
}

export interface CappoState {
  input: ChannelIn;
  output: ChannelOut;
  config: CappoConfig;
  rt: CappoRuntime;
}

/* ───────────── Diagnóstico ───────────── */

export type Nivel = 'ok' | 'info' | 'aviso' | 'erro';

export interface Diagnostic {
  id: string;
  nivel: Nivel;
  titulo: string;
  explicacao: string;
  comoCorrigir: string;
  bornesCorretos: TerminalRef[];
  bornesEnvolvidos: TerminalRef[];
}
