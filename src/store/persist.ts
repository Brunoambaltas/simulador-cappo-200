import { CFG_MENU, defaultConfig } from '../engine/cappo';
import { terminalsOf } from '../engine/catalog';

/** manual 6.11: só os 9 ícones da página 1 da Config (sem LANGUAGE) podem ser bloqueados */
const LOCKABLE_CFG = CFG_MENU[0].filter((m) => m.id !== 'lang').map((m) => `cfg:${m.id}`);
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
      if ((d.type === 'indicator' || d.type === 'txTemp') && d.props.wires !== 3) d.props.wires = 2;
      if (d.type === 'smartProbe') {
        if (typeof d.props.tag !== 'string') d.props.tag = 'SP-001';
        if (!['Pt100', 'TC R', 'TC S'].includes(d.props.kind)) d.props.kind = 'Pt100';
      }
    }
    // fios de bornes que não existem mais (ex.: 3º fio do Pt100 mudou de lado)
    const valid = new Set(s.bench.devices.flatMap((d) => terminalsOf(d).map((t) => t.ref)));
    if (Array.isArray(s.bench.wires))
      s.bench.wires = s.bench.wires.filter((w) => valid.has(w.a) && valid.has(w.b));
    // Probe 1/2/3: tipos do manual (Pt100 IEC, TC R, TC S) e junta de referência
    if (Array.isArray(s.config.probes))
      for (const p of s.config.probes) {
        if (!['Pt100', 'TC R', 'TC S'].includes(p.type)) p.type = 'Pt100';
        if (p.rj !== 'INT' && p.rj !== 'EXT') p.rj = 'INT';
        p.tag = String(p.tag ?? '').slice(0, 8);
      }
    // versões antigas: Autorampa sem TC/loop próprios, Escala X só mA/V, senha alfanumérica
    const def = defaultConfig();
    s.config.ramp = { ...def.ramp, ...s.config.ramp };
    const ex = { ...def.escalaX, ...s.config.escalaX } as CappoState['config']['escalaX'] & { type: string };
    if (!['mV210', 'mV2100', 'V20', 'mA'].includes(ex.type)) ex.type = 'V20';
    ex.unit = String(ex.unit ?? '').slice(0, 4);
    s.config.escalaX = ex;
    const pr = { ...def.protection, ...s.config.protection };
    if (!/^\d{1,6}$/.test(pr.password)) pr.password = def.protection.password;
    pr.locked = (pr.locked ?? []).filter((k) => LOCKABLE_CFG.includes(k));
    s.config.protection = pr;
    s.config.header = { ...def.header, ...s.config.header };
    s.config.header.text = String(s.config.header.text ?? '').slice(
      0,
      [60, 30, 11, 8][s.config.header.size - 1] ?? 11,
    );
    s.config.freqOutAmp = Math.round(s.config.freqOutAmp ?? 5);
    if (s.config.pulseOut) s.config.pulseOut.amp = Math.round(s.config.pulseOut.amp ?? 5);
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
