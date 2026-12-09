import { describe, expect, it } from 'vitest';
import { brasilia, buildDate } from './remote';

describe('versão em horário de Brasília', () => {
  it('converte UTC para Brasília (UTC−3)', () => {
    expect(brasilia('2026-12-09T01:05:00.000Z')).toBe('08/12/2026 às 22:05 (horário de Brasília)');
  });
  it('aceita o carimbo antigo "AAAA-MM-DD HH:MM" (UTC)', () => {
    expect(buildDate('2026-12-09 00:50').toISOString()).toBe('2026-12-09T00:50:00.000Z');
    expect(brasilia('2026-12-09 00:50')).toBe('08/12/2026 às 21:50 (horário de Brasília)');
  });
});
