import { describe, expect, it } from 'vitest';
import { defaultCappo } from './cappo';
import { C, makeDevice } from './catalog';
import { alertFor, diagnose } from './diagnose';
import { evaluate } from './evaluate';
import { SCENARIOS, cappoDevice } from './scenarios';
import { rampStart, tickBench, tickCappo } from './tick';
import type { Bench, CappoState } from './types';

function run(bench: Bench, cappo: CappoState, seconds: number) {
  let b = bench;
  let c = cappo;
  for (let t = 0; t < seconds; t += 0.1) {
    const ev = evaluate(b, c);
    b = tickBench(b, ev, 0.1);
    c = tickCappo(c, b, ev, 0.1);
  }
  return { bench: b, cappo: c, ev: evaluate(b, c) };
}

describe('cenários guiados — "Ligações + configurar CAPPO"', () => {
  for (const sc of SCENARIOS) {
    it(sc.title, () => {
      const built = sc.build('full', defaultCappo());
      const { bench, cappo, ev } = run(built.bench, built.cappo, 3);
      const diags = diagnose(bench, cappo, ev);
      const errs = diags.filter((d) => d.nivel === 'erro');
      expect(errs.map((e) => e.titulo)).toEqual([]);
      expect(diags.filter((d) => d.nivel === 'aviso').map((e) => e.titulo)).toEqual([]);
      if (sc.id === 's6' || sc.id === 's7') expect(diags.some((d) => d.nivel === 'ok')).toBe(true);
      else expect(ev.ch1.status).toBe('ok');
    });
  }

  it('cenário 3: 250 °C simulados → ≈ 12,02 mA (zero +0,06, span −0,09)', () => {
    const { bench, cappo } = SCENARIOS[2].build('full', defaultCappo());
    const ev = evaluate(bench, cappo);
    expect(ev.ch1.value).toBeCloseTo(12.015, 3);
    expect(Math.abs(ev.ch1.value - 12.02)).toBeLessThan(0.006);
  });

  it('cenário 1: TC K a 200 °C com Rj INT lê 200 °C; com Rj EXT = 0 °C lê ~ 200 − ambiente', () => {
    const { bench, cappo } = SCENARIOS[0].build('full', defaultCappo());
    const b2 = {
      ...bench,
      devices: bench.devices.map((d) => (d.type === 'oven' ? { ...d, props: { ...d.props, temp: 200 } } : d)),
    };
    expect(evaluate(b2, cappo).ch1.value).toBeCloseTo(200, 6);
    const ext = { ...cappo, input: { ...cappo.input, rj: 'EXT' as const } };
    const v = evaluate(b2, ext).ch1.value;
    expect(v).toBeLessThan(180);
    expect(v).toBeGreaterThan(175);
    expect(
      diagnose(b2, ext, evaluate(b2, ext)).some((d) => d.titulo === 'Rj Externa com termopar real'),
    ).toBe(true);
  });

  it('cenário 2: Pt100 a 100 °C lê 100,00 °C', () => {
    const { bench, cappo } = SCENARIOS[1].build('full', defaultCappo());
    const b2 = {
      ...bench,
      devices: bench.devices.map((d) => (d.type === 'oven' ? { ...d, props: { ...d.props, temp: 100 } } : d)),
    };
    expect(evaluate(b2, cappo).ch1.value).toBeCloseTo(100, 6);
  });

  it('cenário 4: 5 bar → 12 mA ± erro; CP1 na 2ª entrada', () => {
    const { bench, cappo } = SCENARIOS[3].build('full', defaultCappo());
    const ev = evaluate(bench, cappo);
    expect(ev.ch2?.value).toBeCloseTo(5, 6);
    expect(ev.ch1.value).toBeCloseTo(4 + 8 + 0.04 - 0.03, 6);
  });

  it('cenário 6/7: indicador e válvula', () => {
    let r = SCENARIOS[5].build('full', defaultCappo());
    let ev = evaluate(r.bench, r.cappo);
    expect(ev.indicator.ti1.pv).toBeCloseTo(100, 6);
    r = SCENARIOS[6].build('full', defaultCappo());
    ev = evaluate(r.bench, r.cappo);
    expect(ev.valve.fv1.pos).toBeCloseTo(0.5, 6);
  });

  it('cenário 8: pressostato fecha em 6,0 e abre em 5,5 com memória da Entrada', () => {
    const r = SCENARIOS[7].build('full', defaultCappo());
    const setP = (b: Bench, p: number): Bench => ({
      ...b,
      devices: b.devices.map((d) => (d.type === 'pump' ? { ...d, props: { ...d.props, target: p } } : d)),
    });
    let st = run(setP(r.bench, 7), r.cappo, 0.5);
    for (let p = 0; p <= 7; p += 0.05) st = run(setP(st.bench, p), st.cappo, 0.3);
    expect(st.cappo.rt.sw.state).toBe('CLOSED');
    expect(st.cappo.rt.sw.closeAt!).toBeGreaterThan(5.9);
    expect(st.cappo.rt.sw.closeAt!).toBeLessThan(6.2);
    for (let p = 7; p >= 4; p -= 0.05) st = run(setP(st.bench, p), st.cappo, 0.3);
    expect(st.cappo.rt.sw.state).toBe('OPEN');
    expect(st.cappo.rt.sw.openAt!).toBeLessThan(5.55);
  });

  it('cenário 9: leak test registra queda', () => {
    const r = SCENARIOS[8].build('full', defaultCappo());
    const ev0 = evaluate(r.bench, r.cappo);
    const c = {
      ...r.cappo,
      rt: {
        ...r.cappo.rt,
        leak: { state: 'running' as const, remaining: 5, pStart: ev0.ch1.base, pEnd: ev0.ch1.base },
      },
    };
    const st = run(r.bench, c, 6);
    expect(st.cappo.rt.leak.state).toBe('done');
    expect(st.cappo.rt.leak.pStart - st.cappo.rt.leak.pEnd).toBeGreaterThan(0.1);
  });

  it('cenário 10: autorampa percorre as fases e a Entrada acompanha', () => {
    const r = SCENARIOS[9].build('full', defaultCappo());
    let st = run(r.bench, rampStart(r.cappo), 4.1);
    expect(st.cappo.rt.ramp.phase).toBe('SUBIDA');
    expect(st.ev.ch1.value).toBeCloseTo(40, 6);
    st = run(st.bench, st.cappo, 60);
    expect(st.cappo.rt.ramp.phase).toBe('FINALIZADA');
  });

  it('cenário 12: 36 m³/h com K = 36 → 360 Hz', () => {
    const r = SCENARIOS[11].build('full', defaultCappo());
    expect(evaluate(r.bench, r.cappo).ch1.value).toBeCloseTo(360, 6);
  });
});

