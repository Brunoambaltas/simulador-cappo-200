/**
 * Termorresistências.
 *
 * Platina — Callendar–Van Dusen (IEC 60751 / ASTM E1137):
 *   R(t) = R0·[1 + A·t + B·t² + C·(t − 100)·t³]   (o termo C só vale para t < 0 °C)
 *
 * Coeficientes:
 *  - Pt100 IEC / Pt1000 IEC (α = 0,00385): A = 3,9083e-3, B = −5,775e-7, C = −4,183e-12
 *  - Pt100 JIS (α = 0,003916, JIS C1604-1981): A = 3,9739e-3, B = −5,870e-7, C = −4,4e-12
 *  - Pt100 SAMA (α = 0,003923, SAMA RC-4-1966): A = 3,9787e-3, B = −5,8686e-7, C = −4,167e-12
 *
 * Cobre Cu10 (α = 0,00427, 10 Ω a 25 °C): R(t) = 9,0350·(1 + 0,00427·t)  (linear, curva de uso industrial)
 * Níquel Ni120 (Edison curva 7 / DIN 43760 com R0 = 120 Ω):
 *   R(t) = R0·(1 + 5,485e-3·t + 6,650e-6·t² + 2,805e-11·t⁴ − 2,000e-17·t⁶)
 *
 * A inversa é calculada por Newton com salvaguarda de bisseção.
 */

export type RtdCurve = 'Pt100 IEC' | 'Pt100 JIS' | 'Pt100 SAMA' | 'Pt1000 IEC' | 'Cu10' | 'Ni120';
export const RTD_CURVES: RtdCurve[] = ['Pt100 IEC', 'Pt100 JIS', 'Pt100 SAMA', 'Pt1000 IEC', 'Cu10', 'Ni120'];

export interface CvdCoefs {
  A: number;
  B: number;
  C: number;
  R0: number;
}

export const CVD_IEC: CvdCoefs = { A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12, R0: 100 };
const CVD_JIS: CvdCoefs = { A: 3.9739e-3, B: -5.87e-7, C: -4.4e-12, R0: 100 };
const CVD_SAMA: CvdCoefs = { A: 3.9787e-3, B: -5.8686e-7, C: -4.167e-12, R0: 100 };

export const RTD_RANGES: Record<RtdCurve, { min: number; max: number; res: number }> = {
  'Pt100 IEC': { min: -200, max: 850, res: 0.01 },
  'Pt100 JIS': { min: -200, max: 600, res: 0.01 },
  'Pt100 SAMA': { min: -200, max: 600, res: 0.01 },
  'Pt1000 IEC': { min: -200, max: 600, res: 0.01 },
  Cu10: { min: -100, max: 260, res: 0.01 },
  Ni120: { min: -80, max: 260, res: 0.01 },
};

export function cvdResistance(k: CvdCoefs, t: number): number {
  const c = t < 0 ? k.C : 0;
  return k.R0 * (1 + k.A * t + k.B * t * t + c * (t - 100) * t * t * t);
}

function invert(f: (t: number) => number, r: number, lo: number, hi: number, guess: number): number {
  let t = guess;
  for (let i = 0; i < 40; i++) {
    const e = f(t) - r;
    if (Math.abs(e) < 1e-10) return t;
    const d = (f(t + 1e-4) - f(t - 1e-4)) / 2e-4;
    if (!(d > 0)) break;
    const n = t - e / d;
    if (!Number.isFinite(n)) break;
    t = n;
  }
  if (Math.abs(f(t) - r) < 1e-8) return t;
  let a = lo;
  let b = hi;
  for (let i = 0; i < 200; i++) {
    const m = (a + b) / 2;
    if (f(m) < r) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

export function cvdTemperature(k: CvdCoefs, r: number): number {
  // estimativa inicial: solução quadrática para t ≥ 0
  const disc = k.A * k.A - 4 * k.B * (1 - r / k.R0);
  const guess = disc > 0 ? (-k.A + Math.sqrt(disc)) / (2 * k.B) : (r / k.R0 - 1) / k.A;
  return invert((t) => cvdResistance(k, t), r, -260, 1000, guess);
}

function coefsOf(curve: RtdCurve): CvdCoefs | null {
  switch (curve) {
    case 'Pt100 IEC':
      return CVD_IEC;
    case 'Pt1000 IEC':
      return { ...CVD_IEC, R0: 1000 };
    case 'Pt100 JIS':
      return CVD_JIS;
    case 'Pt100 SAMA':
      return CVD_SAMA;
    default:
      return null;
  }
}

const cu10 = (t: number) => 9.035 * (1 + 0.00427 * t);
const ni120 = (t: number) => 120 * (1 + 5.485e-3 * t + 6.65e-6 * t * t + 2.805e-11 * t ** 4 - 2e-17 * t ** 6);

export function rtdResistance(curve: RtdCurve, t: number): number {
  const k = coefsOf(curve);
  if (k) return cvdResistance(k, t);
  return curve === 'Cu10' ? cu10(t) : ni120(t);
}

export function rtdTemperature(curve: RtdCurve, r: number): number {
  const k = coefsOf(curve);
  if (k) return cvdTemperature(k, r);
  const f = curve === 'Cu10' ? cu10 : ni120;
  return invert(f, r, -150, 320, 25);
}

/** Tolerância ASTM E1137 (°C) para grau A ou B. */
export function astmTolerance(grade: 'A' | 'B', t: number): number {
  return grade === 'A' ? 0.13 + 0.0017 * Math.abs(t) : 0.25 + 0.0042 * Math.abs(t);
}
