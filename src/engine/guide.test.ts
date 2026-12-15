import { describe, expect, it } from 'vitest';
import { defaultCappo } from './cappo';
import { diagnose } from './diagnose';
import { evaluate } from './evaluate';
import { applyStep, buildGuide, stepDone } from './guide';
import { SCENARIOS } from './scenarios';

describe('modo guiado', () => {
  for (const sc of SCENARIOS)
    it(`${sc.title}: "Me mostra" em todos os passos monta tudo sem erro`, () => {
      const g = buildGuide(sc.id, defaultCappo())!;
      expect(g.steps[g.steps.length - 1].kind).toBe('final');
      let { bench, cappo } = g.start;
      for (const step of g.steps.slice(0, -1)) {
        expect(stepDone(step, cappo, evaluate(bench, cappo).nets)).toBe(false);
        ({ bench, cappo } = applyStep(step, bench, cappo));
        expect(stepDone(step, cappo, evaluate(bench, cappo).nets)).toBe(true);
        expect(step.text.length).toBeGreaterThan(5);
      }
      const ev = evaluate(bench, cappo);
      expect(
        diagnose(bench, cappo, ev)
          .filter((d) => d.nivel === 'erro')
          .map((d) => d.titulo),
      ).toEqual([]);
    });
  it('textos dos passos de fio citam equipamento e borne do CAPPO', () => {
    const g = buildGuide('s22', defaultCappo())!;
    expect(g.steps.slice(0, 3).map((s) => s.text)).toEqual([
      'Ligue “RTD A” do Indicador de temperatura (TI) ao Borne 3 da SAÍDA.',
      'Ligue “RTD A” do Indicador de temperatura (TI) ao Borne 3 da SAÍDA.',
      'Ligue “RTD B” do Indicador de temperatura (TI) ao Borne 1 da SAÍDA.',
    ]);
  });
});
