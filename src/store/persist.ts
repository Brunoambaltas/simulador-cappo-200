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
    for (const d of s.bench.devices) if (d.type === 'rtd') d.props.element = 'Pt100';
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
