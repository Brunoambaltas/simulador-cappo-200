import { C } from './catalog';
import type { Evaluation } from './evaluate';
import type { Bench, CappoState, Device } from './types';

const OVEN_TAU = 4; // s
const PUMP_TAU = 0.6; // s
const LEAK_RATE = 0.03; // bar/s
const BAT_DRAIN = 0.00002; // V/s
const BAT_CHARGE = 0.002; // V/s

/** Avança a bancada no tempo (forno, bomba, pressostato). Puro: devolve nova bancada. */
export function tickBench(bench: Bench, ev: Evaluation, dt: number): Bench {
  let changed = false;
  const devices = bench.devices.map((d): Device => {
    if (d.type === 'oven') {
      const k = 1 - Math.exp(-dt / OVEN_TAU);
      const temp = d.props.temp + (d.props.setpoint - d.props.temp) * k;
      if (Math.abs(temp - d.props.temp) < 1e-9) return d;
      changed = true;
      return {
        ...d,
        props: { ...d.props, temp: Math.abs(temp - d.props.setpoint) < 1e-6 ? d.props.setpoint : temp },
      };
    }
    if (d.type === 'pump') {
      let { pressure, target } = d.props;
      const k = 1 - Math.exp(-dt / PUMP_TAU);
      pressure += (target - pressure) * k;
      if (Math.abs(pressure - target) < 1e-6) pressure = target;
      if (d.props.leak && Math.abs(pressure) > 1e-4) {
        const drop = Math.sign(pressure) * Math.min(Math.abs(pressure), LEAK_RATE * dt);
        pressure -= drop;
        target = pressure;
      }
      if (pressure === d.props.pressure && target === d.props.target) return d;
      changed = true;
      return { ...d, props: { ...d.props, pressure, target } };
    }
    if (d.type === 'pswitch') {
      const p = ev.pressureAt(`${d.id}:p`);
      let closed = d.props.closed;
      if (!closed && p >= d.props.close) closed = true;
      else if (closed && p <= d.props.open) closed = false;
      if (closed === d.props.closed) return d;
      changed = true;
      return { ...d, props: { ...d.props, closed } };
    }
    return d;
  });
  return changed ? { ...bench, devices } : bench;
}

export const isCharging = (bench: Bench, ev: Evaluation) =>
  bench.devices.some((d) => d.type === 'charger' && ev.nets.plug.get(`${d.id}:plug`) === C('usb'));

