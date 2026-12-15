/**
 * Modo guiado: transforma um cenário em passos (ligar cada fio, ligar o CAPPO, configurar Entrada,
 * Saída e Config) que o simulador confere sozinho a cada mudança. "Me mostra" executa o passo.
 */
import {
  baseToOut,
  CFG_MENU,
  DEFAULT_OUT_VALUE,
  outToBase,
  IN_MENU,
  OUT_MENU,
  outputSpec,
  V_RANGES,
} from './cappo';
import { CAPPO_ID, specOf, splitRef, terminalsOf } from './catalog';
import type { Nets } from './network';
import { SCENARIOS, type Scenario } from './scenarios';
import type { Bench, CappoState, Device, Wire } from './types';

export type GuideStep =
  | { kind: 'wire'; wire: Wire; text: string; detail: string }
  | { kind: 'power'; text: string; detail: string }
  | { kind: 'in' | 'out'; target: Record<string, unknown>; text: string; detail: string }
  | { kind: 'config'; target: Record<string, unknown>; text: string; detail: string }
  | { kind: 'value'; value: number; text: string; detail: string }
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

/** Campos que a escolha de cada função pede nos menus (Entrada/Saída). */
const IN_FIELDS: Record<string, string[]> = {
  tc: ['tcType', 'rj'],
  rtd: ['rtdCurve', 'wires'],
  ma: ['loop'],
  v: ['vRange'],
  ohm: ['ohmRange', 'wires'],
  pressure: ['cp'],
  leak: ['cp'],
  probe: ['probe'],
};
const OUT_FIELDS: Record<string, string[]> = {
  tc: ['tcType', 'rj'],
  rtd: ['rtdCurve'],
  ma: ['loop'],
  v: ['vRange'],
  ohm: ['ohmRange'],
  pressure: ['cp'],
};
/** Textos que aparecem nas listas/perguntas do CAPPO para chegar ao alvo, na ordem em que surgem. */
export function wantedLabels(target: Record<string, unknown>): string[] {
  const t = target;
  const out: string[] = [];
  if (t.tcType) out.push(`TIPO ${t.tcType as string}`);
  if (t.rj) out.push(t.rj === 'EXT' ? 'EXTERNA' : 'INTERNA');
  if (t.vRange) out.push(V_RANGES[t.vRange as keyof typeof V_RANGES].label);
  if (t.ohmRange) out.push(t.ohmRange === 4000 ? '0 a 4000 Ω' : '0 a 500 Ω');
  if (t.wires) out.push(`${t.wires as number} FIOS`);
  if (t.loop) out.push(t.loop as string);
  if (t.cp) out.push(t.cp as string);
  if (t.probe) out.push(`PROBE ${t.probe as number}`);
  return out;
}

/** Caminho nos menus: "ENTRADA › TERMOPAR › TIPO K › INTERNA". */
function menuPath(which: 'in' | 'out', target: Record<string, unknown>): string {
  const menu = (which === 'in' ? IN_MENU : OUT_MENU).flat() as { id: string; pt: string }[];
  const item = menu.find((m) => m.id === target.fn);
  return [which === 'in' ? 'ENTRADA' : 'SAÍDA', item?.pt ?? String(target.fn), ...wantedLabels(target)].join(
    ' › ',
  );
}

/** ícone do menu de Config para o alvo de configuração */
export function cfgMenuId(target: Record<string, unknown>): string {
  if ('ramp' in target) return 'ramp';
  if ('probes' in target) return 'probe';
  return Object.keys(target)[0];
}

