/** Fluxos de seleção dos menus do CAPPO (diálogos "CAPPO 200 ?", listas, teclados). */
import {
  baseToOut,
  CFG_MENU,
  IN_MENU,
  OUT_MENU,
  outputSpec,
  outToBase,
  tr,
  V_RANGES,
  type CfgId,
  type OutMenuId,
} from '../../engine/cappo';
import { TC_TYPES } from '../../engine/thermocouple';
import type { InFn, VRange } from '../../engine/types';
import { useApp, type Screen } from '../../store/store';
import { openCfgPage, startHeaderEdit, startProbeEdit } from './ConfigPages';

const S = () => useApp.getState();
const push = (s: Screen) => S().push(s);
const ask = (options: [string, string], pick: (i: 0 | 1) => void, question?: string) =>
  push({ id: 'dialog', options, pick, question });
const list = (title: string, items: string[], pick: (i: number) => void) =>
  push({ id: 'list', title, items, pick });
const done = () => S().home();
/** Seleção do tipo de termopar em grade de ícones coloridos (tela 7.1 do manual). */
const tcList = (title: string, pick: (i: number) => void) =>
  push({
    id: 'list',
    title,
    items: TC_TYPES.map((t) => `TIPO ${t}`),
    icons: TC_TYPES.map((t) => `tc:${t}`),
    pick,
  });
const L = () => S().cappo.config.lang;
/** Perguntas das caixas de diálogo como no manual (7.x e 8.x). */
export const Q = {
  rj: 'SELECIONE A JUNTA DE REFERÊNCIA',
  loop: 'SELECIONE O TIPO DO LOOP DA CORRENTE',
  wires: 'SELECIONE O NÚMERO DE FIOS DA LIGAÇÃO',
  cp: 'SELECIONE O MÓDULO DE PRESSÃO',
  leak: 'PARA O LEAK TESTE, CH1 DEVE SER CP1 OU CP2',
};

export const VR_KEYS: VRange[] = ['mV210', 'mV2100', 'V20'];

export function isLocked(key: string) {
  return S().cappo.config.protection.locked.includes(key);
}

function locked(key: string): boolean {
  if (isLocked(key)) {
    S().flashMessage(tr('protected', L()));
    return true;
  }
  return false;
}

export function selectIn(id: InFn) {
  if (locked(`in:${id}`)) return;
  const set = S().setInput;
  const item = IN_MENU.flat().find((m) => m.id === id)!;
  const title = L() === 'PT' ? item.pt : item.en;
  switch (id) {
    case 'tc':
      return tcList(title, (i) =>
        ask(
          ['INTERNA', 'EXTERNA'],
          (j) => (set({ fn: 'tc', tcType: TC_TYPES[i], rj: j ? 'EXT' : 'INT' }), done()),
          Q.rj,
        ),
      );
    case 'rtd':
      // Somente Pt100 IEC (α 0,00385): vai direto à escolha 3/4 fios
      return ask(
        ['3 FIOS', '4 FIOS'],
        (j) => (set({ fn: 'rtd', rtdCurve: 'Pt100 IEC', wires: j ? 4 : 3 }), done()),
        Q.wires,
      );
    case 'ma':
      return ask(
        ['PASSIVO', 'ATIVO'],
        (j) => (set({ fn: 'ma', loop: j ? 'ATIVO' : 'PASSIVO' }), done()),
        Q.loop,
      );
    case 'v':
      return list(
        title,
        VR_KEYS.map((k) => V_RANGES[k].label),
        (i) => (set({ fn: 'v', vRange: VR_KEYS[i] }), done()),
      );
    case 'ohm':
      return list(title, ['0 a 500 Ω', '0 a 4000 Ω'], (i) =>
        ask(
          ['3 FIOS', '4 FIOS'],
          (j) => (set({ fn: 'ohm', ohmRange: i ? 4000 : 500, wires: j ? 4 : 3 }), done()),
          Q.wires,
        ),
      );
    case 'escalaX':
      // manual 6.5/7.6: o tipo e o loop vêm de Config › Escala X; vai direto à tela inicial
      return (set({ fn: 'escalaX' }), done());
    case 'probe':
      // manual 7.8: PROBE 1, PROBE 2, PROBE 3, PROBE AUX, Sair
      return push({
        id: 'list',
        title,
        items: ['PROBE 1', 'PROBE 2', 'PROBE 3', 'PROBE AUX'],
        icons: ['probeN', 'probeN', 'probeN', 'probeAux'],
        pick: (i) => (i < 3 ? set({ fn: 'probe', probe: (i + 1) as 1 }) : set({ fn: 'probeAux' }), done()),
      });
    case 'probeAux':
      // manual 7.9: vai direto para a tela principal
      return (set({ fn: 'probeAux' }), done());
    case 'leak': {
      // manual 7.10: só pergunta o módulo se a Entrada ainda não estiver em CP1/CP2
      const cur = S().cappo.input;
      if (cur.fn === 'pressure' || cur.fn === 'leak') return (set({ fn: 'leak', cp: cur.cp }), done());
      return ask(['CP1', 'CP2'], (j) => (set({ fn: 'leak', cp: j ? 'CP2' : 'CP1' }), done()), Q.leak);
    }
    case 'pressure':
      return ask(['CP1', 'CP2'], (j) => (set({ fn: id, cp: j ? 'CP2' : 'CP1' }), done()), Q.cp);
    case 'freq':
    case 'pulse':
      return (set({ fn: id }), done());
  }
}

