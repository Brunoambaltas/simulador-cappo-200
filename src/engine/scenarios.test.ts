import { describe, expect, it } from 'vitest';
import { defaultCappo } from './cappo';
import { C, makeDevice } from './catalog';
import { certificateCoefs } from './probe';
import { TC_COLORS } from './thermocouple';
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
      if (['s6', 's7', 's14', 's15', 's22'].includes(sc.id))
        expect(diags.some((d) => d.nivel === 'ok')).toBe(true);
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

const sc = (id: string) => {
  const r = SCENARIOS.find((x) => x.id === id)!.build('full', defaultCappo());
  return { ...r, ev: evaluate(r.bench, r.cappo) };
};
const setProps = (b: Bench, type: string, p: object): Bench => ({
  ...b,
  devices: b.devices.map((d) => (d.type === type ? ({ ...d, props: { ...d.props, ...p } } as typeof d) : d)),
});

describe('novos equipamentos', () => {
  it('cenário 13: manômetro indica pressão + erros; CAPPO lê o padrão', () => {
    const { ev } = sc('s13');
    expect(ev.ch1.base).toBeCloseTo(5, 6);
    expect(ev.gauge.pg1.bar).toBeCloseTo(5, 6);
    expect(ev.gauge.pg1.reading).toBeCloseTo(5 + 0.05 - 0.08 * 0.5, 6);
  });
  it('cenário 14: multímetro V lê a Saída de 5 V', () => {
    const { ev } = sc('s14');
    expect(ev.dmm.dmm1.real).toBeCloseTo(5, 6);
    expect(ev.dmm.dmm1.reading).toBeCloseTo(5 * 1.0015 + 0.0012, 6);
  });
  it('cenário 15: multímetro mA em série lê 12 mA; em paralelo com fonte = curto', () => {
    const { ev, bench, cappo } = sc('s15');
    expect(ev.dmm.dmm1.real).toBeCloseTo(12, 6);
    const b2: Bench = {
      ...bench,
      devices: [...bench.devices, makeDevice('supply24', 'ps', 600, 0)],
      wires: [
        { id: 'a', a: 'dmm1:ma', b: 'ps:+', kind: 'cabo' },
        { id: 'b', a: 'dmm1:com', b: 'ps:-', kind: 'cabo' },
      ],
    };
    const t = diagnose(b2, cappo, evaluate(b2, cappo)).map((d) => d.titulo);
    expect(t).toContain('Multímetro em mA ligado em paralelo com a fonte');
  });
  it('cenário 15: multímetro mA invertido é bloqueado', () => {
    const { bench, cappo } = sc('s15');
    bench.wires = [
      { id: 'a', a: 'dmm1:ma', b: C('out2'), kind: 'cabo' },
      { id: 'b', a: 'dmm1:com', b: C('out1'), kind: 'cabo' },
    ];
    const ev = evaluate(bench, cappo);
    expect(ev.dmm.dmm1.real).toBe(0);
    expect(diagnose(bench, cappo, ev).map((d) => d.titulo)).toContain('Multímetro (mA) invertido');
  });
  it('cenário 16: I/P 12 mA → ≈ 0,6 bar no módulo de 2 bar', () => {
    const { ev } = sc('s16');
    expect(ev.ipConv.ip1.mA).toBeCloseTo(12, 6);
    expect(ev.ch1.base).toBeCloseTo(0.6 + 0.004 - 0.006 * 0.5, 6);
    expect(ev.ch1.status).toBe('ok');
  });
  it('cenário 17: Probe Pt100 padrão lê a temperatura do forno com os coeficientes do certificado', () => {
    const { ev, bench, cappo } = sc('s17');
    expect(ev.ch1.base).toBeCloseTo(120, 6);
    // coeficientes nominais digitados → erro e aviso
    const c2 = {
      ...cappo,
      config: {
        ...cappo.config,
        probes: cappo.config.probes.map((p, i) =>
          i === 0 ? { ...p, A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12, R0: 100 } : p,
        ) as typeof cappo.config.probes,
      },
    };
    const ev2 = evaluate(bench, c2);
    expect(Math.abs(ev2.ch1.base - 120)).toBeGreaterThan(0.01);
    expect(diagnose(bench, c2, ev2).some((d) => d.titulo.startsWith('Coeficientes do PROBE 1'))).toBe(true);
  });
  it('cenário 17: Probe Pt100 a 3 fios (sem borne 4) é recusado', () => {
    const { bench, cappo } = sc('s17');
    bench.wires = bench.wires.filter((x) => x.a !== 'std1:B2');
    const ev = evaluate(bench, cappo);
    expect(ev.ch1.status).toBe('open');
    expect(diagnose(bench, cappo, ev).map((d) => d.titulo)).toContain('Probe Pt100 fora da ligação a 4 fios');
  });
  it('cenário 18: Probe TC S padrão lê o forno; tipo trocado gera erro', () => {
    const { ev, bench, cappo } = sc('s18');
    expect(ev.ch1.base).toBeCloseTo(600, 3);
    const c2 = { ...cappo, input: { ...cappo.input, probe: 1 as const } };
    const t = diagnose(bench, c2, evaluate(bench, c2)).map((d) => d.titulo);
    expect(t.some((x) => /PROBE 1 configurado como Pt 100 IEC/.test(x))).toBe(true);
  });
  it('Probe TC R e TC S: curva com desvio do certificado é invertida corretamente', () => {
    const { bench, cappo } = sc('s18');
    for (const kind of ['TC R', 'TC S'] as const) {
      const b = setProps(setProps(bench, 'refProbe', { kind, coefs: certificateCoefs(kind) }), 'oven', {
        temp: 1000,
      });
      const c = {
        ...cappo,
        config: {
          ...cappo.config,
          probes: cappo.config.probes.map((p, i) =>
            i === 1 ? { ...p, type: kind, ...certificateCoefs(kind) } : p,
          ) as typeof cappo.config.probes,
        },
      };
      expect(evaluate(b, c).ch1.base).toBeCloseTo(1000, 3);
    }
  });
});

