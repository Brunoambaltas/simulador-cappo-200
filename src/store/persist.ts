import type { Bench, CappoState } from '../engine/types';

const KEY = 'simulador-cappo-200:v1';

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
