/**
 * Modo guiado — "treinador": olha a tela atual do CAPPO e diz qual botão tocar agora
 * (ele pisca) para chegar ao alvo do passo. Vale para ENTRADA, SAÍDA, CONFIG e teclados.
 */
import { baseToOut, CFG_MENU, IN_MENU, OUT_MENU, outputSpec, type MenuItem } from '../engine/cappo';
import { decimalsOf } from '../engine/format';
import { probeIndexOf, wantedLabels, type GuideStep } from '../engine/guide';
import { kpNext } from '../engine/keypad';
import type { CappoState, ProbeCfg, RampCfg } from '../engine/types';
import type { Screen } from '../store/store';
import { KIND_LABEL, probeInEdit, RAMP_TYPES } from './cappo/ConfigPages';

export interface Tap {
  el: Element | null;
  say: string;
}

const NONE: Tap = { el: null, say: '' };

function buttons(root: ParentNode): Element[] {
  return [...root.querySelectorAll('button, [role="button"]')];
}
function byLabel(root: ParentNode, label: string): Element | null {
  return (
    buttons(root).find((b) => b.getAttribute('aria-label') === label) ??
    buttons(root).find((b) => b.textContent?.trim() === label) ??
    null
  );
}
const tap = (el: Element | null, say: string): Tap => ({ el, say });

function back(root: ParentNode): Tap {
  for (const sel of [
    'button[aria-label="Sair"]',
    '.s-title .back',
    '.help .home',
    '.dlg-wrap > .s-btn',
    '.kp button.esc',
    '.msg',
    '.s-btn',
  ]) {
    const el = root.querySelector(sel);
    if (el) return tap(el, 'Essa não é a tela certa: volte tocando no botão que pisca.');
  }
  return tap(null, 'Volte à tela inicial do CAPPO.');
}

const FOOT = { in: [1, 'ENTRADA'], out: [2, 'SAÍDA'], cfg: [3, 'CONFIG'] } as const;
function foot(root: ParentNode, which: 'in' | 'out' | 'cfg'): Tap {
  const [n, label] = FOOT[which];
  return tap(root.querySelector(`.s-foot > :nth-child(${n})`), `Toque em ${label}, no rodapé da tela.`);
}

const MENUS = { in: IN_MENU, out: OUT_MENU, cfg: CFG_MENU } as Record<string, MenuItem[][]>;
function menu(
  root: ParentNode,
  top: Extract<Screen, { id: 'menu' }>,
  which: 'in' | 'out' | 'cfg',
  id: string,
): Tap {
  if (top.which !== which) return back(root);
  const pages = MENUS[which];
  const p = pages.findIndex((pg) => pg.some((m) => m.id === id));
  if (p < 0) return back(root);
  if (p === top.page) {
    const item = pages[p].find((m) => m.id === id)!;
    return tap(root.querySelector(`[data-icon="${which}:${id}"]`), `Toque em ${item.pt}.`);
  }
  return p > top.page
    ? tap(byLabel(root, 'Próxima página'), 'Está na outra página: toque em “próxima página”.')
    : tap(byLabel(root, 'Página anterior'), 'Está na outra página: toque em “página anterior”.');
}

const fmtNum = (v: number, d: number) => String(+v.toFixed(Math.min(d, 12))).replace('.', ',');

/** teclado numérico: próxima tecla para digitar v */
function numeric(root: ParentNode, top: Extract<Screen, { id: 'keypad' }>, v: number): Tap {
  const d = decimalsOf(top.res);
  const txt = (root.querySelector('[data-testid="kp-display"]') as HTMLElement | null)?.dataset.txt ?? '';
  const shown = top.exp ? String(v).replace('.', ',') : fmtNum(v, d);
  const k = txt === '\u0000' ? 'C' : kpNext(txt, v, d, top.exp);
  if (k === 'E') return tap(byLabel(root, 'Confirmar (E)'), `Pronto: ${shown}. Toque em E para confirmar.`);
  if (k === 'C') return tap(byLabel(root, 'C'), `Valor diferente de ${shown}: toque em C para apagar.`);
  const el = byLabel(root, k === '±' ? 'Trocar sinal' : k);
  const what =
    k === '±' ? 'o sinal (±)' : k === 'EXP' ? 'EXP (expoente)' : k === '.' ? 'o ponto' : `a tecla ${k}`;
  return tap(el, `Digite ${shown}: toque em ${what}.`);
}