describe('alertas de ligação', () => {
  const base = (): { bench: Bench; cappo: CappoState } => {
    const c = defaultCappo();
    return {
      bench: { devices: [cappoDevice(), makeDevice('tc', 'tc1', 400, 0)], wires: [], ambient: 23 },
      cappo: { ...c, input: { ...c.input, fn: 'tc' }, rt: { ...c.rt, power: 'on' } },
    };
  };
  it('negativo vermelho no borne 4 → "Negativo do termopar no borne errado", corretos = borne 3', () => {
    const { bench, cappo } = base();
    bench.wires.push(
      { id: 'w1', a: 'tc1:+', b: C('in2'), kind: 'cabo' },
      { id: 'w2', a: 'tc1:-', b: C('in4'), kind: 'cabo' },
    );
    const d = alertFor(diagnose(bench, cappo, evaluate(bench, cappo)), ['tc1:-', C('in4')]);
    expect(d?.titulo).toBe('Negativo do termopar no borne errado');
    expect(d?.bornesCorretos).toEqual([C('in3')]);
  });
  it('termopar invertido', () => {
    const { bench, cappo } = base();
    bench.wires.push(
      { id: 'w1', a: 'tc1:+', b: C('in3'), kind: 'cabo' },
      { id: 'w2', a: 'tc1:-', b: C('in2'), kind: 'cabo' },
    );
    const d = diagnose(bench, cappo, evaluate(bench, cappo));
    expect(d[0].titulo).toBe('Termopar invertido');
    expect(d[0].explicacao).toMatch(/vermelho é o negativo/);
  });
  it('termopar na SAÍDA e tipo diferente', () => {
    const { bench, cappo } = base();
    bench.wires.push({ id: 'w1', a: 'tc1:+', b: C('out2'), kind: 'cabo' });
    expect(diagnose(bench, cappo, evaluate(bench, cappo))[0].titulo).toBe('Termopar ligado na SAÍDA');
    bench.wires = [
      { id: 'w1', a: 'tc1:+', b: C('in2'), kind: 'cabo' },
      { id: 'w2', a: 'tc1:-', b: C('in3'), kind: 'cabo' },
    ];
    const c2 = { ...cappo, input: { ...cappo.input, tcType: 'J' as const } };
    expect(diagnose(bench, c2, evaluate(bench, c2))[0].titulo).toBe(
      'Tipo do termopar diferente do configurado',
    );
  });
  it('loop invertido e fonte em curto', () => {
    const c = defaultCappo();
    const cappo = { ...c, input: { ...c.input, fn: 'ma' as const }, rt: { ...c.rt, power: 'on' as const } };
    const bench: Bench = {
      devices: [cappoDevice(), makeDevice('txTemp', 'tt1', 400, 0), makeDevice('supply24', 'ps', 400, 300)],
      wires: [
        { id: 'w1', a: 'tt1:+', b: C('in2'), kind: 'cabo' },
        { id: 'w2', a: 'tt1:-', b: C('in1'), kind: 'cabo' },
        { id: 'w3', a: 'ps:+', b: 'ps:-', kind: 'cabo' },
      ],
      ambient: 23,
    };
    const ev = evaluate(bench, cappo);
    expect(ev.ch1.value).toBe(0);
    const t = diagnose(bench, cappo, ev).map((d) => d.titulo);
    expect(t).toContain('Loop 4–20 mA invertido');
    expect(t).toContain('Fonte de 24 V em curto');
  });
  it('excitação de RTD invertida na simulação', () => {
    const r = SCENARIOS[5].build('full', defaultCappo());
    r.bench.wires = [
      { id: 'a', a: 'ti1:i+', b: C('out1'), kind: 'cabo' },
      { id: 'b', a: 'ti1:i-', b: C('out3'), kind: 'cabo' },
    ];
    const ev = evaluate(r.bench, r.cappo);
    expect(ev.indicator.ti1.open).toBe(true);
    expect(diagnose(r.bench, r.cappo, ev)[0].titulo).toBe('Excitação de RTD invertida');
  });
  it('transmissor sem sensor entra em burnout (21 mA)', () => {
    const r = SCENARIOS[2].build('full', defaultCappo());
    r.bench.wires = r.bench.wires.filter((x) => !x.a.includes('i'));
    const ev = evaluate(r.bench, r.cappo);
    expect(ev.ch1.value).toBeCloseTo(21, 6);
    expect(diagnose(r.bench, r.cappo, ev).some((d) => d.titulo === 'Transmissor em burnout')).toBe(true);
  });
  it('sobrepressão no módulo de 2 bar mostra OVER', () => {
    const r = SCENARIOS[8].build('full', defaultCappo());
    r.bench.devices = r.bench.devices.map((d) =>
      d.type === 'cpModule' ? { ...d, props: { fs: 2 as const } } : d,
    );
    const ev = evaluate(r.bench, r.cappo);
    expect(ev.ch1.status).toBe('over');
    expect(ev.ch1.note).toBe('OVER');
    expect(diagnose(r.bench, r.cappo, ev)[0].titulo).toMatch(/Sobrepressão no módulo/);
  });
});
