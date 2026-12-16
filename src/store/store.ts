import { create } from 'zustand';
import { DEFAULT_OUT_VALUE, defaultCappo } from '../engine/cappo';
import { CAPPO_ID, makeDevice, specOf, terminalsOf } from '../engine/catalog';
import { alertFor, checkConnection, diagnose } from '../engine/diagnose';
import { evaluate, type Evaluation } from '../engine/evaluate';
import { cappoDevice, SCENARIOS, type ScenarioLevel } from '../engine/scenarios';
import { interruptFunctions, tickBench, tickCappo } from '../engine/tick';
import type {
  Bench,
  CappoConfig,
  CappoState,
  ChannelIn,
  ChannelOut,
  Device,
  DevicePropsMap,
  DeviceType,
  Diagnostic,
  TerminalRef,
  Wire,
} from '../engine/types';
import { rewireInstrument, rewireRtd } from '../engine/rewire';
import { clearSaved, load, save } from './persist';
import { applyStep, buildGuide, type Guide } from '../engine/guide';
import { alertSound, beep } from './sound';

/* ───────────── Telas do CAPPO ───────────── */

export type Screen =
  | { id: 'home' }
  | { id: 'intro' }
  | { id: 'menu'; which: 'in' | 'out' | 'cfg'; page: number }
  | { id: 'dialog'; question?: string; options: [string, string]; pick: (i: 0 | 1) => void }
  | { id: 'list'; title: string; items: string[]; icons?: string[]; pick: (i: number) => void }
  | {
      id: 'keypad';
      title: string;
      min: number;
      max: number;
      res: number;
      unit: string;
      initial: number;
      exp?: boolean;
      ok: (v: number) => void;
    }
  | {
      id: 'alpha';
      title: string;
      initial: string;
      max: number;
      sizes?: boolean;
      size?: 1 | 2 | 3 | 4;
      mask?: boolean;
      ok: (s: string, size?: 1 | 2 | 3 | 4) => void;
    }
  | { id: 'cfg'; page: string; snap?: string }
  | { id: 'help'; title: string; text: string }
  | { id: 'graph' }
  | { id: 'message'; text: string; sub?: string };

export interface View {
  x: number;
  y: number;
  k: number;
}

export interface Modal extends Diagnostic {
  wireId?: string;
}

export interface AppState {
  bench: Bench;
  cappo: CappoState;
  ev: Evaluation;
  diags: Diagnostic[];
  nav: Screen[];
  pending: TerminalRef | null;
  selectedWire: string | null;
  modal: Modal | null;
  flash: { refs: TerminalRef[]; at: number } | null;
  view: View;
  /** pedido de enquadramento para a bancada (incrementa) */
  focus: { kind: 'fit' | 'screen'; n: number };
  panel: 'equip' | 'kit' | 'scen' | 'help';
  drawer: boolean;
  /** painel lateral oculto (telas largas) */
  sideHidden: boolean;
  setSideHidden: (v: boolean) => void;
  assistant: boolean;
  activeScenario: string | null;
  /** modo guiado em andamento */
  guide: { g: Guide; skipped: number[]; done: boolean } | null;
  startGuide: (id: string) => void;
  stopGuide: () => void;
  guideShow: (i: number) => void;
  guideSkip: (i: number) => void;
  guideFinish: () => void;
  message: { text: string; sub?: string; until: number } | null;

  // bancada
  addDevice: (type: DeviceType) => void;
  removeDevice: (id: string) => void;
  moveDevice: (id: string, x: number, y: number) => void;
  setProps: <K extends DeviceType>(id: string, patch: Partial<DevicePropsMap[K]>) => void;
  setAmbient: (t: number) => void;
  clickTerminal: (ref: TerminalRef) => void;
  cancelPending: () => void;
  selectWire: (id: string | null) => void;
  removeWire: (id: string) => void;
  clearWires: () => void;
  resetAll: () => void;
  loadScenario: (id: string, level: ScenarioLevel) => void;
  showFlash: (refs: TerminalRef[]) => void;
  closeModal: () => void;
  undoModal: () => void;
  setView: (v: View) => void;
  requestFocus: (kind: 'fit' | 'screen') => void;
  setPanel: (p: AppState['panel']) => void;
  setDrawer: (o: boolean) => void;
  setAssistant: (o: boolean) => void;
  tick: (dt: number) => void;

  // CAPPO
  power: () => void;
  touch: () => void;
  push: (s: Screen) => void;
  replace: (s: Screen) => void;
  pop: () => void;
  home: () => void;
  enterMenu: (which: 'in' | 'out' | 'cfg') => void;
  setInput: (p: Partial<ChannelIn>) => void;
  setOutput: (p: Partial<ChannelOut>) => void;
  setConfig: (p: Partial<CappoConfig>) => void;
  setRt: (p: Partial<CappoState['rt']>) => void;
  setCappo: (fn: (s: CappoState) => CappoState) => void;
  flashMessage: (text: string, sub?: string) => void;
}