/** teclado alfanumérico: próxima tecla para escrever `want` */
function alpha(root: ParentNode, want: string): Tap {
  const txt = (root.querySelector('[data-testid="ab-display"]') as HTMLElement | null)?.dataset.txt ?? '';
  const mode = (root.querySelector('.kp.ab') as HTMLElement | null)?.dataset.mode ?? 'upper';
  if (txt === want) return tap(byLabel(root, 'Confirmar (E)'), `Pronto: ${want}. Toque em E.`);
  if (!want.startsWith(txt)) return tap(byLabel(root, '⌫'), `Escreva ${want}: apague com ⌫.`);
  const c = want[txt.length];
  const need = /[A-Z]/.test(c) ? 'upper' : /[a-z]/.test(c) ? 'lower' : /[0-9 ]/.test(c) ? 'any' : 'sym';
  const say = `Escreva ${want}: toque em “${c === ' ' ? 'espaço' : c}”.`;
  if (need === 'sym' && mode !== 'sym')
    return tap(byLabel(root, '#%'), `Escreva ${want}: abra os símbolos (#%).`);
  if (need !== 'sym' && mode === 'sym')
    return tap(byLabel(root, 'A1'), `Escreva ${want}: volte às letras (A1).`);
  if (need === 'upper' && mode === 'lower')
    return tap(byLabel(root, 'ABC'), `Escreva ${want}: maiúsculas (ABC).`);
  if (need === 'lower' && mode === 'upper')
    return tap(byLabel(root, 'abc'), `Escreva ${want}: minúsculas (abc).`);
  return tap(byLabel(root, c === ' ' ? '␣' : c), say);
}

/* ── Autorampa ── */
const RAMP_ROWS: [keyof RampCfg, string, string][] = [
  ['type', 'TIPO', 'TIPO'],
  ['start', 'INÍCIO', 'INÍCIO'],
  ['end', 'FIM', 'FIM'],
  ['step', 'STEP', 'STEP'],
  ['tUp', 'T STEP SUBIDA', 'T STEP SUBIDA'],
  ['tDown', 'T STEP DESCIDA', 'T STEP DESCIDA'],
  ['holdHigh', 'PATAMAR SUP.', 'PATAMAR SUPERIOR'],
  ['holdLow', 'PATAMAR INF.', 'PATAMAR INFERIOR'],
  ['cycles', 'CICLOS', 'CICLOS'],
];
const rowBtn = (root: ParentNode, label: string) =>
  buttons(root).find((b) => b.closest('.s-list') && b.textContent?.startsWith(label + ' ')) ?? null;

function ramp(root: ParentNode, top: Screen, st: CappoState, want: RampCfg): Tap {
  const cur = st.config.ramp;
  const row = RAMP_ROWS.find(([k]) => cur[k] !== want[k]);
  if (!row) return NONE;
  const [key, label, title] = row;
  if (top.id === 'home') return foot(root, 'cfg');
  if (top.id === 'menu') return menu(root, top, 'cfg', 'ramp');
  if (top.id === 'cfg' && top.page === 'ramp') return tap(rowBtn(root, label), `Toque em ${label}.`);
  if (top.id === 'list' && top.title === 'TIPO' && key === 'type') {
    const l = RAMP_TYPES.find((x) => x[0] === want.type)![1];
    return tap(byLabel(root, l), `Toque em ${l}.`);
  }
  if (top.id === 'keypad' && top.title === title) return numeric(root, top, want[key] as number);
  return back(root);
}

