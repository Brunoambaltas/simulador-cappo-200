/** Troca do número de fios da Pt100 ligada na ENTRADA: refaz as ligações do manual (5.1). */
import { C } from './catalog';
import type { Bench, CappoState, Wire } from './types';

let n = 0;
const cabo = (a: string, b: string): Wire => ({
  id: `rw${Date.now().toString(36)}${++n}`,
  a,
  b,
  kind: 'cabo',
});

/** ligações padrão de cada número de fios (manual 5.1) */
export function rtdWiring(id: string, wires: 2 | 3 | 4): Wire[] {
  if (wires === 4)
    return [
      cabo(`${id}:A1`, C('in1')),
      cabo(`${id}:A2`, C('in2')),
      cabo(`${id}:B1`, C('in3')),
      cabo(`${id}:B2`, C('in4')),
    ];
  if (wires === 3)
    return [cabo(`${id}:A1`, C('in1')), cabo(`${id}:A2`, C('in2')), cabo(`${id}:B1`, C('in3'))];
  // 2 fios: sensor entre 2 e 3 com jumper unindo 1 e 2
  return [cabo(`${id}:A1`, C('in2')), cabo(`${id}:B1`, C('in3')), cabo(C('in1'), C('in2'))];
}

const IN = [1, 2, 3, 4].map((k) => C(`in${k}`));

/**
 * Se a Pt100 `id` está ligada na ENTRADA do CAPPO, troca seus fios pelos do novo número de fios
 * e ajusta a Entrada (4 fios → 4 FIOS; 3 ou 2 fios → 3 FIOS). Senão devolve null.
 */
export function rewireRtd(
  bench: Bench,
  cappo: CappoState,
  id: string,
  wires: 2 | 3 | 4,
): { bench: Bench; cappo: CappoState } | null {
  const mine = (r: string) => r.startsWith(`${id}:`);
  const onInput = bench.wires.some((w) => (mine(w.a) && IN.includes(w.b)) || (mine(w.b) && IN.includes(w.a)));
  if (!onInput) return null;
  const jumper12 = (w: Wire) =>
    (w.a === C('in1') && w.b === C('in2')) || (w.a === C('in2') && w.b === C('in1'));
  const kept = bench.wires.filter((w) => !mine(w.a) && !mine(w.b) && !jumper12(w));
  const inp = cappo.input;
  const fixInput = inp.fn === 'rtd' || inp.fn === null;
  return {
    bench: { ...bench, wires: [...kept, ...rtdWiring(id, wires)] },
    cappo: fixInput ? { ...cappo, input: { ...inp, wires: wires === 4 ? 4 : 3 } } : cappo,
  };
}

const OUT = [1, 2, 3, 4].map((k) => C(`out${k}`));

/** ligação da entrada Pt100 de um indicador/transmissor na SAÍDA do CAPPO (simulação entre 3 e 1) */
export function instrumentRtdWiring(id: string, wires: 2 | 3): Wire[] {
  const w = [cabo(`${id}:i+`, C('out3'))];
  if (wires === 3) w.push(cabo(`${id}:ia`, C('out3')));
  w.push(cabo(`${id}:i-`, C('out1')));
  return w;
}

/**
 * Indicador ou transmissor com entrada Pt100 ligada na SAÍDA do CAPPO: trocar 2/3 fios refaz
 * as ligações (RTD A no borne 3 — os dois vermelhos juntos a 3 fios — e RTD B no borne 1).
 * Os fios do loop 4–20 mA do transmissor ficam como estão. Sem ligação na SAÍDA devolve null.
 */
export function rewireInstrument(bench: Bench, id: string, wires: 2 | 3): Bench | null {
  const sensor = (r: string) => [`${id}:i+`, `${id}:ia`, `${id}:i-`].includes(r);
  const onOutput = bench.wires.some(
    (w) => (sensor(w.a) && OUT.includes(w.b)) || (sensor(w.b) && OUT.includes(w.a)),
  );
  if (!onOutput) return null;
  const kept = bench.wires.filter((w) => !sensor(w.a) && !sensor(w.b));
  return { ...bench, wires: [...kept, ...instrumentRtdWiring(id, wires)] };
}
