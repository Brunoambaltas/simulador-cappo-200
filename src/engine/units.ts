/** Unidades de pressão do CAPPO 200 — fator de conversão a partir de 1 bar. */
export const PRESSURE_UNITS = [
  'mbar',
  'bar',
  'kPa',
  'kg/cm²',
  'mmHg',
  'cmHg',
  'mmH2O',
  'cmH2O',
  'mH2O',
  'Torr',
  'inHg',
  'inH2O',
  'atm',
  'psi',
] as const;
export type PressureUnit = (typeof PRESSURE_UNITS)[number];

export const BAR_TO: Record<PressureUnit, number> = {
  mbar: 1000,
  bar: 1,
  kPa: 100,
  'kg/cm²': 1.0197162,
  mmHg: 750.06168,
  cmHg: 75.006168,
  mmH2O: 10197.162,
  cmH2O: 1019.7162,
  mH2O: 10.197162,
  Torr: 750.06168,
  inHg: 29.529983,
  inH2O: 401.46308,
  atm: 0.98692327,
  psi: 14.503774,
};

export const barTo = (bar: number, u: PressureUnit) => bar * BAR_TO[u];
export const toBar = (v: number, u: PressureUnit) => v / BAR_TO[u];

export type TempUnit = '°C' | '°F';
export const cToF = (c: number) => (c * 9) / 5 + 32;
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const tempOut = (c: number, u: TempUnit) => (u === '°C' ? c : cToF(c));
export const tempIn = (v: number, u: TempUnit) => (u === '°C' ? v : fToC(v));
