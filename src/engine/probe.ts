/**
 * Probes (sensores-padrão calibrados) — manual CAPPO 200, itens 6.3 e 7.8.
 *
 * Cada Probe 1/2/3 é do tipo Pt100 IEC (ligação sempre a 4 fios) ou termopar tipo R ou S
 * (bornes 2 + / 3 −, junta de referência interna ou externa). Os coeficientes vêm do
 * certificado de calibração do sensor:
 *  - Pt100: Callendar–Van Dusen  R(t) = R0·[1 + A·t + B·t² + C·(t − 100)·t³]  (C só abaixo de 0 °C);
 *  - Termopar R/S: função de desvio  ΔE(t) = A + B·t + C·t²  (mV), somada à tabela ITS-90:
 *    E_sensor(t) = E_ITS90(t) + ΔE(t).
 * Com os coeficientes do certificado, o CAPPO lineariza pela curva própria do sensor
 * e elimina o erro de calibração.
 */
import { cvdResistance, cvdTemperature, type CvdCoefs } from './rtd';
import { tcEmf, tcTemp } from './thermocouple';

export type ProbeKind = 'Pt100' | 'TC R' | 'TC S';
export const PROBE_KINDS: ProbeKind[] = ['Pt100', 'TC R', 'TC S'];

export interface ProbeCoefs {
  A: number;
  B: number;
  C: number;
  R0: number;
}

export const probeTcType = (k: ProbeKind) => (k === 'TC R' ? 'R' : 'S') as 'R' | 'S';

/** ΔE(t) em mV. */
export const tcDeviation = (c: ProbeCoefs, t: number) => c.A + c.B * t + c.C * t * t;

/** FEM real (mV, junta fria a 0 °C) de um termopar R/S com função de desvio. */
export function probeTcEmf(kind: ProbeKind, c: ProbeCoefs, t: number): number {
  return tcEmf(probeTcType(kind), t) + tcDeviation(c, t);
}

/** Temperatura a partir da FEM (mV, ref. 0 °C) usando a curva própria do sensor. */
export function probeTcTemp(kind: ProbeKind, c: ProbeCoefs, mv: number): number {
  const type = probeTcType(kind);
  let t = tcTemp(type, mv);
  for (let i = 0; i < 12; i++) {
    const next = tcTemp(type, mv - tcDeviation(c, t));
    if (Math.abs(next - t) < 1e-9) return next;
    t = next;
  }
  return t;
}

const cvd = (c: ProbeCoefs): CvdCoefs => ({ A: c.A, B: c.B, C: c.C, R0: c.R0 });
export const probePtResistance = (c: ProbeCoefs, t: number) => cvdResistance(cvd(c), t);
export const probePtTemp = (c: ProbeCoefs, r: number) => cvdTemperature(cvd(c), r);

/** Coeficientes "nominais" (sem correção): IEC 60751 para Pt100, desvio zero para TC. */
export function nominalCoefs(kind: ProbeKind): ProbeCoefs {
  return kind === 'Pt100'
    ? { A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12, R0: 100 }
    : { A: 0, B: 0, C: 0, R0: 0 };
}

/** Certificado de exemplo de um sensor-padrão real (difere um pouco do nominal). */
export function certificateCoefs(kind: ProbeKind): ProbeCoefs {
  switch (kind) {
    case 'Pt100':
      return { A: 3.9095e-3, B: -5.802e-7, C: -4.27e-12, R0: 100.021 };
    case 'TC S':
      return { A: 2.1e-3, B: 1.95e-5, C: -6.0e-9, R0: 0 };
    case 'TC R':
      return { A: -1.6e-3, B: 1.62e-5, C: -4.5e-9, R0: 0 };
  }
}

export const sameCoefs = (a: ProbeCoefs, b: ProbeCoefs, kind: ProbeKind) => {
  const near = (x: number, y: number) => Math.abs(x - y) <= Math.max(Math.abs(y) * 1e-4, 1e-15);
  return near(a.A, b.A) && near(a.B, b.B) && near(a.C, b.C) && (kind !== 'Pt100' || near(a.R0, b.R0));
};