/** Avança o CAPPO no tempo (bateria, rampa, leak test, switch teste, pulsos, gráfico, economia). */
export function tickCappo(s: CappoState, bench: Bench, ev: Evaluation, dt: number): CappoState {
  const rt = { ...s.rt };
  const charging = isCharging(bench, ev);
  if (charging) rt.battery = Math.min(4.2, rt.battery + BAT_CHARGE * dt);
  else if (rt.power === 'on') rt.battery = Math.max(2.9, rt.battery - BAT_DRAIN * dt);

  if (rt.power !== 'on') return { ...s, rt };
  rt.clock += dt;

  // manual 6.9: LED pisca em 3,2 V e o CAPPO desliga em 3,1 V ("BATERIA BAIXA")
  if (rt.battery <= 3.1 && !charging) return { ...s, rt: { ...rt, power: 'shutdown' } };

  // Autorampa
  if (s.output.fn === 'autoramp' && rt.ramp.phase !== 'PARADA' && rt.ramp.phase !== 'FINALIZADA') {
    const c = s.config.ramp;
    const r = { ...rt.ramp, timer: rt.ramp.timer + dt };
    const dir = Math.sign(c.end - c.start) || 1;
    const stepAbs = Math.abs(c.step) || Math.abs(c.end - c.start) || 1;
    const atEnd = (v: number) => (dir > 0 ? v >= c.end - 1e-9 : v <= c.end + 1e-9);
    const atStart = (v: number) => (dir > 0 ? v <= c.start + 1e-9 : v >= c.start - 1e-9);
    switch (r.phase) {
      case 'SUBIDA':
        if (r.timer >= c.tUp) {
          r.timer = 0;
          r.value = dir > 0 ? Math.min(c.end, r.value + stepAbs) : Math.max(c.end, r.value - stepAbs);
          if (atEnd(r.value)) r.phase = 'PATAMAR_SUP';
        }
        break;
      case 'PATAMAR_SUP':
        if (r.timer >= c.holdHigh) ((r.timer = 0), (r.phase = 'DESCIDA'));
        break;
      case 'DESCIDA':
        if (r.timer >= c.tDown) {
          r.timer = 0;
          r.value = dir > 0 ? Math.max(c.start, r.value - stepAbs) : Math.min(c.start, r.value + stepAbs);
          if (atStart(r.value)) r.phase = 'PATAMAR_INF';
        }
        break;
      case 'PATAMAR_INF':
        if (r.timer >= c.holdLow) {
          r.timer = 0;
          if (r.cycle < c.cycles) ((r.cycle += 1), (r.phase = 'SUBIDA'));
          else r.phase = 'FINALIZADA';
        }
        break;
    }
    rt.ramp = r;
  }

  // Leak test
  if (s.input.fn === 'leak' && rt.leak.state === 'running') {
    const remaining = rt.leak.remaining - dt;
    rt.leak =
      remaining <= 0
        ? { ...rt.leak, remaining: 0, state: 'done', pEnd: ev.ch1.base }
        : { ...rt.leak, remaining, pEnd: ev.ch1.base };
  }

  // Switch teste
  if (s.output.fn === 'switch' && ev.out.switchClosed !== undefined) {
    const now = ev.out.switchClosed ? 'CLOSED' : 'OPEN';
    if (rt.sw.state !== '—' && now !== rt.sw.state) {
      rt.sw =
        now === 'CLOSED'
          ? { ...rt.sw, state: now, closeAt: ev.ch1.value }
          : { ...rt.sw, state: now, openAt: ev.ch1.value };
    } else if (rt.sw.state === '—') rt.sw = { ...rt.sw, state: now };
  }

  // Pulsos
  if (s.input.fn === 'pulse') {
    const cfg = s.config.pulseIn;
    if (cfg.mode === 'CONTIN.' || rt.pulseTimer < cfg.time) {
      rt.pulseTimer += dt;
      rt.pulseCount += ev.inputHz * dt;
    }
  }

  // Histórico (gráfico)
  const last = rt.history[rt.history.length - 1];
  if (!last || rt.clock - last[0] >= 0.5) {
    const h = [...rt.history, [rt.clock, ev.ch1.value, ev.ch2?.value ?? NaN] as [number, number, number]];
    rt.history = h.length > 720 ? h.slice(h.length - 720) : h;
  }

  // Economia de bateria (desabilitada durante rampa e leak test)
  const busy =
    (s.output.fn === 'autoramp' &&
      (['SUBIDA', 'PATAMAR_SUP', 'DESCIDA', 'PATAMAR_INF'] as string[]).includes(rt.ramp.phase)) ||
    rt.leak.state === 'running';
  rt.idle = busy ? 0 : rt.idle + dt;
  const { dim, off } = s.config.batSave;
  rt.dimmed = dim > 0 && rt.idle > dim * 60;
  if (off > 0 && rt.idle > off * 60 && !charging) rt.power = 'shutdown';

  return { ...s, rt };
}

/** Rampa: iniciar / reiniciar. */
export function rampStart(s: CappoState): CappoState {
  return {
    ...s,
    rt: { ...s.rt, idle: 0, ramp: { phase: 'SUBIDA', value: s.config.ramp.start, cycle: 1, timer: 0 } },
  };
}
export function rampReset(s: CappoState): CappoState {
  return { ...s, rt: { ...s.rt, ramp: { phase: 'PARADA', value: s.config.ramp.start, cycle: 0, timer: 0 } } };
}

/** Entrar em qualquer menu interrompe rampa, leak test e contagens (manual). */
export function interruptFunctions(s: CappoState): CappoState {
  return {
    ...s,
    rt: {
      ...s.rt,
      ramp: { phase: 'PARADA', value: s.config.ramp.start, cycle: 0, timer: 0 },
      leak: { state: 'idle', remaining: 0, pStart: 0, pEnd: 0 },
      pulseCount: 0,
      pulseTimer: 0,
    },
  };
}
