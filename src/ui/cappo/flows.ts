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
import { RTD_CURVES } from '../../engine/rtd';
import { TC_TYPES } from '../../engine/thermocouple';
import type { InFn, VRange } from '../../engine/types';
import { useApp, type Screen } from '../../store/store';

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
          'JUNTA DE REFERÊNCIA',
        ),
      );
    case 'rtd':
      return list(title, RTD_CURVES, (i) =>
        ask(
          ['3 FIOS', '4 FIOS'],
          (j) => (set({ fn: 'rtd', rtdCurve: RTD_CURVES[i], wires: j ? 4 : 3 }), done()),
        ),
      );
    case 'ma':
      return ask(
        ['PASSIVO', 'ATIVO'],
        (j) => (set({ fn: 'ma', loop: j ? 'ATIVO' : 'PASSIVO' }), done()),
        'LOOP',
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
        ),
      );
    case 'escalaX':
      if (S().cappo.config.escalaX.type === 'mA')
        return ask(
          ['PASSIVO', 'ATIVO'],
          (j) => (set({ fn: 'escalaX', loop: j ? 'ATIVO' : 'PASSIVO' }), done()),
          'LOOP',
        );
      return (set({ fn: 'escalaX' }), done());
    case 'probe':
    case 'probeAux':
      return list(
        title,
        S().cappo.config.probes.map((p, i) => `PROBE ${i + 1}  ${p.tag}`),
        (i) => (set({ fn: id, probe: (i + 1) as 1 }), done()),
      );
    case 'leak':
    case 'pressure':
      return ask(['CP1', 'CP2'], (j) => (set({ fn: id, cp: j ? 'CP2' : 'CP1' }), done()));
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
          'JUNTA DE REFERÊNCIA',
        ),
      );
    case 'rtd':
      return list(title, RTD_CURVES, (i) => (set({ fn: 'rtd', rtdCurve: RTD_CURVES[i] }), done()));
    case 'ma':
      return ask(
        ['PASSIVO', 'ATIVO'],
        (j) => (set({ fn: 'ma', loop: j ? 'ATIVO' : 'PASSIVO' }), done()),
        'LOOP',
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
      return ask(['CP1', 'CP2'], (j) => (set({ fn: 'pressure', cp: j ? 'CP2' : 'CP1' }), done()));
    case 'probeAux':
      return list(
        title,
        st.cappo.config.probes.map((p, i) => `PROBE ${i + 1}  ${p.tag}`),
        (i) => (set({ fn: 'probeAux', probe: (i + 1) as 1 }), done()),
      );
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
      items: S().cappo.config.probes.map((_, i) => `PROBE ${i + 1}`),
      icons: ['probeCfg', 'probeCfg', 'probeCfg'],
      pick: (i) => push({ id: 'cfg', page: `probe${i + 1}` as never }),
    });
  }
  if (id === 'protection') {
    return askPassword(() => push({ id: 'cfg', page: 'protection' }));
  }
  push({ id: 'cfg', page: id });
}

export function askPassword(then: () => void) {
  push({
    id: 'alpha',
    title: tr('password', L()),
    initial: '',
    max: 8,
    mask: true,
    ok: (s) => {
      if (s === S().cappo.config.protection.password) {
        S().pop();
        then();
      } else {
        S().pop();
        S().flashMessage(tr('wrongPassword', L()));
      }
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
