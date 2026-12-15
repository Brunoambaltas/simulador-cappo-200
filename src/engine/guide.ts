/**
 * Modo guiado: transforma um cenário em passos (ligar cada fio, ligar o CAPPO, configurar Entrada,
 * Saída e Config) que o simulador confere sozinho a cada mudança. "Me mostra" executa o passo.
 */
import { CAPPO_ID, specOf, splitRef, terminalsOf } from './catalog';
import type { Nets } from './network';
import { SCENARIOS, type Scenario } from './scenarios';
import type { Bench, CappoState, Device, Wire } from './types';

export type GuideStep =
  | { kind: 'wire'; wire: Wire; text: string; detail: string }
  | { kind: 'power'; text: string; detail: string }
  | { kind: 'in' | 'out'; target: Record<string, unknown>; text: string; detail: string }
  | { kind: 'config'; target: Record<string, unknown>; text: string; detail: string }
  | { kind: 'final'; text: string; detail: string };

export interface Guide {
  scenario: Scenario;
  steps: GuideStep[];
  /** bancada/CAPPO de partida (só os equipamentos) */
  start: { bench: Bench; cappo: CappoState };
}

function termName(bench: Bench, ref: string): string {
  const [devId, tid] = splitRef(ref);
  const d = bench.devices.find((x) => x.id === devId) as Device | undefined;
  if (!d) return ref;
  const t = terminalsOf(d).find((x) => x.ref === ref);
  if (devId === CAPPO_ID) return t?.hint ?? tid;
  return `“${t?.label ?? tid}” do ${specOf(d.type).short}`;
}

function wireText(bench: Bench, w: Wire): { text: string; detail: string } {
  const a = termName(bench, w.a);
  const b = termName(bench, w.b);
  const [da] = splitRef(w.a);
  const [db] = splitRef(w.b);
  if (w.kind === 'mangueira')
    return { text: `Ligue a mangueira: ${a} → ${b}.`, detail: 'Toque numa tomada e depois na outra.' };
  if (w.kind === 'plugue')
    return { text: `Encaixe o plugue: ${a} → ${b}.`, detail: 'Toque no plugue e depois no conector.' };
  if (da === CAPPO_ID && db === CAPPO_ID)
    return { text: `Coloque um jumper entre o ${a} e o ${b}.`, detail: 'Toque num borne e depois no outro.' };
  // o borne do CAPPO por último: "RTD A do indicador → Borne 3 da SAÍDA"
  const [x, y] = da === CAPPO_ID ? [b, a] : [a, b];
  return { text: `Ligue ${x} ao ${y}.`, detail: 'Toque no primeiro borne (que pisca) e depois no segundo.' };
}

const diff = (want: Record<string, unknown>, base: Record<string, unknown>, skip: string[] = []) =>
  Object.fromEntries(
    Object.keys(want)
      .filter((k) => !skip.includes(k) && JSON.stringify(want[k]) !== JSON.stringify(base[k]))
      .map((k) => [k, want[k]]),
  );

const stepFor = (sc: Scenario, re: RegExp) => sc.steps.find((s) => re.test(s));

export function buildGuide(id: string, base: CappoState): Guide | null {
  const sc = SCENARIOS.find((s) => s.id === id);
  if (!sc) return null;
  const start = sc.build('equip', base);
  const full = sc.build('full', base);
  const steps: GuideStep[] = full.bench.wires.map((w) => ({
    kind: 'wire',
    wire: w,
    ...wireText(full.bench, w),
  }));
  steps.push({
    kind: 'power',
    text: 'Ligue o CAPPO: toque no botão liga/desliga (embaixo, com LED) e depois toque na tela de abertura.',
    detail: 'O botão que pisca é o liga/desliga.',
  });
  const cfg = diff(
    full.cappo.config as unknown as Record<string, unknown>,
    start.cappo.config as unknown as Record<string, unknown>,
  );
  const inp = diff(
    full.cappo.input as unknown as Record<string, unknown>,
    start.cappo.input as unknown as Record<string, unknown>,
  );
  const out = diff(
    full.cappo.output as unknown as Record<string, unknown>,
    start.cappo.output as unknown as Record<string, unknown>,
    ['value'],
  );
  if (Object.keys(cfg).length)
    steps.push({
      kind: 'config',
      target: cfg,
      text: stepFor(sc, /Config ›/) ?? 'Configure o CAPPO em Config.',
      detail: 'Toque em Config, no rodapé da tela do CAPPO.',
    });
  if (Object.keys(inp).length)
    steps.push({
      kind: 'in',
      target: inp,
      text: stepFor(sc, /Entrada ›/) ?? 'Configure a Entrada do CAPPO.',
      detail: 'Toque em ENTRADA, no rodapé da tela do CAPPO, e escolha a função.',
    });
  if (Object.keys(out).length)
    steps.push({
      kind: 'out',
      target: out,
      text: stepFor(sc, /Saída ›/) ?? 'Configure a Saída do CAPPO.',
      detail: 'Toque em SAÍDA, no rodapé da tela do CAPPO, e escolha a função.',
    });
  steps.push({
    kind: 'final',
    text: sc.steps[sc.steps.length - 1],
    detail: 'Montagem e configuração prontas. Agora é com você: faça o teste e acompanhe o Assistente.',
  });
  return { scenario: sc, steps, start };
}

const sameNet = (nets: Nets, w: Wire) =>
  w.kind === 'mangueira'
    ? nets.pneu(w.a) === nets.pneu(w.b)
    : w.kind === 'plugue'
      ? nets.plug.get(w.a) === w.b || nets.plug.get(w.b) === w.a
      : nets.elec(w.a) === nets.elec(w.b);

const matches = (cur: Record<string, unknown>, target: Record<string, unknown>) =>
  Object.keys(target).every((k) => JSON.stringify(cur[k]) === JSON.stringify(target[k]));

/** o passo já está feito no estado atual? */
export function stepDone(step: GuideStep, cappo: CappoState, nets: Nets): boolean {
  switch (step.kind) {
    case 'wire':
      return sameNet(nets, step.wire);
    case 'power':
      return cappo.rt.power === 'on';
    case 'in':
      return matches(cappo.input as unknown as Record<string, unknown>, step.target);
    case 'out':
      return matches(cappo.output as unknown as Record<string, unknown>, step.target);
    case 'config':
      return matches(cappo.config as unknown as Record<string, unknown>, step.target);
    case 'final':
      return false;
  }
}

/** "Me mostra": faz o passo pelo usuário. */
export function applyStep(
  step: GuideStep,
  bench: Bench,
  cappo: CappoState,
): { bench: Bench; cappo: CappoState } {
  switch (step.kind) {
    case 'wire':
      return {
        bench: {
          ...bench,
          wires: [...bench.wires, { ...step.wire, id: `g${Date.now().toString(36)}${step.wire.id}` }],
        },
        cappo,
      };
    case 'power':
      return { bench, cappo: { ...cappo, rt: { ...cappo.rt, power: 'on', idle: 0, dimmed: false } } };
    case 'in':
      return { bench, cappo: { ...cappo, input: { ...cappo.input, ...step.target } } };
    case 'out':
      return { bench, cappo: { ...cappo, output: { ...cappo.output, ...step.target } } };
    case 'config':
      return { bench, cappo: { ...cappo, config: { ...cappo.config, ...step.target } } };
    case 'final':
      return { bench, cappo };
  }
}