/* ───────────── estado inicial ───────────── */

function initialBench(): Bench {
  return { devices: [cappoDevice()], wires: [], ambient: 23 };
}

function initial(): { bench: Bench; cappo: CappoState } {
  const saved = load();
  const cappo = defaultCappo();
  if (!saved) return { bench: initialBench(), cappo };
  const hasCappo = saved.bench.devices.some((d) => d.id === CAPPO_ID);
  const bench: Bench = {
    ...saved.bench,
    devices: hasCappo ? saved.bench.devices : [cappoDevice(), ...saved.bench.devices],
  };
  return {
    bench,
    cappo: {
      ...cappo,
      input: { ...cappo.input, ...saved.input },
      output: { ...cappo.output, ...saved.output },
      config: { ...cappo.config, ...saved.config },
    },
  };
}

let idn = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(idn++).toString(36)}`;

function computed(bench: Bench, cappo: CappoState) {
  const ev = evaluate(bench, cappo);
  return { ev, diags: diagnose(bench, cappo, ev) };
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function persist(s: AppState) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    // salva só preferências: layout da bancada e configurações do CAPPO (sem estados dinâmicos)
    save({ bench: s.bench, input: s.cappo.input, output: s.cappo.output, config: s.cappo.config });
  }, 400);
}

const init = initial();

export const useApp = create<AppState>((set, get) => {
  /** aplica mudança de bancada/CAPPO e recalcula */
  const commit = (bench: Bench, cappo: CappoState, extra: Partial<AppState> = {}) => {
    set({ bench, cappo, ...computed(bench, cappo), ...extra });
    persist(get());
  };

  const withCappo = (fn: (s: CappoState) => CappoState) => {
    const st = get();
    commit(st.bench, fn(st.cappo));
  };

  return {
    bench: init.bench,
    cappo: init.cappo,
    ...computed(init.bench, init.cappo),
    nav: [{ id: 'home' }],
    pending: null,
    selectedWire: null,
    modal: null,
    flash: null,
    view: { x: 40, y: 20, k: 0.8 },
    focus: { kind: 'fit', n: 0 },
    panel: 'equip',
    drawer: false,
    sideHidden: false,
    assistant: typeof window === 'undefined' || window.innerWidth > 820,
    activeScenario: null,
    guide: null,
    startGuide: (id) => {
      const g = buildGuide(id, get().cappo);
      if (!g) return;
      commit(g.start.bench, g.start.cappo, {
        nav: [{ id: 'home' }],
        pending: null,
        selectedWire: null,
        modal: null,
        activeScenario: id,
        drawer: false,
        guide: { g, skipped: [], done: false },
        focus: { kind: 'fit', n: get().focus.n + 1 },
      });
    },
    stopGuide: () => set({ guide: null }),
    guideShow: (i) => {
      const st = get();
      const step = st.guide?.g.steps[i];
      if (!step) return;
      const r = applyStep(step, st.bench, st.cappo);
      commit(r.bench, r.cappo, step.kind === 'power' ? { nav: [{ id: 'home' }] } : {});
    },
    guideSkip: (i) => {
      const gd = get().guide;
      if (gd) set({ guide: { ...gd, skipped: [...gd.skipped, i] } });
    },
    guideFinish: () => {
      const gd = get().guide;
      if (gd) set({ guide: { ...gd, done: true } });
    },
    message: null,

    addDevice: (type) => {
      const st = get();
      if (type === 'cappo') return;
      const spec = specOf(type);
      const { x, y, k } = st.view;
      // perto do centro visível
      const cx = (window.innerWidth / 2 - x) / k;
      const cy = (window.innerHeight / 2 - y) / k;
      const n = st.bench.devices.length;
      const d = makeDevice(type, uid(type), cx - spec.w / 2 + (n % 4) * 24, cy - spec.h / 2 + (n % 4) * 24);
      commit({ ...st.bench, devices: [...st.bench.devices, d] }, st.cappo, { drawer: false });
    },
    removeDevice: (id) => {
      if (id === CAPPO_ID) return;
      const st = get();
      const bench = {
        ...st.bench,
        devices: st.bench.devices.filter((d) => d.id !== id),
        wires: st.bench.wires.filter((w) => !w.a.startsWith(id + ':') && !w.b.startsWith(id + ':')),
      };
      commit(bench, st.cappo, { pending: null });
    },
    moveDevice: (id, x, y) => {
      const st = get();
      const bench = { ...st.bench, devices: st.bench.devices.map((d) => (d.id === id ? { ...d, x, y } : d)) };
      set({ bench });
      persist(get());
    },
    setProps: (id, patch) => {
      const st = get();
      const devices = st.bench.devices.map((d) =>
        d.id === id ? ({ ...d, props: { ...d.props, ...patch } } as Device) : d,
      );
      // Pt100 na ENTRADA: trocar 2/3/4 fios já refaz as ligações e ajusta a Entrada
      const dev = st.bench.devices.find((d) => d.id === id);
      const nw = (patch as { wires?: 2 | 3 | 4 }).wires;
      if (dev?.type === 'rtd' && nw && nw !== dev.props.wires) {
        const r = rewireRtd({ ...st.bench, devices }, st.cappo, id, nw);
        if (r) return commit(r.bench, r.cappo);
      }
      // indicador/transmissor Pt100 na SAÍDA: trocar 2/3 fios refaz as ligações (3 → 1)
      if (
        (dev?.type === 'indicator' || dev?.type === 'txTemp') &&
        dev.props.input === 'Pt100' &&
        nw &&
        nw !== dev.props.wires
      ) {
        const b = rewireInstrument({ ...st.bench, devices }, id, nw as 2 | 3);
        if (b) return commit(b, st.cappo);
      }
      // remove fios de bornes que deixaram de existir (ex.: RTD de 4 → 3 fios)
      const valid = new Set(devices.flatMap((d) => terminalsOf(d).map((t) => t.ref)));
      const wires = st.bench.wires.filter((w) => valid.has(w.a) && valid.has(w.b));
      commit({ ...st.bench, devices, wires }, st.cappo);
    },
    setAmbient: (t) => {
      const st = get();
      commit({ ...st.bench, ambient: t }, st.cappo);
    },
    clickTerminal: (ref) => {
      const st = get();
      if (!st.pending) {
        set({ pending: ref, selectedWire: null });
        return;
      }
      if (st.pending === ref) {
        set({ pending: null });
        return;
      }
      const a = st.ev.nets.terminals.get(st.pending);
      const b = st.ev.nets.terminals.get(ref);
      if (!a || !b) return set({ pending: null });
      const taken = (r: TerminalRef) => st.bench.wires.some((w) => w.a === r || w.b === r);
      const bad = checkConnection(a, b, st.bench, taken);
      if (bad) {
        alertSound();
        set({ pending: null, modal: bad });
        return;
      }
      if (st.bench.wires.some((w) => (w.a === a.ref && w.b === b.ref) || (w.a === b.ref && w.b === a.ref))) {
        set({ pending: null });
        return;
      }
      const kind: Wire['kind'] =
        a.kind === 'pneumatico' ? 'mangueira' : a.kind.startsWith('plug') ? 'plugue' : 'cabo';
      const wire: Wire = { id: uid('w'), a: a.ref, b: b.ref, kind };
      const bench = { ...st.bench, wires: [...st.bench.wires, wire] };
      const c = computed(bench, st.cappo);
      const err = alertFor(c.diags, [a.ref, b.ref]);
      set({ bench, cappo: st.cappo, ...c, pending: null, modal: err ? { ...err, wireId: wire.id } : null });
      if (err) alertSound();
      persist(get());
    },
    cancelPending: () => set({ pending: null, selectedWire: null }),
    selectWire: (id) => set({ selectedWire: id, pending: null }),
    removeWire: (id) => {
      const st = get();
      commit({ ...st.bench, wires: st.bench.wires.filter((w) => w.id !== id) }, st.cappo, {
        selectedWire: null,
      });
    },
    clearWires: () => {
      const st = get();
      commit({ ...st.bench, wires: [] }, st.cappo, { selectedWire: null, pending: null, modal: null });
    },
    resetAll: () => {
      clearSaved();
      const cappo = defaultCappo();
      commit(initialBench(), cappo, {
        nav: [{ id: 'home' }],
        pending: null,
        selectedWire: null,
        modal: null,
        activeScenario: null,
        guide: null,
        focus: { kind: 'fit', n: get().focus.n + 1 },
      });
    },
    loadScenario: (id, level) => {
      const sc = SCENARIOS.find((s) => s.id === id);
      if (!sc) return;
      const { bench, cappo } = sc.build(level, get().cappo);
      commit(bench, cappo, {
        nav: [{ id: 'home' }],
        pending: null,
        selectedWire: null,
        modal: null,
        activeScenario: id,
        drawer: false,
        guide: null,
        focus: { kind: 'fit', n: get().focus.n + 1 },
      });
    },
    showFlash: (refs) => set({ flash: { refs, at: Date.now() } }),
    closeModal: () => set({ modal: null }),
    undoModal: () => {
      const st = get();
      const m = st.modal;
      if (!m) return;
      const refs = m.bornesCorretos.length ? m.bornesCorretos : m.bornesEnvolvidos;
      const bench = m.wireId
        ? { ...st.bench, wires: st.bench.wires.filter((w) => w.id !== m.wireId) }
        : st.bench;
      commit(bench, st.cappo, { modal: null, flash: { refs, at: Date.now() } });
    },
    setView: (view) => set({ view }),
    requestFocus: (kind) => set({ focus: { kind, n: get().focus.n + 1 } }),
    setPanel: (panel) => set({ panel, drawer: true, sideHidden: false }),
    setDrawer: (drawer) => set({ drawer }),
    setSideHidden: (sideHidden) => set({ sideHidden }),
    setAssistant: (assistant) => set({ assistant }),
    tick: (dt) => {
      const st = get();
      const bench = tickBench(st.bench, st.ev, dt);
      let cappo = tickCappo(st.cappo, bench, st.ev, dt);
      let nav = st.nav;
      if (cappo.rt.power === 'shutdown' && st.cappo.rt.power !== 'shutdown') {
        setTimeout(() => {
          const s2 = get();
          if (s2.cappo.rt.power === 'shutdown')
            commit(s2.bench, { ...s2.cappo, rt: { ...s2.cappo.rt, power: 'off' } });
        }, 1600);
      }
      if (cappo.rt.power === 'off') nav = [{ id: 'home' }];
      const message = st.message && st.message.until < Date.now() ? null : st.message;
      if (cappo === st.cappo && bench === st.bench) {
        set({ ...computed(bench, cappo), message });
        return;
      }
      cappo = { ...cappo };
      set({ bench, cappo, nav, message, ...computed(bench, cappo) });
    },

    power: () => {
      const st = get();
      const p = st.cappo.rt.power;
      if (p === 'off') {
        commit(
          st.bench,
          { ...st.cappo, rt: { ...st.cappo.rt, power: 'boot', idle: 0, dimmed: false } },
          { nav: [{ id: 'home' }] },
        );
      } else if (p === 'on' || p === 'boot') {
        commit(st.bench, interruptFunctions({ ...st.cappo, rt: { ...st.cappo.rt, power: 'shutdown' } }));
        setTimeout(() => {
          const s2 = get();
          if (s2.cappo.rt.power === 'shutdown')
            commit(
              s2.bench,
              { ...s2.cappo, rt: { ...s2.cappo.rt, power: 'off' } },
              { nav: [{ id: 'home' }] },
            );
        }, 1600);
      }
    },
    touch: () => {
      const st = get();
      beep(st.cappo.config.volume);
      if (st.cappo.rt.idle > 0 || st.cappo.rt.dimmed)
        set({ cappo: { ...st.cappo, rt: { ...st.cappo.rt, idle: 0, dimmed: false } } });
    },
    push: (s) => set({ nav: [...get().nav, s] }),
    replace: (s) => set({ nav: [...get().nav.slice(0, -1), s] }),
    pop: () => {
      const nav = get().nav;
      set({ nav: nav.length > 1 ? nav.slice(0, -1) : nav });
    },
    home: () => set({ nav: [{ id: 'home' }] }),
    enterMenu: (which) => {
      // entrar em qualquer menu interrompe rampa, leak test e contagens
      withCappo(interruptFunctions);
      set({ nav: [{ id: 'home' }, { id: 'menu', which, page: 0 }] });
    },
    setInput: (p) =>
      withCappo((s) => ({
        ...s,
        input: { ...s.input, ...p },
        rt: { ...s.rt, delta: false, history: [], zero: s.rt.zero },
      })),
    setOutput: (p) =>
      withCappo((s) => {
        const fnChanged = p.fn !== undefined && p.fn !== s.output.fn;
        const value =
          p.value ?? (fnChanged && p.fn ? (DEFAULT_OUT_VALUE[p.fn] ?? s.output.value) : s.output.value);
        return {
          ...s,
          output: { ...s.output, ...p, value },
          rt: fnChanged
            ? { ...s.rt, delta: false, history: [], sw: { state: '—', closeAt: null, openAt: null } }
            : s.rt,
        };
      }),
    setConfig: (p) => withCappo((s) => ({ ...s, config: { ...s.config, ...p } })),
    setRt: (p) => withCappo((s) => ({ ...s, rt: { ...s.rt, ...p } })),
    setCappo: (fn) => withCappo(fn),
    flashMessage: (text, sub) => set({ message: { text, sub, until: Date.now() + 1400 } }),
  };
});

/** Tela estreita (celular): o painel lateral vira gaveta. */
export const isNarrow = () =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 820px)').matches;