describe('Smart Probe (PROBE AUX) e cores ANSI', () => {
  it('PROBE AUX lê Smart Probe Pt100, TC R e TC S (curva gravada)', () => {
    const r = SCENARIOS.find((x) => x.id === 's11')!.build('full', defaultCappo());
    for (const kind of ['Pt100', 'TC R', 'TC S'] as const) {
      const b = setProps(setProps(r.bench, 'smartProbe', { kind }), 'oven', { temp: 150 });
      const ev = evaluate(b, r.cappo);
      expect(ev.ch2?.status).toBe('ok');
      expect(ev.ch2?.base).toBeCloseTo(150, 6);
    }
  });
  it('termopares R e S seguem a ANSI: + preto, − vermelho', () => {
    for (const t of ['R', 'S'] as const) {
      expect(TC_COLORS[t].name).toBe('preto');
      expect(TC_COLORS[t].negName).toBe('vermelho');
      expect(TC_COLORS[t].neg).toBe('#d32020');
    }
  });
});

describe('ligações do Pt100 (manual, itens 6.x)', () => {
  it('2 fios: sensor entre 2 e 3 + jumper 1-2, Entrada em 3 FIOS → 100 °C', () => {
    expect(sc('s19').ev.ch1.base).toBeCloseTo(100, 6);
  });
  it('2 fios sem o jumper 1-2: leitura aberta e aviso do jumper', () => {
    const { bench, cappo } = sc('s19');
    bench.wires = bench.wires.filter((x) => !(x.a === C('in1') || x.b === C('in1')));
    const ev = evaluate(bench, cappo);
    expect(ev.ch1.status).toBe('open');
    expect(diagnose(bench, cappo, ev).map((d) => d.titulo)).toContain('RTD a 2 fios: falta o jumper 1-2');
  });
  it('3 fios: A em 1 e 2, B em 3 → 100 °C', () => {
    expect(sc('s20').ev.ch1.base).toBeCloseTo(100, 6);
  });
  it('4 fios: A em 1-2, B em 3-4 → leitura; em modo 4 fios sem borne 4 → erro', () => {
    const { bench, cappo } = SCENARIOS[1].build('full', defaultCappo());
    const b2 = setProps(bench, 'oven', { temp: 0 });
    expect(evaluate(b2, cappo).ch1.base).toBeCloseTo(0, 6);
    b2.wires = b2.wires.filter((x) => x.a !== 'rtd1:B2');
    const t = diagnose(b2, cappo, evaluate(b2, cappo)).map((d) => d.titulo);
    expect(t).toContain('Modo 4 fios sem o 4º fio');
  });
  it('Saída Pt100: excitação entrando no borne 3 e saindo no 1', () => {
    const { ev } = sc('s6');
    expect(ev.out.excitation?.ok).toBe(true);
    expect(ev.indicator.ti1.pv).toBeCloseTo(100, 6);
  });
});

