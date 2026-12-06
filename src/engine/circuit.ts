/**
 * Solucionador elétrico simplificado, orientado a "elementos de dois terminais"
 * entre redes (nós). Suficiente para as ligações de bancada de um calibrador:
 *  - tensão em alta impedância (voltímetro / entrada de TC) por caminho de FEMs;
 *  - resistência entre dois nós (ohmímetro / entrada RTD), com elementos direcionais
 *    (a simulação de RTD do CAPPO exige que a excitação entre no borne 3);
 *  - corrente de malha (4–20 mA) achando ciclos simples que contêm o elemento-alvo.
 */
import type { TerminalRef } from './types';

export type ElementKind =
  | 'tc' // FEM de termopar
  | 'vsrc' // fonte de tensão (fonte 24 V, saída V/TC do CAPPO)
  | 'res' // resistor (RTD, década)
  | 'simres' // resistência simulada (direcional)
  | 'tx' // transmissor 2 fios (regula corrente)
  | 'load' // carga 4–20 mA (posicionador)
  | 'meter' // amperímetro do CAPPO
  | 'isrc' // fonte de corrente do CAPPO (Saída mA)
  | 'freq' // fonte de frequência
  | 'switch'; // contato fechado

export interface Element {
  id: string;
  owner: string;
  kind: ElementKind;
  a: TerminalRef;
  b: TerminalRef;
  /** ganho de tensão (V) ao percorrer a→b */
  emf: number;
  R: number;
  forwardOnly?: boolean;
  /** corrente regulada (mA) */
  regulate?: number;
  /** queda mínima necessária (V) */
  compliance?: number;
  /** limite de corrente da fonte (mA) */
  limit?: number;
  freq?: number;
  amp?: number;
}

type NetOf = (r: TerminalRef) => string;

interface Edge {
  el: Element;
  fwd: boolean;
  to: string;
}

function adjacency(els: Element[], netOf: NetOf, kinds?: Set<ElementKind>) {
  const adj = new Map<string, Edge[]>();
  for (const el of els) {
    if (kinds && !kinds.has(el.kind)) continue;
    const na = netOf(el.a);
    const nb = netOf(el.b);
    if (na === nb) continue;
    adj.set(na, [...(adj.get(na) ?? []), { el, fwd: true, to: nb }]);
    adj.set(nb, [...(adj.get(nb) ?? []), { el, fwd: false, to: na }]);
  }
  return adj;
}

/**
 * Tensão V(p) − V(n) em volts, sem carga (voltímetro ideal).
 * Retorna null se não há caminho (circuito aberto).
 */
export function voltageBetween(els: Element[], netOf: NetOf, p: string, n: string): number | null {
  if (p === n) return 0;
  const adj = adjacency(els, netOf, new Set(['tc', 'vsrc', 'res', 'switch', 'simres']));
  // BFS de n até p somando FEMs
  const seen = new Map<string, number>([[n, 0]]);
  const q = [n];
  while (q.length) {
    const u = q.shift()!;
    for (const e of adj.get(u) ?? []) {
      if (seen.has(e.to)) continue;
      const v = seen.get(u)! + (e.fwd ? e.el.emf : -e.el.emf);
      if (e.to === p) return v;
      seen.set(e.to, v);
      q.push(e.to);
    }
  }
  return null;
}

export interface ResResult {
  ohms: number | null;
  reversed: boolean;
  /** elemento simulado envolvido (para checar faixa de excitação) */
  sim?: Element;
}

/**
 * Resistência vista por um ohmímetro que injeta excitação saindo de `src` e voltando por `sink`.
 * Considera elementos resistivos ligados diretamente entre as duas redes (em paralelo).
 */
export function resistanceBetween(els: Element[], netOf: NetOf, src: string, sink: string): ResResult {
  if (src === sink) return { ohms: 0, reversed: false };
  let g = 0;
  let any = false;
  let reversed = false;
  let sim: Element | undefined;
  for (const el of els) {
    if (el.kind !== 'res' && el.kind !== 'simres' && el.kind !== 'switch' && el.kind !== 'tc') continue;
    const na = netOf(el.a);
    const nb = netOf(el.b);
    const fwd = na === src && nb === sink;
    const rev = na === sink && nb === src;
    if (!fwd && !rev) continue;
    if (el.kind === 'simres') {
      sim = el;
      if (rev) {
        reversed = true;
        continue;
      }
    }
    any = true;
    g += el.R <= 1e-6 ? Infinity : 1 / el.R;
  }
  if (!any) return { ohms: null, reversed, sim };
  return { ohms: g === Infinity ? 0 : 1 / g, reversed, sim };
}

