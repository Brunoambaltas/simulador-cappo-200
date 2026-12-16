import { describe, expect, it } from 'vitest';
import { defaultCappo } from './cappo';
import { diagnose } from './diagnose';
import { evaluate } from './evaluate';
import { rewireInstrument, rewireRtd } from './rewire';
import { SCENARIOS } from './scenarios';
import type { Bench, CappoState } from './types';

const setWires = (b: Bench, n: 2 | 3 | 4): Bench => ({
  ...b,
  devices: b.devices.map((d) => (d.type === 'rtd' ? { ...d, props: { ...d.props, wires: n } } : d)),
});

describe('Pt100 no cenário: trocar 2/3/4 fios já refaz as ligações', () => {
  for (const id of ['s2', 's19', 's20']) {
    it(`${id}: 4 → 3 → 2 → 4 fios sempre lê sem erro`, () => {
      let { bench, cappo } = SCENARIOS.find((s) => s.id === id)!.build('full', defaultCappo());
      for (const n of [4, 3, 2, 3, 4] as const) {
        const r = rewireRtd(setWires(bench, n), cappo, 'rtd1', n)!;
        expect(r).not.toBeNull();
        bench = r.bench;
        cappo = r.cappo as CappoState;
        expect(cappo.input.wires).toBe(n === 4 ? 4 : 3);
        const ev = evaluate(bench, cappo);
        expect(ev.ch1.status).toBe('ok');
        expect(ev.ch1.value).toBeGreaterThan(20);
        const erros = diagnose(bench, cappo, ev).filter((d) => d.nivel === 'erro' || d.nivel === 'aviso');
        expect(erros.map((d) => d.titulo)).toEqual([]);
      }
    });
  }
  it('Pt100 solta (fora da ENTRADA) não é ligada sozinha', () => {
    const { bench, cappo } = SCENARIOS.find((s) => s.id === 's2')!.build('equip', defaultCappo());
    expect(rewireRtd(bench, cappo, 'rtd1', 3)).toBeNull();
  });
});

describe('indicador e transmissor Pt100 na SAÍDA: trocar 2/3 fios refaz as ligações', () => {
  for (const id of ['s6', 's22', 's23']) {
    it(`${id}: 2 → 3 → 2 fios sempre lê sem erro`, () => {
      const sc = SCENARIOS.find((s) => s.id === id)!.build('full', defaultCappo());
      let bench = sc.bench;
      const cappo = sc.cappo;
      const inst = bench.devices.find((d) => d.type === 'indicator' || d.type === 'txTemp')!;
      for (const n of [3, 2, 3, 2] as const) {
        const withN: Bench = {
          ...bench,
          devices: bench.devices.map((d) =>
            d.id === inst.id ? { ...d, props: { ...d.props, wires: n } } : d,
          ),
        } as Bench;
        bench = rewireInstrument(withN, inst.id, n)!;
        expect(bench).not.toBeNull();
        const ev = evaluate(bench, cappo);
        const erros = diagnose(bench, cappo, ev).filter((d) => d.nivel === 'erro' || d.nivel === 'aviso');
        expect(erros.map((d) => d.titulo)).toEqual([]);
        // o loop 4–20 mA do transmissor continua ligado
        if (inst.type === 'txTemp') expect(ev.ch1.value).toBeGreaterThan(3.9);
      }
    });
  }
});
