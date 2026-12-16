import { describe, expect, it } from 'vitest';
import { defaultCappo } from './cappo';
import { diagnose } from './diagnose';
import { evaluate } from './evaluate';
import { rewireRtd } from './rewire';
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