describe('montagem fio a fio', () => {
  it('nenhum cenário acusa ERRO enquanto os fios corretos ainda estão sendo ligados', () => {
    const falsos: string[] = [];
    for (const scn of SCENARIOS) {
      const full = scn.build('full', defaultCappo());
      for (const order of [full.bench.wires, [...full.bench.wires].reverse()])
        for (let k = 1; k < order.length; k++) {
          const bench = { ...full.bench, wires: order.slice(0, k) };
          for (const d of diagnose(bench, full.cappo, evaluate(bench, full.cappo)))
            if (d.nivel === 'erro') falsos.push(`${scn.id}: ${d.titulo}`);
        }
    }
    expect(falsos).toEqual([]);
  });
  it('indicador TC K: 1º fio no borne 2 da SAÍDA = só "falta um fio"; com os 2 fios lê 200 °C', () => {
    const c0 = defaultCappo();
    const cappo = {
      ...c0,
      output: { ...c0.output, fn: 'tc' as const, tcType: 'K' as const, value: 200 },
      rt: { ...c0.rt, power: 'on' as const },
    };
    const ind = makeDevice('indicator', 'ti1', 400, 0);
    (ind.props as { input: string }).input = 'TC';
    const bench: Bench = {
      devices: [cappoDevice(), ind],
      wires: [{ id: 'a', a: 'ti1:i+', b: C('out2'), kind: 'cabo' }],
      ambient: 23,
    };
    let d = diagnose(bench, cappo, evaluate(bench, cappo));
    expect(d.filter((x) => x.nivel === 'erro')).toEqual([]);
    bench.wires.push({ id: 'b', a: 'ti1:i-', b: C('out3'), kind: 'cabo' });
    const ev = evaluate(bench, cappo);
    expect(ev.indicator.ti1.pv).toBeCloseTo(200, 6);
    d = diagnose(bench, cappo, ev);
    expect(d.some((x) => x.titulo === 'Indicador recebendo simulação')).toBe(true);
  });
  for (const type of ['indicator', 'txTemp'] as const)
    it(`${type} Pt100 3 fios: fio a fio, sem 3º fio = aberto; vermelho no borne errado = erro; completo lê 0/100/200 °C`, () => {
      const c0 = defaultCappo();
      const mkCappo = (v: number) => ({
        ...c0,
        input: { ...c0.input, fn: 'ma' as const, loop: 'PASSIVO' as const },
        output: { ...c0.output, fn: 'rtd' as const, rtdCurve: 'Pt100 IEC' as const, value: v },
        rt: { ...c0.rt, power: 'on' as const },
      });
      const dv = makeDevice(type, 'd1', 400, 0);
      Object.assign(dv.props, { input: 'Pt100', wires: 3 });
      const bench: Bench = { devices: [cappoDevice(), dv], wires: [], ambient: 23 };
      if (type === 'txTemp')
        bench.wires.push(
          { id: 'l1', a: 'd1:+', b: C('in1'), kind: 'cabo' },
          { id: 'l2', a: 'd1:-', b: C('in2'), kind: 'cabo' },
        );
      const add = (a: string, b: string) => bench.wires.push({ id: a, a, b, kind: 'cabo' });
      const pv = (v: number) => {
        const ev = evaluate(bench, mkCappo(v));
        return type === 'indicator' ? ev.indicator.d1.pv : ev.tx.d1.burnout ? null : ev.tx.d1.pv;
      };
      const errs = () =>
        diagnose(bench, mkCappo(100), evaluate(bench, mkCappo(100))).filter((x) => x.nivel === 'erro');
      add('d1:i+', C('out3'));
      expect(errs()).toEqual([]);
      add('d1:i-', C('out1'));
      expect(errs()).toEqual([]);
      expect(pv(100)).toBeNull();
      add('d1:ia', C('out2'));
      expect(errs().map((e) => e.titulo)).toEqual(['Pt100 a 3 fios: os dois vermelhos vão no borne 3']);
      bench.wires.pop();
      add('d1:ia', C('out3'));
      expect(errs()).toEqual([]);
      for (const t of [0, 100, 200]) expect(pv(t)).toBeCloseTo(t, 6);
    });
  it('Pt100 em curto (A e B no mesmo borne): indicador mostra CURTO e transmissor vai a 3,6 mA', () => {
    const c0 = defaultCappo();
    const cappo = {
      ...c0,
      input: { ...c0.input, fn: 'ma' as const, loop: 'PASSIVO' as const },
      output: { ...c0.output, fn: 'rtd' as const, rtdCurve: 'Pt100 IEC' as const, value: 100 },
      rt: { ...c0.rt, power: 'on' as const },
    };
    const ind = makeDevice('indicator', 'ti1', 400, 0);
    const tx = makeDevice('txTemp', 'tt1', 400, 300);
    Object.assign(tx.props, { input: 'Pt100' });
    const bench: Bench = {
      devices: [cappoDevice(), ind, tx],
      wires: [
        { id: 'a', a: 'ti1:i+', b: C('out3'), kind: 'cabo' },
        { id: 'b', a: 'ti1:i-', b: C('out3'), kind: 'cabo' },
        { id: 'c', a: 'tt1:+', b: C('in1'), kind: 'cabo' },
        { id: 'd', a: 'tt1:-', b: C('in2'), kind: 'cabo' },
      ],
      ambient: 23,
    };
    let ev = evaluate(bench, cappo);
    expect(ev.indicator.ti1).toMatchObject({ pv: null, open: false, short: true });
    bench.wires = bench.wires.filter((w) => w.a.startsWith('tt1'));
    bench.wires.push(
      { id: 'e', a: 'tt1:i+', b: C('out1'), kind: 'cabo' },
      { id: 'f', a: 'tt1:i-', b: C('out1'), kind: 'cabo' },
    );
    ev = evaluate(bench, cappo);
    expect(ev.tx.tt1.short).toBe(true);
    expect(ev.tx.tt1.burnout).toBe(false);
    expect(ev.tx.tt1.mA).toBeCloseTo(3.6, 3);
    expect(diagnose(bench, cappo, ev).some((d) => d.titulo === 'Sensor do transmissor em curto')).toBe(true);
  });
  it('sensor Pt100 a 3 fios da bancada ligado direto no transmissor a 3 fios', () => {
    const c0 = defaultCappo();
    const tx = makeDevice('txTemp', 'd1', 400, 0);
    Object.assign(tx.props, { input: 'Pt100', wires: 3 });
    const rtd = makeDevice('rtd', 'r1', 0, 0);
    Object.assign(rtd.props, { wires: 3 });
    const bench: Bench = {
      devices: [cappoDevice(), tx, rtd],
      wires: [
        { id: 'a', a: 'r1:A1', b: 'd1:i+', kind: 'cabo' },
        { id: 'b', a: 'r1:A2', b: 'd1:ia', kind: 'cabo' },
        { id: 'c', a: 'r1:B1', b: 'd1:i-', kind: 'cabo' },
      ],
      ambient: 23,
    };
    const ev = evaluate(bench, c0);
    expect(ev.tx.d1.pv).not.toBeNull();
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
