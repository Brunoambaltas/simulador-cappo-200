/** Conferência do simulador contra o manual do CAPPO 200 (faixas, resoluções e funções). */
import { describe, expect, it } from 'vitest';
import { defaultCappo, freqRes, PRESS_MODULES, rampSpec } from './cappo';
import { evaluate, pressureResolution } from './evaluate';
import { RTD_RANGES } from './rtd';
import { SCENARIOS } from './scenarios';
import { tcEmf } from './thermocouple';
import { tickCappo } from './tick';
import type { CappoState } from './types';

const loopback = () => SCENARIOS.find((s) => s.id === 's10')!.build('full', defaultCappo());
const on = (c: CappoState): CappoState => ({ ...c, rt: { ...c.rt, power: 'on' } });

describe('manual do CAPPO 200', () => {
  it('Cu10 com resolução de 0,1 °C (manual 3)', () => {
    expect(RTD_RANGES.Cu10.res).toBe(0.1);
  });

  it('frequência: 0,001 Hz até 999 Hz, 0,01 Hz até 9999 Hz, 0,1 Hz até 50 kHz', () => {
    expect(freqRes(500)).toBe(0.001);
    expect(freqRes(5000)).toBe(0.01);
    expect(freqRes(20000)).toBe(0.1);
  });

  it('módulos de pressão: 13 faixas e resoluções da tabela do manual', () => {
    expect(PRESS_MODULES).toHaveLength(13);
    expect(pressureResolution(0.1, 'mbar')).toBeCloseTo(0.001, 12);
    expect(pressureResolution(2, 'mbar')).toBeCloseTo(0.01, 12);
    expect(pressureResolution(20, 'mbar')).toBeCloseTo(0.1, 12);
    expect(pressureResolution(40, 'mbar')).toBeCloseTo(1, 12);
    expect(pressureResolution(1000, 'mbar')).toBeCloseTo(10, 12);
  });

  it('módulo absoluto soma a pressão atmosférica', () => {
    const r = SCENARIOS[8].build('full', defaultCappo());
    const rel = evaluate(r.bench, r.cappo).ch1.value;
    r.bench.devices = r.bench.devices.map((d) =>
      d.type === 'cpModule' ? { ...d, props: { fs: 20, abs: true } } : d,
    );
    const abs = evaluate(r.bench, r.cappo).ch1.value;
    expect(abs - rel).toBeCloseTo(1.01325, 4);
  });

  it('Autorampa em termopar usa o TC e a junta escolhidos no TIPO (não os da Saída)', () => {
    const { bench, cappo } = loopback();
    const c = on({
      ...cappo,
      output: { ...cappo.output, fn: 'autoramp', tcType: 'J', rj: 'EXT' },
      config: {
        ...cappo.config,
        ramp: { ...cappo.config.ramp, type: 'tc', tcType: 'K', rj: 'INT', start: 100, end: 200 },
      },
    });
    const mV = evaluate(bench, c).ch1.value;
    expect(mV).toBeCloseTo(tcEmf('K', 100) - tcEmf('K', bench.ambient), 2);
    expect(rampSpec(c.config.ramp)).toMatchObject({ min: -270, max: 1372 });
  });

  it('Escala X na Saída em 2000 mV gera o mV da escala', () => {
    const { bench, cappo } = loopback();
    const c = on({
      ...cappo,
      input: { ...cappo.input, fn: 'v', vRange: 'mV2100' },
      output: { ...cappo.output, fn: 'escalaX', value: 50 },
      config: {
        ...cappo.config,
        escalaX: {
          ...cappo.config.escalaX,
          type: 'mV2100',
          rangeLo: 0,
          rangeHi: 1000,
          dispLo: 0,
          dispHi: 100,
        },
      },
    });
    expect(evaluate(bench, c).ch1.value).toBeCloseTo(500, 1);
  });

  it('Escala X na Entrada em 200 mV converte para a unidade e usa o ponto decimal', () => {
    const { bench, cappo } = loopback();
    const c = on({
      ...cappo,
      input: { ...cappo.input, fn: 'escalaX' },
      output: { ...cappo.output, fn: 'v', vRange: 'mV210', value: 100 },
      config: {
        ...cappo.config,
        escalaX: {
          ...cappo.config.escalaX,
          type: 'mV210',
          dec: 3,
          rangeLo: 0,
          rangeHi: 200,
          dispLo: 0,
          dispHi: 10,
          unit: 'm/s',
        },
      },
    });
    const ch1 = evaluate(bench, c).ch1;
    expect(ch1.value).toBeCloseTo(5, 3);
    expect(ch1.res).toBeCloseTo(0.001, 12);
    expect(ch1.unit).toBe('m/s');
  });

  it('bateria: desliga em 3,1 V (manual 6.9)', () => {
    const { bench, cappo } = loopback();
    const c = on({ ...cappo, rt: { ...cappo.rt, battery: 3.12 } });
    const ev = evaluate(bench, c);
    expect(tickCappo(c, bench, ev, 0.1).rt.power).toBe('on');
    const low = { ...c, rt: { ...c.rt, battery: 3.1 } };
    expect(tickCappo(low, bench, ev, 0.1).rt.power).toBe('shutdown');
  });
});
