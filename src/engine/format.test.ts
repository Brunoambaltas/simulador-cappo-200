import { describe, expect, it } from 'vitest';
import { br, formatValue, quantize, rng, withNoise } from './format';
import { barTo, toBar } from './units';

describe('formatação', () => {
  it('nunca mostra −0', () => {
    expect(formatValue(-0.0001, 0.001)).toBe('0.000');
    expect(formatValue(-0, 0.01)).toBe('0.00');
    expect(br(-0.001, 2)).toBe('0,00');
    expect(formatValue(-0.0006, 0.001)).toBe('-0.001');
  });
  it('resoluções', () => {
    expect(formatValue(12.3456789, 0.0001)).toBe('12.3457');
    expect(formatValue(1234.5, 0.1)).toBe('1234.5');
    expect(quantize(-0.0004, 0.001)).toBe(0);
  });
  it('ruído fica no último dígito', () => {
    const r = rng(42);
    for (let i = 0; i < 500; i++) expect(Math.abs(withNoise(10, 0.001, r) - 10)).toBeLessThanOrEqual(0.0012);
  });
  it('unidades de pressão', () => {
    expect(barTo(1, 'psi')).toBeCloseTo(14.5038, 3);
    expect(toBar(101.325, 'kPa')).toBeCloseTo(1.01325, 6);
    expect(barTo(1.01325, 'atm')).toBeCloseTo(1, 4);
  });
});
