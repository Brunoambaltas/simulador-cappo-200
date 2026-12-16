import {
  effectiveOutput,
  escalaXForward,
  escalaXSignal,
  freqRes,
  OHM_RANGES,
  outLoop,
  outTc,
  P_ATM,
  pressModule,
  V_RANGES,
} from './cappo';
import { C, CAPPO_ID } from './catalog';
import {
  type Element,
  freqBetween,
  loopCurrent,
  type LoopResult,
  resistanceBetween,
  voltageBetween,
} from './circuit';
import { buildNets, type Nets } from './network';
import { probePtResistance, probePtTemp, probeTcEmf, probeTcTemp } from './probe';
import { RTD_RANGES, rtdResistance, rtdTemperature } from './rtd';
import { TC_RANGES, tcEmf, tcTemp } from './thermocouple';
import type { Bench, CappoState, CpSlot, Device, DeviceOf, TerminalRef } from './types';
import { BAR_TO, barTo, tempOut } from './units';

export type ChStatus = 'ok' | 'open' | 'over' | 'under' | 'none' | 'nomodule' | 'error';

export interface ChReading {
  status: ChStatus;
  /** valor na unidade de exibição */
  value: number;
  unit: string;
  res: number;
  /** valor em unidade-base (°C, mA, mV, Ω, bar, Hz) */
  base: number;
  note?: string;
}

export interface TxReading {
  pv: number | null;
  /** corrente que o transmissor quer impor (mA) */
  set: number;
  /** corrente real na malha (mA) */
  mA: number;
  powered: boolean;
  burnout: boolean;
  /** sensor Pt100 em curto: vai para 3,6 mA (NAMUR NE43) */
  short: boolean;
  overRange: boolean;
  loop: LoopResult;
}

export interface Evaluation {
  nets: Nets;
  elements: Element[];
  ch1: ChReading;
  ch2: ChReading | null;
  out: {
    loop?: LoopResult;
    excitation?: { mA: number; ok: boolean };
    simReversed?: boolean;
    switchClosed?: boolean;
  };
  inLoop?: LoopResult;
  tx: Record<string, TxReading>;
  valve: Record<string, { mA: number; pos: number; loop: LoopResult }>;
  indicator: Record<string, { pv: number | null; open: boolean; short: boolean }>;
  cp: Record<string, { bar: number; over: boolean; slot: CpSlot | null }>;
  pressureAt: (ref: TerminalRef) => number;
  /** manômetros sob teste: pressão real (bar) e indicação (bar) */
  gauge: Record<string, { bar: number; reading: number; over: boolean }>;
  /** multímetros sob teste: valor real e indicação (V ou mA); null = aberto */
  dmm: Record<string, { real: number | null; reading: number | null; unit: 'V' | 'mA'; loop?: LoopResult }>;
  /** conversores I/P: corrente recebida e pressão gerada (bar) */
  ipConv: Record<string, { mA: number; bar: number; loop: LoopResult }>;
  sensorTemp: (id: string) => number;
  /** frequência que chega à entrada (para contagem de pulsos) */
  inputHz: number;
}

export const CJ_OFFSET = 0; // diferença entre o sensor interno do CAPPO e o ambiente (°C)

const byType = <K extends Device['type']>(bench: Bench, type: K) =>
  bench.devices.filter((d): d is DeviceOf<K> => d.type === type);

/** Excitação usada por cada leitor de RTD/Ω (mA). */
const EXC_CAPPO = (range: 500 | 4000) => (range === 500 ? 1 : 0.2);
const EXC_TX = 0.5;
const EXC_IND = 1;

export function pressureResolution(fs: number, unit: keyof typeof BAR_TO, abs = false): number {
  const r = pressModule(fs, abs).res * BAR_TO[unit];
  return 10 ** Math.round(Math.log10(r));
}

