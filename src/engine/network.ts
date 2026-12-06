import { internalLinks, terminalsOf } from './catalog';
import type { Bench, Device, Terminal, TerminalRef } from './types';

export class UnionFind {
  private parent = new Map<string, string>();
  add(x: string) {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }
  find(x: string): string {
    this.add(x);
    let r = x;
    while (this.parent.get(r) !== r) r = this.parent.get(r)!;
    let c = x;
    while (c !== r) {
      const n = this.parent.get(c)!;
      this.parent.set(c, r);
      c = n;
    }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

export interface Nets {
  terminals: Map<TerminalRef, Terminal>;
  devices: Map<string, Device>;
  /** id da rede elétrica do borne (ele mesmo se isolado) */
  elec: (ref: TerminalRef) => string;
  /** id da rede pneumática */
  pneu: (ref: TerminalRef) => string;
  /** plugue encaixado: ref do conector do outro lado */
  plug: Map<TerminalRef, TerminalRef>;
  /** bornes elétricos na mesma rede (inclui o próprio) */
  members: (ref: TerminalRef) => TerminalRef[];
  /** bornes ligados por cabo diretamente a este borne */
  direct: (ref: TerminalRef) => TerminalRef[];
}

/** Calcula redes elétricas e pneumáticas por union-find (fios + ligações internas). */
export function buildNets(bench: Bench): Nets {
  const terminals = new Map<TerminalRef, Terminal>();
  const devices = new Map<string, Device>();
  const elec = new UnionFind();
  const pneu = new UnionFind();
  const plug = new Map<TerminalRef, TerminalRef>();
  const adj = new Map<TerminalRef, TerminalRef[]>();
  for (const d of bench.devices) {
    devices.set(d.id, d);
    for (const t of terminalsOf(d)) {
      terminals.set(t.ref, t);
      if (t.kind === 'eletrico') elec.add(t.ref);
      if (t.kind === 'pneumatico') pneu.add(t.ref);
    }
    for (const [a, b] of internalLinks(d)) {
      const ta = terminals.get(a);
      if (ta?.kind === 'pneumatico') pneu.union(a, b);
      else elec.union(a, b);
    }
  }
  for (const w of bench.wires) {
    const ta = terminals.get(w.a);
    const tb = terminals.get(w.b);
    if (!ta || !tb || ta.kind !== tb.kind) continue;
    if (ta.kind === 'eletrico') {
      elec.union(w.a, w.b);
      adj.set(w.a, [...(adj.get(w.a) ?? []), w.b]);
      adj.set(w.b, [...(adj.get(w.b) ?? []), w.a]);
    } else if (ta.kind === 'pneumatico') pneu.union(w.a, w.b);
    else {
      plug.set(w.a, w.b);
      plug.set(w.b, w.a);
    }
  }
  const groups = new Map<string, TerminalRef[]>();
  for (const [ref, t] of terminals) {
    if (t.kind !== 'eletrico') continue;
    const r = elec.find(ref);
    groups.set(r, [...(groups.get(r) ?? []), ref]);
  }
  return {
    terminals,
    devices,
    elec: (r) => elec.find(r),
    pneu: (r) => pneu.find(r),
    plug,
    members: (r) => groups.get(elec.find(r)) ?? [r],
    direct: (r) => adj.get(r) ?? [],
  };
}
