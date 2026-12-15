import { describe, expect, it } from 'vitest';
import { kpApply, kpKeys, kpNext } from './keypad';

const type = (keys: string[]) => keys.reduce(kpApply, '');

describe('teclado numérico do modo guiado', () => {
  it.each([
    [100.021, 3, false],
    [0, 3, false],
    [-200, 1, false],
    [0.0039095, 5, true],
    [-5.802e-7, 5, true],
    [-4.27e-12, 5, true],
    [100, 5, true],
  ])('digita %s', (v, d, exp) => {
    const t = type(kpKeys(v, d, exp));
    expect(Number(t)).toBeCloseTo(v, 15);
    expect(kpNext(t, v, d, exp)).toBe('E');
    expect(kpNext('', v, d, exp)).toBe(kpKeys(v, d, exp)[0]);
    expect(kpNext('9', v, d, exp)).toBe('C');
  });
});