export function evaluate(bench: Bench, s: CappoState): Evaluation {
  const nets = buildNets(bench);
  const N = nets.elec;
  const on = s.rt.power === 'on';
  const amb = bench.ambient;
  const oven = byType(bench, 'oven')[0];
  const sensorTemp = (id: string) => {
    const d = nets.devices.get(id);
    const inOven = d && 'inOven' in d.props ? (d.props as { inOven: boolean }).inOven : false;
    return oven && inOven ? oven.props.temp : amb;
  };

  /* ── pressões ── */
  const pumpByNet = new Map<string, number>();
  for (const p of byType(bench, 'pump')) {
    for (const port of ['p1', 'p2']) pumpByNet.set(nets.pneu(`${p.id}:${port}`), p.props.pressure);
  }
  const pressureAt = (ref: TerminalRef) => pumpByNet.get(nets.pneu(ref)) ?? 0;

  /* ── elementos base ── */
  const els: Element[] = [];
  for (const d of bench.devices) {
    const id = d.id;
    switch (d.type) {
      case 'tc': {
        const T = sensorTemp(id);
        const e = tcEmf(d.props.tcType, T) - tcEmf(d.props.tcType, amb);
        els.push({ id: `${id}/tc`, owner: id, kind: 'tc', a: `${id}:-`, b: `${id}:+`, emf: e / 1000, R: 5 });
        break;
      }
      case 'rtd': {
        const R = rtdResistance(d.props.element === 'Pt100' ? 'Pt100 IEC' : 'Pt1000 IEC', sensorTemp(id));
        els.push({ id: `${id}/r`, owner: id, kind: 'res', a: `${id}:A1`, b: `${id}:B1`, emf: 0, R });
        break;
      }
      case 'decade':
        els.push({
          id: `${id}/r`,
          owner: id,
          kind: 'res',
          a: `${id}:a`,
          b: `${id}:b`,
          emf: 0,
          R: d.props.ohms,
        });
        break;
      case 'supply24':
        if (d.props.on)
          els.push({
            id: `${id}/v`,
            owner: id,
            kind: 'vsrc',
            a: `${id}:-`,
            b: `${id}:+`,
            emf: 24,
            R: 0.05,
            limit: 100,
          });
        break;
      case 'turbine':
        els.push({
          id: `${id}/f`,
          owner: id,
          kind: 'freq',
          a: `${id}:-`,
          b: `${id}:+`,
          emf: 0,
          R: 1000,
          freq: (d.props.flow * 1000 * d.props.kFactor) / 3600,
          amp: 12,
        });
        break;
      case 'refProbe': {
        const T = sensorTemp(id);
        const { kind, coefs } = d.props;
        if (kind === 'Pt100') {
          const R = probePtResistance(coefs, T);
          els.push({ id: `${id}/r`, owner: id, kind: 'res', a: `${id}:A1`, b: `${id}:B1`, emf: 0, R });
        } else {
          const e = probeTcEmf(kind, coefs, T) - probeTcEmf(kind, coefs, amb);
          els.push({
            id: `${id}/tc`,
            owner: id,
            kind: 'tc',
            a: `${id}:-`,
            b: `${id}:+`,
            emf: e / 1000,
            R: 8,
          });
        }
        break;
      }
      case 'dmm':
        if (d.props.mode === 'mA')
          els.push({ id: `${id}/m`, owner: id, kind: 'meter', a: `${id}:ma`, b: `${id}:com`, emf: 0, R: 10 });
        break;
      case 'ipConv':
        els.push({
          id: `${id}/load`,
          owner: id,
          kind: 'load',
          a: `${id}:+`,
          b: `${id}:-`,
          emf: 0,
          R: 250,
          compliance: 3,
          forwardOnly: true,
        });
        break;
      case 'pswitch':
        if (d.props.closed)
          els.push({
            id: `${id}/sw`,
            owner: id,
            kind: 'switch',
            a: `${id}:C`,
            b: `${id}:NA`,
            emf: 0,
            R: 0.05,
          });
        break;
    }
  }

  /* ── Saída do CAPPO ── */
  const eo = effectiveOutput(s);
  const o = s.output;
  let outEl: Element | undefined;
  if (on) {
    switch (eo.kind) {
      case 'tc': {
        const { tcType: type, rj } = outTc(s);
        const tj = rj === 'INT' ? amb : s.config.rjExt.ch2;
        const mv = tcEmf(type, eo.value) - tcEmf(type, tj);
        els.push({
          id: 'out/v',
          owner: CAPPO_ID,
          kind: 'vsrc',
          a: C('out3'),
          b: C('out2'),
          emf: mv / 1000,
          R: 0.01,
        });
        break;
      }
      case 'v':
        els.push({
          id: 'out/v',
          owner: CAPPO_ID,
          kind: 'vsrc',
          a: C('out3'),
          b: C('out2'),
          emf: eo.value / 1000,
          R: 0.01,
          limit: 10,
        });
        break;
      case 'rtd':
      case 'ohm': {
        const R = eo.kind === 'rtd' ? rtdResistance(o.rtdCurve, eo.value) : eo.value;
        els.push({ id: 'out/r', owner: CAPPO_ID, kind: 'simres', a: C('out3'), b: C('out1'), emf: 0, R });
        break;
      }
      case 'ma':
        outEl =
          outLoop(s) === 'PASSIVO'
            ? {
                id: 'out/i',
                owner: CAPPO_ID,
                kind: 'isrc',
                a: C('out2'),
                b: C('out1'),
                emf: 24,
                R: 0,
                regulate: eo.value,
                forwardOnly: true,
              }
            : {
                id: 'out/i',
                owner: CAPPO_ID,
                kind: 'isrc',
                a: C('out2'),
                b: C('out3'),
                emf: 0,
                R: 0,
                regulate: eo.value,
                compliance: 2,
                forwardOnly: true,
              };
        els.push(outEl);
        break;
      case 'freq':
      case 'pulse': {
        const hz = eo.kind === 'freq' ? eo.value : eo.value / Math.max(1, s.config.pulseOut.time);
        const amp = eo.kind === 'freq' ? s.config.freqOutAmp : s.config.pulseOut.amp;
        els.push({
          id: 'out/f',
          owner: CAPPO_ID,
          kind: 'freq',
          a: C('out3'),
          b: C('out2'),
          emf: 0,
          R: 50,
          freq: hz,
          amp,
        });
        break;
      }
    }
  }

  /* ── Entrada do CAPPO (amperímetro) ── */
  const inp = s.input;
  const inIsMa = inp.fn === 'ma' || (inp.fn === 'escalaX' && s.config.escalaX.type === 'mA');
  // Escala X usa o loop escolhido em Config › Escala X (manual 6.5)
  const inLoopType = inp.fn === 'escalaX' ? s.config.escalaX.loop : inp.loop;
  let meter: Element | undefined;
  if (on && inIsMa) {
    meter =
      inLoopType === 'PASSIVO'
        ? { id: 'in/m', owner: CAPPO_ID, kind: 'meter', a: C('in2'), b: C('in1'), emf: 24, R: 20, limit: 24 }
        : { id: 'in/m', owner: CAPPO_ID, kind: 'meter', a: C('in2'), b: C('in3'), emf: 0, R: 20 };
    els.push(meter);
  }

  /* ── leitura de sensor por um instrumento (Tx / indicador) ── */
  const readSensor = (
    devId: string,
    input: 'TC' | 'Pt100',
    tcType: Parameters<typeof tcEmf>[0],
    exc: number,
    threeWire = false,
  ) => {
    const p = N(`${devId}:i+`);
    const n = N(`${devId}:i-`);
    if (input === 'TC') {
      const v = voltageBetween(els, N, p, n);
      if (v === null) return { pv: null as number | null, exc: 0 };
      return { pv: tcTemp(tcType, v * 1000 + tcEmf(tcType, amb)), exc: 0 };
    }
    // 3 fios: os dois fios A (vermelhos) precisam chegar ao mesmo ponto (o 3º fio compensa o
    // cabo); sem ele o instrumento acusa sensor aberto
    if (threeWire && N(`${devId}:ia`) !== p) return { pv: null, exc };
    const r = resistanceBetween(els, N, p, n);
    if (r.ohms === null || r.ohms > 2000) return { pv: null, exc, reversed: r.reversed };
    // abaixo de ~10 Ω (≈ −220 °C) o Pt100 está em curto (fios A e B no mesmo ponto)
    if (r.ohms < 10) return { pv: null, exc, short: true };
    return { pv: rtdTemperature('Pt100 IEC', r.ohms), exc, sim: !!r.sim };
  };

  /* ── transmissores ── */
  const tx: Evaluation['tx'] = {};
  const txSet: Record<
    string,
    { set: number; pv: number | null; burnout: boolean; short?: boolean; over: boolean }
  > = {};
  for (const d of byType(bench, 'txTemp')) {
    const r = readSensor(d.id, d.props.input, d.props.tcType, EXC_TX, d.props.wires === 3);
    const { lo, hi, zeroErr, spanErr } = d.props;
    let set: number;
    let over = false;
    if (r.short) set = 3.6;
    else if (r.pv === null) set = 21;
    else {
      const f = (r.pv - lo) / (hi - lo);
      set = 4 + 16 * f + zeroErr + spanErr * f;
      if (set > 20.5) ((set = 20.5), (over = true));
      if (set < 3.8) ((set = 3.8), (over = true));
    }
    txSet[d.id] = { set, pv: r.pv, burnout: r.pv === null && !r.short, short: !!r.short, over };
    els.push({
      id: `${d.id}/tx`,
      owner: d.id,
      kind: 'tx',
      a: `${d.id}:+`,
      b: `${d.id}:-`,
      emf: 0,
      R: 0,
      regulate: set,
      compliance: 10,
      forwardOnly: true,
    });
  }
  for (const d of byType(bench, 'txPress')) {
    const p = pressureAt(`${d.id}:p`);
    const { lo, hi, zeroErr, spanErr } = d.props;
    const f = (p - lo) / (hi - lo);
    let set = 4 + 16 * f + zeroErr + spanErr * f;
    let over = false;
    if (set > 20.5) ((set = 20.5), (over = true));
    if (set < 3.8) ((set = 3.8), (over = true));
    txSet[d.id] = { set, pv: p, burnout: false, over };
    els.push({
      id: `${d.id}/tx`,
      owner: d.id,
      kind: 'tx',
      a: `${d.id}:+`,
      b: `${d.id}:-`,
      emf: 0,
      R: 0,
      regulate: set,
      compliance: 10,
      forwardOnly: true,
    });
  }
  for (const d of byType(bench, 'valve')) {
    els.push({
      id: `${d.id}/load`,
      owner: d.id,
      kind: 'load',
      a: `${d.id}:+`,
      b: `${d.id}:-`,
      emf: 0,
      R: 50,
      compliance: 8,
      forwardOnly: true,
    });
  }

  for (const [id, t] of Object.entries(txSet)) {
    const el = els.find((e) => e.id === `${id}/tx`)!;
    const loop = loopCurrent(els, N, el);
    const mA = Math.max(0, loop.mA);
    tx[id] = {
      pv: t.pv,
      set: t.set,
      mA,
      powered: mA > 0.5,
      burnout: t.burnout,
      short: !!t.short,
      overRange: t.over,
      loop,
    };
  }
  const valve: Evaluation['valve'] = {};
  for (const d of byType(bench, 'valve')) {
    const loop = loopCurrent(
      els,
      N,
      els.find((e) => e.id === `${d.id}/load`)!,
    );
    const mA = Math.max(0, loop.mA);
    const pos = mA < 3.6 ? 0 : Math.min(1, Math.max(0, (mA - 4) / 16));
    valve[d.id] = { mA, pos, loop };
  }
  const indicator: Evaluation['indicator'] = {};
  for (const d of byType(bench, 'indicator')) {
    const r = readSensor(d.id, d.props.input, d.props.tcType, EXC_IND, d.props.wires === 3);
    indicator[d.id] = { pv: r.pv, open: r.pv === null && !r.short, short: !!r.short };
  }

  /* ── conversores I/P (geram pressão a partir da corrente) ── */
  const ipConv: Evaluation['ipConv'] = {};
  for (const d of byType(bench, 'ipConv')) {
    const loop = loopCurrent(
      els,
      N,
      els.find((e) => e.id === `${d.id}/load`)!,
    );
    const mA = Math.max(0, loop.mA);
    const f = (mA - 4) / 16;
    const bar =
      mA < 3.8 ? 0 : Math.max(0, Math.min(1.2, 0.2 + 0.8 * f + d.props.zeroErr + d.props.spanErr * f));
    ipConv[d.id] = { mA, bar, loop };
    const net = nets.pneu(`${d.id}:p`);
    pumpByNet.set(net, Math.max(pumpByNet.get(net) ?? 0, bar));
  }

  /* ── manômetros sob teste ── */
  const gauge: Evaluation['gauge'] = {};
  for (const d of byType(bench, 'gauge')) {
    const bar = pressureAt(`${d.id}:p`);
    const { fs, zeroErr, spanErr } = d.props;
    const reading = Math.max(0, Math.min(fs * 1.08, bar + zeroErr + spanErr * (bar / fs)));
    gauge[d.id] = { bar, reading, over: bar > fs * 1.05 };
  }

  /* ── multímetros sob teste ── */
  const dmm: Evaluation['dmm'] = {};
  for (const d of byType(bench, 'dmm')) {
    const { mode, zeroErr, spanErr } = d.props;
    if (mode === 'V') {
      const v = voltageBetween(els, N, N(`${d.id}:v`), N(`${d.id}:com`));
      dmm[d.id] = { real: v, reading: v === null ? null : v * (1 + spanErr) + zeroErr, unit: 'V' };
    } else {
      const loop = loopCurrent(
        els,
        N,
        els.find((e) => e.id === `${d.id}/m`)!,
      );
      const mA = loop.closed && Number.isFinite(loop.mA) ? loop.mA : loop.closed ? 999 : null;
      dmm[d.id] = {
        real: mA,
        reading: mA === null ? null : mA * (1 + spanErr) + zeroErr * 10,
        unit: 'mA',
        loop,
      };
    }
  }

  /* ── módulos de pressão ── */
  const cp: Evaluation['cp'] = {};
  const moduleAt = (slot: CpSlot): DeviceOf<'cpModule'> | undefined => {
    const other = nets.plug.get(C(slot.toLowerCase()));
    if (!other) return undefined;
    const d = nets.devices.get(other.split(':')[0]);
    return d?.type === 'cpModule' ? d : undefined;
  };
  for (const d of byType(bench, 'cpModule')) {
    const bar = pressureAt(`${d.id}:p`);
    const plugged = nets.plug.get(`${d.id}:plug`);
    const slot = plugged === C('cp1') ? 'CP1' : plugged === C('cp2') ? 'CP2' : null;
    const ab = bar + (d.props.abs ? P_ATM : 0);
    cp[d.id] = { bar, over: ab > 1.1 * d.props.fs, slot };
  }

  const unitP = s.config.pressUnit;
  const tu = s.config.tempUnit;
  const pressureReading = (slot: CpSlot, applyZero: boolean): ChReading => {
    const m = moduleAt(slot);
    const res = m ? pressureResolution(m.props.fs, unitP, m.props.abs) : 0.001;
    if (!m) return { status: 'nomodule', value: 0, unit: unitP, res, base: 0 };
    const mod = pressModule(m.props.fs, m.props.abs);
    // módulo absoluto (ABS) soma a pressão atmosférica
    const bar = pressureAt(`${m.id}:p`) + (mod.abs ? P_ATM : 0);
    const z = applyZero ? s.rt.zero[slot] : 0;
    const v = bar - z;
    const fs = mod.fs;
    if (bar > 1.1 * fs)
      return { status: 'over', value: barTo(v, unitP), unit: unitP, res, base: v, note: 'OVER' };
    if (bar < mod.min - 0.05 * (fs - mod.min))
      return { status: 'under', value: barTo(v, unitP), unit: unitP, res, base: v };
    return {
      status: 'ok',
      value: barTo(v, unitP),
      unit: unitP,
      res,
      base: v,
      note: z !== 0 ? '(Z)' : undefined,
    };
  };

  /** Probe AUX: Smart Probe no conector do topo, com a própria curva gravada. */
  const probeAuxReading = (): ChReading => {
    const other = nets.plug.get(C('sp'));
    const d = other ? nets.devices.get(other.split(':')[0]) : undefined;
    if (!d || d.type !== 'smartProbe')
      return { status: 'nomodule', value: 0, unit: tu, res: 0.001, base: 0, note: 'PROBE AUX' };
    // a Smart Probe traz os próprios coeficientes de calibração gravados: lê a temperatura real
    const T = sensorTemp(d.id);
    return { status: 'ok', value: tempOut(T, tu), unit: tu, res: 0.001, base: T };
  };

  /**
   * Probe 1/2/3 (manual 7.8/7.9): sensor padrão ligado nos bornes da ENTRADA.
   * Pt100 IEC sempre a 4 fios (A em 1+2, B em 3+4); termopar R/S com + no borne 2 e − no 3.
   * A temperatura sai da curva com os coeficientes do certificado digitados no CAPPO.
   */
  const probeReading = (idx: 1 | 2 | 3): ChReading => {
    const cfg = s.config.probes[idx - 1];
    const coefs = { A: cfg.A, B: cfg.B, C: cfg.C, R0: cfg.R0 };
    if (cfg.type === 'Pt100') {
      const open: ChReading = { status: 'open', value: 0, unit: tu, res: 0.001, base: NaN };
      if (N(C('in1')) !== N(C('in2')) || N(C('in3')) !== N(C('in4'))) return open;
      const r = resistanceBetween(els, N, N(C('in1')), N(C('in3')));
      if (r.ohms === null) return open;
      if (r.ohms > 500) return { ...open, status: 'over' };
      const T = probePtTemp(coefs, r.ohms);
      const st: ChStatus = T > 850 ? 'over' : T < -200 ? 'under' : 'ok';
      return { status: st, value: tempOut(T, tu), unit: tu, res: 0.001, base: T };
    }
    const v = voltageBetween(els, N, N(C('in2')), N(C('in3')));
    if (v === null) return { status: 'open', value: 0, unit: tu, res: 0.01, base: NaN };
    const tj = cfg.rj === 'INT' ? amb + CJ_OFFSET : s.config.rjExt.ch1;
    const T = probeTcTemp(cfg.type, coefs, v * 1000 + probeTcEmf(cfg.type, coefs, tj));
    const st: ChStatus = T > 1768 ? 'over' : T < -50 ? 'under' : 'ok';
    return { status: st, value: tempOut(T, tu), unit: tu, res: 0.01, base: T };
  };

  /* ── leitura do canal 1 ── */
  let inLoop: LoopResult | undefined;
  let inputHz = 0;
  const none: ChReading = { status: 'none', value: 0, unit: '', res: 1, base: 0 };
  const ch1 = ((): ChReading => {
    if (!on || !inp.fn) return none;
    const p2 = N(C('in2'));
    const p3 = N(C('in3'));
    switch (inp.fn) {
      case 'tc': {
        const r = TC_RANGES[inp.tcType];
        const v = voltageBetween(els, N, p2, p3);
        if (v === null) return { status: 'open', value: 0, unit: tu, res: r.res, base: NaN };
        const tj = inp.rj === 'INT' ? amb + CJ_OFFSET : s.config.rjExt.ch1;
        const T = tcTemp(inp.tcType, v * 1000 + tcEmf(inp.tcType, tj));
        const st: ChStatus = T > r.max ? 'over' : T < r.min ? 'under' : 'ok';
        return { status: st, value: tempOut(T, tu), unit: tu, res: r.res, base: T };
      }
      case 'rtd':
      case 'ohm': {
        const isRtd = inp.fn === 'rtd';
        const range = isRtd ? (inp.rtdCurve === 'Pt1000 IEC' ? 4000 : 500) : inp.ohmRange;
        const unit = isRtd ? tu : 'Ω';
        const res = isRtd ? RTD_RANGES[inp.rtdCurve].res : OHM_RANGES[range].res;
        const open: ChReading = { status: 'open', value: 0, unit, res, base: NaN };
        if (N(C('in1')) !== N(C('in2'))) return open;
        if (inp.wires === 4 && N(C('in3')) !== N(C('in4'))) return open;
        const r = resistanceBetween(els, N, N(C('in1')), p3);
        if (r.reversed && r.ohms === null) return { ...open, status: 'error', note: 'EXC' };
        if (r.ohms === null) return open;
        if (r.ohms > range * 1.02) return { ...open, status: 'over' };
        if (!isRtd) return { status: 'ok', value: r.ohms, unit, res, base: r.ohms };
        const T = rtdTemperature(inp.rtdCurve, r.ohms);
        const rr = RTD_RANGES[inp.rtdCurve];
        const st: ChStatus = T > rr.max ? 'over' : T < rr.min ? 'under' : 'ok';
        return { status: st, value: tempOut(T, tu), unit, res, base: T };
      }
      case 'ma':
      case 'escalaX': {
        const ex = s.config.escalaX;
        const exRes = 10 ** -ex.dec;
        if (inp.fn === 'escalaX' && ex.type !== 'mA') {
          const v = voltageBetween(els, N, p2, p3);
          if (v === null) return { status: 'open', value: 0, unit: ex.unit, res: exRes, base: NaN };
          const sig = escalaXSignal(ex);
          const x = sig.unit === 'mV' ? v * 1000 : v;
          const st: ChStatus = x > sig.max ? 'over' : x < sig.min ? 'under' : 'ok';
          return { status: st, value: escalaXForward(x, ex), unit: ex.unit, res: exRes, base: x };
        }
        inLoop = loopCurrent(els, N, meter!);
        const max = inLoopType === 'PASSIVO' ? 21 : 51;
        const mA = Number.isFinite(inLoop.mA) ? inLoop.mA : 99;
        const status: ChStatus = mA > max ? 'over' : 'ok';
        if (inp.fn === 'escalaX')
          return { status, value: escalaXForward(mA, ex), unit: ex.unit, res: exRes, base: mA };
        return { status, value: mA, unit: 'mA', res: 0.0001, base: mA };
      }
      case 'v': {
        const r = V_RANGES[inp.vRange];
        const v = voltageBetween(els, N, p2, p3);
        if (v === null) return { status: 'open', value: 0, unit: r.unit, res: r.res, base: NaN };
        const disp = r.unit === 'mV' ? v * 1000 : v;
        const st: ChStatus = disp > r.max ? 'over' : disp < r.min ? 'under' : 'ok';
        return { status: st, value: disp, unit: r.unit, res: r.res, base: v * 1000 };
      }
      case 'probe':
        return probeReading(inp.probe);
      case 'probeAux':
        return probeAuxReading();
      case 'pressure':
        return pressureReading(inp.cp, true);
      case 'leak':
        return pressureReading(inp.cp, false);
      case 'freq':
      case 'pulse': {
        const f = freqBetween(els, N, p2, p3);
        inputHz = f && !f.reversed && f.amp >= 2 ? f.hz : 0;
        if (inp.fn === 'pulse')
          return { status: 'ok', value: s.rt.pulseCount, unit: 'pulsos', res: 1, base: inputHz };
        if (!f) return { status: 'open', value: 0, unit: 'Hz', res: 0.01, base: NaN };
        const res = freqRes(inputHz);
        if (inputHz > 50000) return { status: 'over', value: inputHz, unit: 'Hz', res, base: inputHz };
        return { status: 'ok', value: inputHz, unit: 'Hz', res, base: inputHz };
      }
    }
    return none;
  })();

  /* ── Saída: checagens e canal 2 ── */
  const out: Evaluation['out'] = {};
  if (on && outEl) out.loop = loopCurrent(els, N, outEl);
  if (on && (eo.kind === 'rtd' || eo.kind === 'ohm')) {
    // quem está excitando a simulação?
    const n3 = N(C('out3'));
    const n1 = N(C('out1'));
    const readers: { src: string; sink: string; exc: number }[] = [];
    for (const d of byType(bench, 'txTemp'))
      if (d.props.input === 'Pt100')
        readers.push({ src: N(`${d.id}:i+`), sink: N(`${d.id}:i-`), exc: EXC_TX });
    for (const d of byType(bench, 'indicator'))
      if (d.props.input === 'Pt100')
        readers.push({ src: N(`${d.id}:i+`), sink: N(`${d.id}:i-`), exc: EXC_IND });
    if (inp.fn === 'rtd' || inp.fn === 'ohm')
      readers.push({
        src: N(C('in1')),
        sink: N(C('in3')),
        exc: EXC_CAPPO(inp.fn === 'rtd' ? (inp.rtdCurve === 'Pt1000 IEC' ? 4000 : 500) : inp.ohmRange),
      });
    for (const r of readers) {
      if (r.src === n3 && r.sink === n1) {
        const R = els.find((e) => e.id === 'out/r')!.R;
        const ok = R <= 500 ? r.exc >= 0.15 && r.exc <= 3 : r.exc >= 0.1 && r.exc <= 0.4;
        out.excitation = { mA: r.exc, ok };
      } else if (r.src === n1 && r.sink === n3) out.simReversed = true;
    }
  }
  if (on && o.fn === 'switch') {
    // manual 8.10: contato seco entre os bornes 1 e 2 da SAÍDA (2 e 3 só para contato energizado)
    const r = resistanceBetween(els, N, N(C('out1')), N(C('out2')));
    out.switchClosed = r.ohms !== null && r.ohms < 10;
  }

  const ch2 = ((): ChReading | null => {
    if (!on || !o.fn) return null;
    if (o.fn === 'pressure') return pressureReading(o.cp, true);
    if (o.fn === 'probeAux') return probeAuxReading();
    return null;
  })();

  return {
    nets,
    elements: els,
    ch1,
    ch2,
    out,
    inLoop,
    tx,
    valve,
    indicator,
    cp,
    pressureAt,
    gauge,
    dmm,
    ipConv,
    sensorTemp,
    inputHz,
  };
}
