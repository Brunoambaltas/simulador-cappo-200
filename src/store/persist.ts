import type { Bench, CappoState } from '../engine/types';

const KEY = 'simulador-cappo-200:v2';

export interface Saved {
  bench: Bench;
  input: CappoState['input'];
  output: CappoState['output'];
  config: CappoState['config'];
}

export function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    if (!s?.bench?.devices || !s.config) return null;
    // Somente Pt100 IEC é oferecido: converte curvas/elementos antigos salvos
    if (s.input?.rtdCurve) s.input.rtdCurve = 'Pt100 IEC';
    if (s.output?.rtdCurve) s.output.rtdCurve = 'Pt100 IEC';
    for (const d of s.bench.devices) {
      if (d.type === 'rtd') d.props.element = 'Pt100';
      if (d.type === 'indicator' && d.props.wires !== 3) d.props.wires = 2;
      if (d.type === 'smartProbe') {
        if (typeof d.props.tag !== 'string') d.props.tag = 'SP-001';
        if (!['Pt100', 'TC R', 'TC S'].includes(d.props.kind)) d.props.kind = 'Pt100';
      }
    }
    // Probe 1/2/3: tipos do manual (Pt100 IEC, TC R, TC S) e junta de referência
    if (Array.isArray(s.config.probes))
      for (const p of s.config.probes) {
        if (!['Pt100', 'TC R', 'TC S'].includes(p.type)) p.type = 'Pt100';
        if (p.rj !== 'INT' && p.rj !== 'EXT') p.rj = 'INT';
        p.tag = String(p.tag ?? '').slice(0, 8);
      }
    return s;
  } catch {
    return null;
  }
}

export function save(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* modo privado / cota cheia: ignora */
  }
}

export function clearSaved() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignora */
  }
}
