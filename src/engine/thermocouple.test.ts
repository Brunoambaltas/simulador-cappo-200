import { describe, expect, it } from 'vitest';
import { TC_RANGES, TC_TYPES, tcEmf, tcTemp, tcTempInversePoly } from './thermocouple';

const TOL = 0.002;

describe('termopares NIST ITS-90 (direta)', () => {
  const cases: [Parameters<typeof tcEmf>[0], number, number][] = [
    ['K', 100, 4.096],
    ['K', 500, 20.644],
    ['K', 1000, 41.276],
    ['J', 100, 5.269],
    ['J', 400, 21.848],
    ['T', 100, 4.279],
    ['S', 1000, 9.587],
    // valores extras das tabelas NIST
    ['E', 100, 6.319],
    ['N', 100, 2.774],
    ['R', 1000, 10.506],
    ['B', 1000, 4.834],
    ['K', -100, -3.554],
    ['J', 1000, 57.953],
  ];
  it.each(cases)('%s %d °C → %d mV', (type, t, mv) => {
    expect(Math.abs(tcEmf(type, t) - mv)).toBeLessThanOrEqual(TOL);
  });
  it('0 °C → 0 mV', () => {
    for (const t of TC_TYPES) expect(Math.abs(tcEmf(t, 0))).toBeLessThan(1e-12);
  });
});

describe('termopares: ida e volta FEM → T → FEM em toda a faixa', () => {
  for (const type of TC_TYPES) {
    it(`${type}`, () => {
      const r = TC_RANGES[type];
      const lo = type === 'B' ? 50 : r.min;
      for (let t = lo; t <= r.max; t += 1) {
        const e = tcEmf(type, t);
        const t2 = tcTemp(type, e);
        expect(Math.abs(t2 - t)).toBeLessThan(0.01);
        expect(Math.abs(tcEmf(type, t2) - e)).toBeLessThan(1e-6);
      }
    });
  }
});

describe('polinômios inversos oficiais (sem refinamento) dentro do erro NIST', () => {
  // faixas de validade dos inversos NIST
  const dom: Record<string, [number, number]> = {
    J: [-210, 1200],
    K: [-200, 1372],
    T: [-200, 400],
    E: [-200, 1000],
    N: [-200, 1300],
    R: [-50, 1768],
    S: [-50, 1768],
    B: [250, 1820],
  };
  for (const type of TC_TYPES) {
    it(type, () => {
      const [a, b] = dom[type];
      let worst = 0;
      for (let t = a; t <= b; t += 2)
        worst = Math.max(worst, Math.abs(tcTempInversePoly(type, tcEmf(type, t)) - t));
      expect(worst).toBeLessThan(0.1);
    });
  }
});
