import { describe, expect, it } from 'vitest';
import { defaultCappo } from './cappo';
import { C } from './catalog';
import { diagnose } from './diagnose';
import { evaluate } from './evaluate';
import { SCENARIOS } from './scenarios';
import type { Bench } from './types';

/** Manual 8.10: contato seco (pressostato) entre os bornes 1 e 2 da SAÍDA. */
describe('Switch Teste — posição dos fios do pressostato', () => {
  const base = SCENARIOS.find((s) => s.id === 's8')!.build('full', defaultCappo());
  const bornes = ['in1', 'in2', 'in3', 'in4', 'out1', 'out2', 'out3', 'out4'];
  const withContact = (c: string, na: string, closed: boolean): Bench => ({
    ...base.bench,
    devices: base.bench.devices.map((d) =>
      d.type === 'pswitch' ? ({ ...d, props: { ...d.props, closed } } as typeof d) : d,
    ),
    wires: [
      ...base.bench.wires.filter((w) => !w.a.startsWith('ps1:C') && !w.a.startsWith('ps1:NA')),
      { id: 'xc', a: 'ps1:C', b: C(c), kind: 'cabo' },
      { id: 'xn', a: 'ps1:NA', b: C(na), kind: 'cabo' },
    ],
  });
  for (const c of bornes)
    for (const na of bornes) {
      if (c === na) continue;
      const right = [c, na].sort().join() === 'out1,out2';
      it(`C→${c} NA→${na}: ${right ? 'funciona' : 'não funciona e o Assistente aponta erro'}`, () => {
        const open = evaluate(withContact(c, na, false), base.cappo);
        const shut = evaluate(withContact(c, na, true), base.cappo);
        const works = open.out.switchClosed === false && shut.out.switchClosed === true;
        expect(works).toBe(right);
        const errs = diagnose(withContact(c, na, false), base.cappo, open).filter((d) => d.nivel === 'erro');
        expect(errs.length > 0).toBe(!right);
      });
    }
});