export function selectOut(id: OutMenuId) {
  if (locked(`out:${id}`)) return;
  const st = S();
  const set = st.setOutput;
  const item = OUT_MENU.flat().find((m) => m.id === id)!;
  const title = L() === 'PT' ? item.pt : item.en;
  const mems = () =>
    st.cappo.config.memories.map(
      (m, i) => `M${i + 1}  ${m ? (m.out.fn ?? '').toUpperCase() + ' ' + m.out.value : tr('empty', L())}`,
    );
  switch (id) {
    case 'store':
      return list(title, mems(), (i) => {
        const cfg = S().cappo.config;
        const memories = [...cfg.memories];
        memories[i] = { out: { ...S().cappo.output } };
        S().setConfig({ memories });
        S().flashMessage(`${tr('saved', L())} M${i + 1}`);
        done();
      });
    case 'recall':
      return list(title, mems(), (i) => {
        const m = S().cappo.config.memories[i];
        if (!m) return S().flashMessage(tr('empty', L()));
        set({ ...m.out });
        done();
      });
    case 'tc':
      return tcList(title, (i) =>
        ask(
          ['INTERNA', 'EXTERNA'],
          (j) => (set({ fn: 'tc', tcType: TC_TYPES[i], rj: j ? 'EXT' : 'INT' }), done()),
          Q.rj,
        ),
      );
    case 'rtd':
      return (set({ fn: 'rtd', rtdCurve: 'Pt100 IEC' }), done());
    case 'ma':
      return ask(
        ['PASSIVO', 'ATIVO'],
        (j) => (set({ fn: 'ma', loop: j ? 'ATIVO' : 'PASSIVO' }), done()),
        Q.loop,
      );
    case 'v':
      return list(
        title,
        VR_KEYS.map((k) => V_RANGES[k].label),
        (i) => (set({ fn: 'v', vRange: VR_KEYS[i] }), done()),
      );
    case 'ohm':
      return list(
        title,
        ['0 a 500 Ω', '0 a 4000 Ω'],
        (i) => (set({ fn: 'ohm', ohmRange: i ? 4000 : 500 }), done()),
      );
    case 'pressure':
      return ask(['CP1', 'CP2'], (j) => (set({ fn: 'pressure', cp: j ? 'CP2' : 'CP1' }), done()), Q.cp);
    case 'probeAux':
      return (set({ fn: 'probeAux' }), done());
    default:
      return (set({ fn: id }), done());
  }
}

export function selectCfg(id: CfgId) {
  if (locked(`cfg:${id}`)) return;
  if (id === 'probe') {
    return push({
      id: 'list',
      title: 'PROBE',
      items: ['PROBE 1', 'PROBE 2', 'PROBE 3', 'PROBE AUX'],
      icons: ['probeN', 'probeN', 'probeN', 'probeAux'],
      pick: (i) => (i < 3 ? startProbeEdit((i + 1) as 1) : push({ id: 'cfg', page: 'probeAux' })),
    });
  }
  if (id === 'protection') {
    return askPassword(() => push({ id: 'cfg', page: 'protection' }));
  }
  if (id === 'header') return startHeaderEdit();
  if (id === 'colors' || id === 'escalaX') return openCfgPage(id, id);
  push({ id: 'cfg', page: id });
}

/** manual 6.11: "DIGITE A SENHA" no teclado numérico (0 a 999999). */
export function askPassword(then: () => void) {
  push({
    id: 'keypad',
    title: L() === 'PT' ? 'DIGITE A SENHA' : 'ENTER PASSWORD',
    min: 0,
    max: 999999,
    res: 1,
    unit: '',
    initial: 0,
    ok: (v) => {
      S().pop();
      if (String(Math.round(v)) === S().cappo.config.protection.password) then();
      else S().flashMessage(tr('wrongPassword', L()));
    },
  });
}

/** Abre o teclado numérico para o valor da Saída. */
export function editOutputValue() {
  const st = S();
  const o = st.cappo.output;
  const spec = outputSpec(o, st.cappo.config);
  if (!spec) return;
  push({
    id: 'keypad',
    title: `${tr('output', L())} (${spec.unit})`,
    ...spec,
    initial: baseToOut(o, st.cappo.config, o.value),
    ok: (v) => {
      S().setOutput({ value: outToBase(S().cappo.output, S().cappo.config, v) });
      S().pop();
    },
  });
}

export const MENUS = { in: IN_MENU, out: OUT_MENU, cfg: CFG_MENU };