/* ── Probe 1/2/3 ── */
const PROBE_COEFS = ['A', 'B', 'C', 'R0'] as const;
function probe(root: ParentNode, top: Screen, st: CappoState, probes: ProbeCfg[]): Tap {
  const n = probeIndexOf(st.config.probes, probes);
  if (!n) return NONE;
  const want = probes[n - 1];
  if (top.id === 'home') return foot(root, 'cfg');
  if (top.id === 'menu') return menu(root, top, 'cfg', 'probe');
  if (top.id === 'list' && top.title === 'PROBE')
    return tap(byLabel(root, `PROBE ${n}`), `Toque em PROBE ${n}.`);
  const ed = probeInEdit();
  const inPage = top.id === 'cfg' && top.page === `probe${n}`;
  if (!ed || ed.n !== n) return inPage ? NONE : back(root);
  const p = ed.p;
  const pt = want.type === 'Pt100';
  const typeOk = p.type === want.type && (pt || p.rj === want.rj);
  const coef = PROBE_COEFS.filter((k) => k !== 'R0' || pt).find((k) => p[k] !== want[k]);
  if (top.id === 'list' && top.title === 'TIPO')
    return tap(byLabel(root, KIND_LABEL[want.type]), `Toque em ${KIND_LABEL[want.type]}.`);
  if (top.id === 'dialog' && /JUNTA/.test(top.question ?? '')) {
    const l = want.rj === 'EXT' ? 'EXTERNA' : 'INTERNA';
    return tap(byLabel(root, l), `Toque em ${l}.`);
  }
  if (top.id === 'dialog' && /SALVAR/.test(top.question ?? ''))
    return tap(byLabel(root, 'SIM'), 'Toque em SIM para salvar a probe.');
  if (top.id === 'alpha') return p.tag === want.tag ? back(root) : alpha(root, want.tag);
  if (top.id === 'keypad') {
    const k = top.title.replace('COEF. ', '') as (typeof PROBE_COEFS)[number];
    return typeOk && p.tag === want.tag && k === coef ? numeric(root, top, want[k]) : back(root);
  }
  if (!inPage) return back(root);
  const grid = root.querySelector('.probe-grid') ?? root;
  if (!typeOk) return tap(byLabel(grid, 'TIPO'), `Toque em TIPO e escolha ${KIND_LABEL[want.type]}.`);
  if (p.tag !== want.tag) return tap(byLabel(grid, 'TAG'), `Toque em TAG e escreva ${want.tag}.`);
  if (coef) return tap(byLabel(grid, `COEF. ${coef}`), `Toque em COEF. ${coef}.`);
  return tap(byLabel(grid, 'Sair'), 'Tudo preenchido: toque em Sair e depois em SIM para salvar.');
}

/** Qual botão deve piscar agora para o passo atual (null = nenhum). */
export function coach(step: GuideStep, st: CappoState, nav: Screen[]): Tap {
  const root: ParentNode = document;
  const scr = document.querySelector('[data-testid="cappo-screen"]') ?? document;
  if (step.kind === 'wire' || step.kind === 'final') return NONE;
  const power = st.rt.power;
  if (power === 'off')
    return tap(root.querySelector('[data-testid="power"]'), 'Toque no botão liga/desliga do CAPPO (pisca).');
  if (power === 'boot') return tap(scr.querySelector('.boot'), 'Toque na tela de abertura para começar.');
  if (power === 'shutdown') return tap(null, 'Aguarde o CAPPO desligar e ligue de novo.');
  if (step.kind === 'power') return NONE;
  const top = nav[nav.length - 1];
  switch (step.kind) {
    case 'in':
    case 'out': {
      const which = step.kind;
      if (top.id === 'home') return foot(scr, which);
      if (top.id === 'menu') return menu(scr, top, which, step.target.fn as string);
      // a lista/pergunta precisa ter vindo do menu certo (Config também tem "PROBE 1")
      const from = [...nav].reverse().find((x) => x.id === 'menu' || x.id === 'cfg');
      if ((top.id === 'list' || top.id === 'dialog') && from?.id === 'menu' && from.which === which) {
        const items: string[] = top.id === 'list' ? top.items : top.options;
        const l = wantedLabels(step.target).find((x) => items.includes(x));
        if (l) return tap(byLabel(scr, l), `Toque em ${l}.`);
      }
      return back(scr);
    }
    case 'config':
      if ('ramp' in step.target) return ramp(scr, top, st, step.target.ramp as RampCfg);
      if ('probes' in step.target) return probe(scr, top, st, step.target.probes as ProbeCfg[]);
      return top.id === 'home' ? foot(scr, 'cfg') : back(scr);
    case 'value': {
      const spec = outputSpec(st.output, st.config);
      if (!spec) return back(scr);
      const v = baseToOut(st.output, st.config, step.value);
      if (top.id === 'home')
        return tap(
          scr.querySelector('[data-testid="ch2"]'),
          `Toque no valor da SAÍDA (caixa de baixo) para digitar ${fmtNum(v, decimalsOf(spec.res))} ${spec.unit}.`,
        );
      if (top.id === 'keypad') return numeric(scr, top, v);
      return back(scr);
    }
  }
  return NONE;
}