export interface LoopResult {
  /** corrente em mA (positiva no sentido a→b do elemento-alvo) */
  mA: number;
  closed: boolean;
  /** elemento percorrido ao contrário que bloqueou a corrente */
  blockedBy?: Element;
  /** malha sem tensão suficiente para o transmissor */
  underpowered?: boolean;
  /** corrente limitada pela fonte (curto) */
  limited?: boolean;
  path: Element[];
}

const LOOP_KINDS = new Set<ElementKind>([
  'tc',
  'vsrc',
  'res',
  'simres',
  'tx',
  'load',
  'meter',
  'isrc',
  'switch',
]);

function evalCycle(cycle: { el: Element; fwd: boolean }[]): LoopResult {
  let E = 0;
  let R = 0;
  let compl = 0;
  let limit = Infinity;
  let reg = Infinity;
  for (const { el, fwd } of cycle) {
    E += fwd ? el.emf : -el.emf;
    R += el.R;
    if (el.forwardOnly && !fwd) {
      return { mA: 0, closed: true, blockedBy: el, path: cycle.map((c) => c.el) };
    }
    if (el.compliance) compl += el.compliance;
    if (el.regulate !== undefined) reg = Math.min(reg, el.regulate);
    if (el.limit !== undefined) limit = Math.min(limit, el.limit);
  }
  const path = cycle.map((c) => c.el);
  if (reg !== Infinity) {
    if (E < compl + 0.5) return { mA: 0, closed: true, underpowered: true, path };
    return { mA: reg, closed: true, path };
  }
  const drive = E > 0 ? Math.max(0, E - compl) : Math.min(0, E + compl);
  if (drive === 0) return { mA: 0, closed: true, path };
  let mA = R < 1e-6 ? Math.sign(drive) * Infinity : (drive / R) * 1000;
  let limited = false;
  if (Math.abs(mA) > limit) {
    mA = Math.sign(mA) * limit;
    limited = true;
  }
  return { mA, closed: true, limited, path };
}

/** Corrente através do elemento-alvo, procurando ciclos simples (até 7 elementos). */
export function loopCurrent(els: Element[], netOf: NetOf, target: Element): LoopResult {
  const loopEls = els.filter((e) => LOOP_KINDS.has(e.kind) && e.id !== target.id);
  const start = netOf(target.b);
  const goal = netOf(target.a);
  if (start === goal) {
    // alvo em curto: só ele no ciclo
    return evalCycle([{ el: { ...target, R: target.R }, fwd: true }]);
  }
  const adj = adjacency(loopEls, netOf);
  const results: LoopResult[] = [];
  const visited = new Set<string>([start]);
  const path: { el: Element; fwd: boolean }[] = [];
  const dfs = (u: string, depth: number) => {
    if (results.length > 20 || depth > 7) return;
    for (const e of adj.get(u) ?? []) {
      if (path.some((p) => p.el.id === e.el.id)) continue;
      if (e.to === goal) {
        results.push(evalCycle([{ el: target, fwd: true }, ...path, e]));
        continue;
      }
      if (visited.has(e.to)) continue;
      visited.add(e.to);
      path.push(e);
      dfs(e.to, depth + 1);
      path.pop();
      visited.delete(e.to);
    }
  };
  dfs(start, 0);
  if (!results.length) return { mA: 0, closed: false, path: [] };
  // prioriza ciclo que conduz; depois o que explica bloqueio/subalimentação
  results.sort((x, y) => Math.abs(y.mA) - Math.abs(x.mA));
  if (Math.abs(results[0].mA) > 1e-9) return results[0];
  return results.find((r) => r.blockedBy) ?? results.find((r) => r.underpowered) ?? results[0];
}

/** Frequência entre p(+) e n(−): procura fonte de frequência ligada diretamente. */
export function freqBetween(
  els: Element[],
  netOf: NetOf,
  p: string,
  n: string,
): { hz: number; amp: number; reversed: boolean; source?: Element } | null {
  for (const el of els) {
    if (el.kind !== 'freq') continue;
    const na = netOf(el.a); // −
    const nb = netOf(el.b); // +
    if (nb === p && na === n) return { hz: el.freq ?? 0, amp: el.amp ?? 0, reversed: false, source: el };
    if (na === p && nb === n) return { hz: el.freq ?? 0, amp: el.amp ?? 0, reversed: true, source: el };
  }
  return null;
}
