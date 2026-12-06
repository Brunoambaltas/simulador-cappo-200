import { describe, expect, it } from 'vitest';
import { astmTolerance, RTD_CURVES, RTD_RANGES, rtdResistance, rtdTemperature } from './rtd';

describe('RTD Callendar–Van Dusen', () => {
  it.each([
    [0, 100.0],
    [100, 138.506],
    [-100, 60.256],
    [-200, 18.52],
    [850, 390.481],
  ])('Pt100 α 0,00385: %d °C → %d Ω', (t, r) => {
    expect(Math.abs(rtdResistance('Pt100 IEC', t) - r)).toBeLessThanOrEqual(0.005);
  });
  it('Pt1000 = 10 × Pt100', () => {
    expect(rtdResistance('Pt1000 IEC', 100)).toBeCloseTo(1385.055, 2);
  });
  it('Ni120 0 °C = 120 Ω; Cu10 25 °C ≈ 10 Ω', () => {
    expect(rtdResistance('Ni120', 0)).toBeCloseTo(120, 6);
    expect(rtdResistance('Cu10', 25)).toBeCloseTo(10.0, 2);
  });
  for (const c of RTD_CURVES) {
    it(`ida e volta ${c}`, () => {
      const { min, max } = RTD_RANGES[c];
      for (let t = min; t <= max; t += 0.5) {
        expect(Math.abs(rtdTemperature(c, rtdResistance(c, t)) - t)).toBeLessThan(0.001);
      }
    });
  }
  it('tolerância ASTM', () => {
    expect(astmTolerance('A', 100)).toBeCloseTo(0.3, 6);
    expect(astmTolerance('B', -100)).toBeCloseTo(0.67, 6);
  });
});