const pick = (o: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** número (1–3) da probe que o cenário muda */
const probeIndex = (a: CappoState, b: CappoState) => probeIndexOf(a.config.probes, b.config.probes);

/** igualdade de valores sem depender da ordem das chaves */
export function deepEq(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return (
    ka.length === kb.length &&
    ka.every((k) => deepEq((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  );
}

/** número (1–3) da primeira probe de `cur` diferente de `want` (0 = todas iguais) */
export function probeIndexOf(cur: readonly unknown[], want: readonly unknown[]): number {
  return want.findIndex((p, k) => !deepEq(p, cur[k])) + 1;
}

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
      text: `Configure o CAPPO: CONFIG › ${(CFG_MENU.flat() as { id: string; pt: string }[]).find((m) => m.id === cfgMenuId(cfg))?.pt ?? ''}${'probes' in cfg ? ' › PROBE ' + probeIndex(start.cappo, full.cappo) : ''}.`,
      detail: stepFor(sc, /Config ›/) ?? 'Toque, na tela do CAPPO, no que estiver piscando.',
    });
  const fullIn = full.cappo.input as unknown as Record<string, unknown>;
  const fullOut = full.cappo.output as unknown as Record<string, unknown>;
  if (Object.keys(inp).length)
    steps.push({
      kind: 'in',
      target: pick(fullIn, ['fn', ...(IN_FIELDS[fullIn.fn as string] ?? [])]),
      text: `Escolha a função da Entrada: ${menuPath('in', pick(fullIn, ['fn', ...(IN_FIELDS[fullIn.fn as string] ?? [])]))}.`,
      detail: 'Toque, na tela do CAPPO, no que estiver piscando.',
    });
  if (Object.keys(out).length)
    steps.push({
      kind: 'out',
      target: pick(fullOut, ['fn', ...(OUT_FIELDS[fullOut.fn as string] ?? [])]),
      text: `Escolha a função da Saída: ${menuPath('out', pick(fullOut, ['fn', ...(OUT_FIELDS[fullOut.fn as string] ?? [])]))}.`,
      detail: 'Toque, na tela do CAPPO, no que estiver piscando.',
    });
  // valor a digitar na Saída: o primeiro valor do teste ("digite 0, 100 e 200 °C") que não é o padrão
  const fo = full.cappo.output;
  const def = DEFAULT_OUT_VALUE[fo.fn as keyof typeof DEFAULT_OUT_VALUE];
  const typed = (sc.steps.join(' ').match(/igite (-?\d+(?:,\d+)?(?:(?:, | e )-?\d+(?:,\d+)?)*)/)?.[1] ?? '')
    .split(/, | e /)
    .filter(Boolean)
    .map((x) => outToBase(fo, full.cappo.config, Number(x.replace(',', '.'))));
  const value = [...typed, fo.value].find((v) => v !== def);
  if (
    Object.keys(out).length &&
    value !== undefined &&
    outputSpec(fo, full.cappo.config) &&
    !['autoramp', 'switch', 'probeAux', 'store', 'recall'].includes(fo.fn as string)
  )
    steps.push({
      kind: 'value',
      value,
      text: `Toque no valor da SAÍDA (caixa de baixo da tela) e digite ${String(
        baseToOut(fo, full.cappo.config, value),
      ).replace('.', ',')} ${outputSpec(fo, full.cappo.config)?.unit ?? ''}.`,
      detail: 'No teclado, toque nas teclas que piscam e confirme com E.',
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
  Object.keys(target).every((k) => deepEq(cur[k], target[k]));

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
    case 'value':
      return Math.abs(cappo.output.value - step.value) <= Math.abs(step.value) * 1e-6 + 1e-9;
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
    case 'out': {
      // como no CAPPO: trocar a função volta o valor ao padrão dela
      const fn = step.target.fn as keyof typeof DEFAULT_OUT_VALUE;
      const value =
        fn !== cappo.output.fn ? (DEFAULT_OUT_VALUE[fn] ?? cappo.output.value) : cappo.output.value;
      return { bench, cappo: { ...cappo, output: { ...cappo.output, ...step.target, value } } };
    }
    case 'config':
      return { bench, cappo: { ...cappo, config: { ...cappo.config, ...step.target } } };
    case 'value':
      return { bench, cappo: { ...cappo, output: { ...cappo.output, value: step.value } } };
    case 'final':
      return { bench, cappo };
  }
}
