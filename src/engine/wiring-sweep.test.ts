import { expect, test } from 'vitest';
import { defaultCappo } from './cappo';
import { C, CAPPO_ID, splitRef } from './catalog';
import { diagnose } from './diagnose';
import { evaluate } from './evaluate';
import { SCENARIOS } from './scenarios';
import { tickBench, tickCappo } from './tick';
import type { Bench, CappoState } from './types';
function run(bench: Bench, cappo: CappoState, seconds: number) {
  let b = bench,
    c = cappo;
  for (let t = 0; t < seconds; t += 0.1) {
    const ev = evaluate(b, c);
    b = tickBench(b, ev, 0.1);
    c = tickCappo(c, b, ev, 0.1);
  }
  return { bench: b, cappo: c, ev: evaluate(b, c) };
}
const bornes = ['in1', 'in2', 'in3', 'in4', 'out1', 'out2', 'out3', 'out4'];
/**
 * Varredura de posições: cada fio que vai ao CAPPO é movido para todos os outros bornes, e cada par
 * de fios é trocado entre si. Toda ligação errada precisa gerar erro ou aviso no Assistente; só podem
 * passar em silêncio as ligações equivalentes (mesmo lado da RTD, contato sem polaridade, jumper 1-2).
 */
test('nenhuma ligação errada passa sem aviso no Assistente', { timeout: 300_000 }, () => {
  const lines: string[] = [];
  for (const sc of SCENARIOS) {
    const f = sc.build('full', defaultCappo());
    f.bench.wires.forEach((w, wi) => {
      for (const end of ['a', 'b'] as const) {
        const [dev, tid] = splitRef(w[end]);
        const other = w[end === 'a' ? 'b' : 'a'];
        if (dev !== CAPPO_ID || !bornes.includes(tid) || splitRef(other)[0] === CAPPO_ID) continue;
        for (const nb of bornes) {
          if (nb === tid) continue;
          const wires = f.bench.wires.map((x, i) => (i === wi ? { ...x, [end]: C(nb) } : x));
          // ligação equivalente? se já existe um fio do mesmo equipamento para nb, ignorar duplicata
          const r = run({ ...f.bench, wires }, f.cappo, 2);
          const d = diagnose(r.bench, r.cappo, r.ev);
          const bad = d.filter((x) => x.nivel === 'erro' || x.nivel === 'aviso');
          if (!bad.length) {
            lines.push(
              `${sc.title} | ${other} : ${tid} -> ${nb} | ch1=${r.ev.ch1.status} ${r.ev.ch1.value?.toFixed?.(3)} | ${d.map((x) => x.nivel + ':' + x.titulo).join('; ')}`,
            );
          }
        }
      }
    });
  }
  // trocas: as pontas no CAPPO de dois fios trocadas entre si
  for (const sc of SCENARIOS) {
    const f = sc.build('full', defaultCappo());
    const ends = f.bench.wires.flatMap((w, wi) =>
      (['a', 'b'] as const)
        .filter(
          (e) =>
            splitRef(w[e])[0] === CAPPO_ID &&
            bornes.includes(splitRef(w[e])[1]) &&
            splitRef(w[e === 'a' ? 'b' : 'a'])[0] !== CAPPO_ID,
        )
        .map((e) => ({ wi, e, ref: w[e], other: w[e === 'a' ? 'b' : 'a'] })),
    );
    for (let i = 0; i < ends.length; i++)
      for (let j = i + 1; j < ends.length; j++) {
        const x = ends[i],
          y = ends[j];
        if (x.ref === y.ref) continue;
        const wires = f.bench.wires.map((w, k) => {
          let n = { ...w };
          if (k === x.wi) n = { ...n, [x.e]: y.ref };
          if (k === y.wi) n = { ...n, [y.e]: x.ref };
          return n;
        });
        const r = run({ ...f.bench, wires }, f.cappo, 2);
        const d = diagnose(r.bench, r.cappo, r.ev);
        if (!d.some((q) => q.nivel === 'erro' || q.nivel === 'aviso'))
          lines.push(
            `TROCA ${sc.title} | ${x.other}<->${y.other} (${splitRef(x.ref)[1]}/${splitRef(y.ref)[1]}) | ch1=${r.ev.ch1.status} ${r.ev.ch1.value?.toFixed?.(3)} | ${d.map((q) => q.nivel + ':' + q.titulo).join('; ')}`,
          );
      }
  }
  const allowed = [
    /^19\..*rtd1:A1 : in2 -> in1/,
    /^TROCA .*rtd1:A1<->rtd1:A2/,
    /^TROCA .*rtd1:B1<->rtd1:B2/,
    /^TROCA .*std1:A1<->std1:A2/,
    /^TROCA .*std1:B1<->std1:B2/,
    /^TROCA .*ps1:C<->ps1:NA/,
    /^TROCA .*rtd1:A1<->rtd1:B1 \(in2\/in3\)/,
    /^TROCA .*rd1:a<->rd1:a/,
    /^TROCA .*rd1:b<->rd1:b/,
  ];
  expect(lines.filter((l) => !allowed.some((r) => r.test(l)))).toEqual([]);
});
