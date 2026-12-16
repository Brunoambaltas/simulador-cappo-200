import { useState } from 'react';
import {
  c565css,
  CFG_MENU,
  DEFAULT_COLORS,
  escalaXDispLimit,
  escalaXSignal,
  escalaXTypeLabel,
  rampSpec,
  rampTypeLabel,
  rampUnit,
  tr,
} from '../../engine/cappo';
import { TC_TYPES } from '../../engine/thermocouple';
import { formatValue } from '../../engine/format';
import { PROBE_KINDS, probePtTemp, probeTcTemp, type ProbeKind } from '../../engine/probe';
import { tempIn, tempOut } from '../../engine/units';
import type { C565, CappoConfig, ChColors, EscalaXType, ProbeCfg, RampType } from '../../engine/types';
import { PRESSURE_UNITS } from '../../engine/units';
import { useApp, type Screen } from '../../store/store';
import { Rows, SBtn, Title, useLang, type Row } from './Common';
import { Glyph } from './Icons';

const S = () => useApp.getState();
const cfg = () => S().cappo.config;
const push = (s: Screen) => S().push(s);

function num(
  title: string,
  min: number,
  max: number,
  res: number,
  unit: string,
  initial: number,
  ok: (v: number) => void,
  exp = false,
) {
  push({ id: 'keypad', title, min, max, res, unit, initial, exp, ok: (v) => (ok(v), S().pop()) });
}
function ask(options: [string, string], pick: (i: 0 | 1) => void, question?: string) {
  push({ id: 'dialog', options, question, pick: (i) => (pick(i), S().pop()) });
}
/** pergunta em que a escolha abre outra tela: fecha a pergunta antes de seguir */
function askThen(options: [string, string], pick: (i: 0 | 1) => void, question: string) {
  push({ id: 'dialog', options, question, pick: (i) => (S().pop(), pick(i)) });
}
const SAVE_Q = 'DESEJA SALVAR AS ALTERAÇÕES?';
/** Sair de uma página editada ao vivo: pergunta se salva; NÃO desfaz (manual 6.1, 6.2 e 6.5). */
function exitWithSave<K extends keyof CappoConfig>(key: K, snap: string | undefined) {
  return () => {
    if (snap === undefined || JSON.stringify(cfg()[key]) === snap) return S().pop();
    push({
      id: 'dialog',
      question: SAVE_Q,
      options: ['SIM', 'NÃO'],
      pick: (j) => {
        if (j) setC({ [key]: JSON.parse(snap) } as Partial<CappoConfig>);
        S().pop();
        S().pop();
      },
    });
  };
}
/** Abre uma página da Config guardando o estado atual para o "Deseja salvar?". */
export function openCfgPage(page: string, key?: keyof CappoConfig) {
  push({ id: 'cfg', page, snap: key ? JSON.stringify(cfg()[key]) : undefined });
}

/** manual 6.2: CABEÇALHO pergunta pelo teclado horizontal, edita e pergunta se salva. */
export function startHeaderEdit() {
  const edit = () =>
    push({
      id: 'alpha',
      title: 'CABEÇALHO',
      initial: cfg().header.text,
      max: 60,
      sizes: true,
      size: cfg().header.size,
      ok: (t, size) =>
        push({
          id: 'dialog',
          question: SAVE_Q,
          options: ['SIM', 'NÃO'],
          pick: (j) => {
            if (!j) setC({ header: { text: t, size: size ?? cfg().header.size } });
            S().pop();
            S().pop();
          },
        }),
    });
  push({
    id: 'dialog',
    question: 'DESEJA UTILIZAR O TECLADO HORIZONTAL?',
    options: ['SIM', 'NÃO'],
    pick: (j) => {
      S().pop();
      if (!j) edit();
    },
  });
}
function text(title: string, initial: string, max: number, ok: (s: string) => void) {
  push({ id: 'alpha', title, initial, max, ok: (s) => (ok(s), S().pop()) });
}
const setC = (p: Partial<CappoConfig>) => S().setConfig(p);

/* ── Cores (RGB 565) ── */
function Colors({ snap }: { snap?: string }) {
  const c = useApp((s) => s.cappo.config.colors);
  const [target, setTarget] = useState<'header' | 'ch1' | 'ch2'>('ch1');
  const [part, setPart] = useState<keyof ChColors>('number');
  const col = c[target][part];
  const MAX = { r: 31, g: 63, b: 31 };
  const setCol = (k: keyof C565, v: number) => {
    const nv = { ...col, [k]: Math.max(0, Math.min(MAX[k], v)) };
    setC({ colors: { ...c, [target]: { ...c[target], [part]: nv } } });
  };
  const PARTS: [keyof ChColors, string][] = [
    ['text', 'TEXTO'],
    ['bg', 'FUNDO'],
    ['frame', 'MOLDURA'],
    ['number', 'NÚMERO'],
  ];
  return (
    <>
      <Title onBack={exitWithSave('colors', snap)}>CORES</Title>
      <div style={{ padding: 6, fontSize: 11 }}>
        <div style={{ display: 'flex', gap: 3 }}>
          {(['header', 'ch1', 'ch2'] as const).map((t) => (
            <SBtn
              key={t}
              className={'s-btn' + (target === t ? ' on' : '')}
              style={{ flex: 1 }}
              onClick={() => setTarget(t)}
            >
              {t === 'header' ? 'CABEÇ.' : t.toUpperCase()}
            </SBtn>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 3, marginTop: 3 }}>
          {PARTS.map(([k, l]) => (
            <SBtn
              key={k}
              className={'s-btn' + (part === k ? ' on' : '')}
              style={{ flex: 1, fontSize: 9 }}
              onClick={() => setPart(k)}
            >
              {l}
            </SBtn>
          ))}
        </div>
        {(['r', 'g', 'b'] as const).map((k) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 }}>
            <b style={{ width: 14 }}>{k.toUpperCase()}</b>
            <SBtn onClick={() => setCol(k, col[k] - 1)}>−</SBtn>
            <input
              type="range"
              min={0}
              max={MAX[k]}
              value={col[k]}
              aria-label={`Componente ${k.toUpperCase()}`}
              style={{ flex: 1, accentColor: k === 'r' ? 'red' : k === 'g' ? 'green' : 'blue' }}
              onChange={(e) => setCol(k, +e.target.value)}
            />
            <SBtn onClick={() => setCol(k, col[k] + 1)}>+</SBtn>
            <span style={{ width: 20, textAlign: 'right' }}>{col[k]}</span>
          </div>
        ))}
        <div
          style={{
            marginTop: 8,
            border: `3px solid ${c565css(c[target].frame)}`,
            background: c565css(c[target].bg),
            color: c565css(c[target].text),
            padding: 6,
            fontWeight: 700,
          }}
        >
          PRÉVIA{' '}
          <span style={{ color: c565css(c[target].number), fontSize: 22, float: 'right' }}>123.45</span>
        </div>
        <div style={{ marginTop: 8, textAlign: 'center' }}>
          <SBtn onClick={() => setC({ colors: DEFAULT_COLORS() })}>DEFAULT</SBtn>
        </div>
      </div>
    </>
  );
}

/* ── Probe 1–3 (manual 6.3): grade TIPO/TAG/COEF A–R0/TESTE/Sair + resumo ── */
export const KIND_LABEL: Record<ProbeKind, string> = { Pt100: 'Pt 100 IEC', 'TC R': 'TC R', 'TC S': 'TC S' };
/** Rascunho da probe em edição: só vai para a configuração ao responder SIM em "Deseja salvar?". */
const probeDraft: { n: number; p: ProbeCfg | null; test: string | null } = { n: 0, p: null, test: null };
/** probe em edição (para o modo guiado) */
export const probeInEdit = () => (probeDraft.p ? { n: probeDraft.n, p: probeDraft.p } : null);
export function startProbeEdit(n: 1 | 2 | 3) {
  probeDraft.n = n;
  probeDraft.p = { ...cfg().probes[n - 1] };
  probeDraft.test = null;
  push({ id: 'cfg', page: `probe${n}` });
}
const fmtE = (v: number) => {
  const [m, e] = v.toExponential(5).split('e');
  const ee = Math.abs(+e).toString().padStart(2, '0');
  return `${v < 0 ? '' : '+'}${m}E${+e < 0 ? '-' : '+'}${ee}`;
};
function Probe({ n }: { n: 1 | 2 | 3 }) {
  const saved = useApp((s) => s.cappo.config.probes[n - 1]);
  const [, bump] = useState(0);
  const touch = useApp((s) => s.touch);
  if (probeDraft.n !== n || !probeDraft.p) {
    probeDraft.n = n;
    probeDraft.p = { ...saved };
  }
  const p = probeDraft.p;
  const setP = (patch: Partial<ProbeCfg>) => {
    probeDraft.p = { ...probeDraft.p!, ...patch };
    bump((x) => x + 1);
  };
  const pt = p.type === 'Pt100';
  const coef = (k: 'A' | 'B' | 'C' | 'R0') => () =>
    num(`COEF. ${k}`, -9.99999e33, 9.99999e33, 0.00001, '', p[k], (v) => setP({ [k]: v }), true);
  const pickType = () =>
    push({
      id: 'list',
      title: 'TIPO',
      items: PROBE_KINDS.map((k) => KIND_LABEL[k]),
      icons: ['pt100', 'tc:R', 'tc:S'],
      pick: (i) => {
        const kind = PROBE_KINDS[i];
        if (kind === 'Pt100') return (setP({ type: kind }), S().pop());
        push({
          id: 'dialog',
          question: 'SELECIONE A JUNTA DE REFERÊNCIA',
          options: ['INTERNA', 'EXTERNA'],
          pick: (j) => {
            setP({ type: kind, rj: j ? 'EXT' : 'INT' });
            S().pop();
            S().pop();
          },
        });
      },
    });
  const runTest = () =>
    pt
      ? num('Digite a Resistência', 0, 4000, 0.001, 'Ω', 100, (r) => {
          probeDraft.test = `R = ${formatValue(r, 0.001)} Ω → T = ${formatValue(probePtTemp(p, r), 0.001)} °C`;
          bump((x) => x + 1);
        })
      : num('Digite a FEM em uV', -300, 22000, 1, 'µV', 0, (uv) => {
          probeDraft.test = `FEM = ${formatValue(uv, 1)} µV → T = ${formatValue(probeTcTemp(p.type, p, uv / 1000), 0.01)} °C`;
          bump((x) => x + 1);
        });
  const exit = () => {
    const changed = JSON.stringify(p) !== JSON.stringify(saved);
    const leave = () => {
      probeDraft.p = null;
      S().pop();
    };
    if (!changed) return leave();
    push({
      id: 'dialog',
      question: 'DESEJA SALVAR AS ALTERAÇÕES?',
      options: ['SIM', 'NÃO'],
      pick: (j) => {
        if (j === 0) {
          const probes = [...cfg().probes] as CappoConfig['probes'];
          probes[n - 1] = { ...p };
          setC({ probes });
        }
        S().pop();
        leave();
      },
    });
  };
  const cells: [string, string, () => void][] = [
    ['pType', 'TIPO', pickType],
    ['pTag', 'TAG', () => text('TAG', p.tag, 8, (t) => setP({ tag: t }))],
    ['coefA', 'COEF. A', coef('A')],
    ['coefB', 'COEF. B', coef('B')],
    ['coefC', 'COEF. C', coef('C')],
    ...(pt ? ([['coefR0', 'COEF. R0', coef('R0')]] as [string, string, () => void][]) : []),
    ['pTest', 'TESTE', runTest],
    ['exit', 'Sair', exit],
  ];
  return (
    <>
      <Title>PROBE {n}</Title>
      <div className="probe-grid">
        {cells.map(([g, l, f]) => (
          <button key={l} aria-label={l} onClick={() => (touch(), f())}>
            <Glyph id={g} size={34} />
            {l}
          </button>
        ))}
      </div>
      <div className="probe-sum">
        <div>
          <span>Tipo:</span> {pt ? 'Pt 100 4 Fios' : `${p.type} Rj ${p.rj === 'INT' ? 'Interna' : 'Externa'}`}
        </div>
        <div>
          <span>TAG:</span> {p.tag}
        </div>
        <div>
          <span>COEFICIENTE A:</span> {fmtE(p.A)}
        </div>
        <div>
          <span>COEFICIENTE B:</span> {fmtE(p.B)}
        </div>
        <div>
          <span>COEFICIENTE C:</span> {fmtE(p.C)}
        </div>
        {pt && (
          <div>
            <span>COEFICIENTE R0:</span> {fmtE(p.R0)}
          </div>
        )}
        {probeDraft.test && <div className="probe-test">{probeDraft.test}</div>}
      </div>
    </>
  );
}

/* ── PROBE AUX (Smart Probe): só TAG e teste ── */
function ProbeAux() {
  const ev = useApp((s) => s.ev);
  const bench = useApp((s) => s.bench);
  const setProps = useApp((s) => s.setProps);
  const unit = useApp((s) => s.cappo.config.tempUnit);
  const other = ev.nets.plug.get('cappo:sp');
  const d = other ? bench.devices.find((x) => x.id === other.split(':')[0]) : undefined;
  const sp = d?.type === 'smartProbe' ? d : undefined;
  const rows: Row[] = sp
    ? [
        { label: 'TIPO', value: sp.props.kind === 'Pt100' ? 'Pt 100 IEC' : sp.props.kind },
        {
          label: 'TAG',
          value: sp.props.tag,
          onTap: () => text('TAG', sp.props.tag, 8, (t) => setProps<'smartProbe'>(sp.id, { tag: t })),
        },
        {
          label: 'TESTE',
          value: `${formatValue(tempOut(ev.sensorTemp(sp.id), unit), 0.001)} ${unit}`,
        },
      ]
    : [{ label: tr('noProbe', cfg().lang), value: 'conecte no topo' }];
  return (
    <>
      <Title>PROBE AUX</Title>
      <Rows rows={rows} />
    </>
  );
}

/* ── Autorampa ── */
/** manual 6.4: TIPO = TERMOPAR, TERMORRESISTÊNCIA, CORRENTE, TENSÃO, RESISTÊNCIA */
export const RAMP_TYPES: [RampType, string][] = [
  ['tc', 'TERMOPAR'],
  ['rtd', 'TERMORRES.'],
  ['ma', 'CORRENTE'],
  ['v', 'TENSÃO (mV)'],
  ['ohm', 'RESISTÊNCIA'],
];
function Ramp() {
  const r = useApp((s) => s.cappo.config.ramp);
  const c = useApp((s) => s.cappo.config);
  const u = rampUnit(r.type, c);
  const spec = rampSpec(r);
  const temp = r.type === 'tc' || r.type === 'rtd';
  // INÍCIO/FIM/STEP ficam em °C; o teclado e a tabela usam a unidade escolhida
  const show = (x: number) => (temp ? tempOut(x, c.tempUnit) : x);
  const store = (x: number) => (temp ? tempIn(x, c.tempUnit) : x);
  const showStep = (x: number) => (temp && c.tempUnit === '°F' ? x * 1.8 : x);
  const storeStep = (x: number) => (temp && c.tempUnit === '°F' ? x / 1.8 : x);
  const fmt = (x: number) => formatValue(x, spec.res);
  const setR = (p: Partial<typeof r>) => setC({ ramp: { ...cfg().ramp, ...p } });
  const lo = show(spec.min);
  const hi = show(spec.max);
  const v = (k: 'start' | 'end', title: string) => () =>
    num(title, lo, hi, spec.res, u, show(r[k]), (x) => setR({ [k]: store(x) }));
  const t = (k: 'tUp' | 'tDown' | 'holdHigh' | 'holdLow', title: string) => () =>
    num(title, 1, 3600, 1, 's', r[k], (x) => setR({ [k]: x }));
  const pickType = (i: number) => {
    const type = RAMP_TYPES[i][0];
    const fit = (p: Partial<typeof r>) => {
      // INÍCIO/FIM dentro dos limites do novo tipo
      const sp = rampSpec({ ...cfg().ramp, ...p, type });
      const clamp = (x: number) => Math.min(sp.max, Math.max(sp.min, x));
      setR({ ...p, type, start: clamp(cfg().ramp.start), end: clamp(cfg().ramp.end) });
    };
    if (type === 'tc')
      // termopar: tipo do TC e junta de referência
      return push({
        id: 'list',
        title: 'TERMOPAR',
        items: TC_TYPES.map((x) => `TIPO ${x}`),
        icons: TC_TYPES.map((x) => `tc:${x}`),
        pick: (k) =>
          push({
            id: 'dialog',
            question: 'SELECIONE A JUNTA DE REFERÊNCIA',
            options: ['INTERNA', 'EXTERNA'],
            pick: (j) => {
              fit({ tcType: TC_TYPES[k], rj: j ? 'EXT' : 'INT' });
              S().pop();
              S().pop();
              S().pop();
            },
          }),
      });
    if (type === 'ma')
      return push({
        id: 'dialog',
        question: 'SELECIONE O TIPO DO LOOP DA CORRENTE',
        options: ['PASSIVO', 'ATIVO'],
        pick: (j) => {
          fit({ loop: j ? 'ATIVO' : 'PASSIVO' });
          S().pop();
          S().pop();
        },
      });
    fit({});
    S().pop();
  };
  const rows: Row[] = [
    {
      label: 'TIPO',
      value: rampTypeLabel(r),
      onTap: () =>
        push({
          id: 'list',
          title: 'TIPO',
          items: RAMP_TYPES.map((x) => x[1]),
          pick: pickType,
        }),
    },
    { label: 'INÍCIO', value: `${fmt(show(r.start))} ${u}`, onTap: v('start', 'INÍCIO') },
    { label: 'FIM', value: `${fmt(show(r.end))} ${u}`, onTap: v('end', 'FIM') },
    {
      label: 'STEP',
      value: `${fmt(showStep(r.step))} ${u}`,
      onTap: () =>
        num('STEP', spec.res, showStep(spec.max - spec.min), spec.res, u, showStep(r.step), (x) =>
          setR({ step: storeStep(x) }),
        ),
    },
    { label: 'T STEP SUBIDA', value: `${r.tUp} s`, onTap: t('tUp', 'T STEP SUBIDA') },
    { label: 'T STEP DESCIDA', value: `${r.tDown} s`, onTap: t('tDown', 'T STEP DESCIDA') },
    { label: 'PATAMAR SUP.', value: `${r.holdHigh} s`, onTap: t('holdHigh', 'PATAMAR SUPERIOR') },
    { label: 'PATAMAR INF.', value: `${r.holdLow} s`, onTap: t('holdLow', 'PATAMAR INFERIOR') },
    {
      label: 'CICLOS',
      value: String(r.cycles),
      onTap: () => num('CICLOS', 1, 999, 1, '', r.cycles, (x) => setR({ cycles: x })),
    },
  ];
  const steps = Math.ceil(Math.abs(r.end - r.start) / Math.max(1e-9, Math.abs(r.step)));
  const cycleTime = steps * (r.tUp + r.tDown) + r.holdHigh + r.holdLow;
  return (
    <>
      <Title>AUTORAMPA</Title>
      <Rows rows={rows} />
      <div style={{ fontSize: 10.5, padding: '0 10px', color: '#bbb' }}>
        {fmt(show(r.start))}→{fmt(show(r.end))} {u} em {steps} steps · ciclo ≈ {cycleTime} s · total ≈{' '}
        {cycleTime * r.cycles} s
      </div>
    </>
  );
}

/** manual 6.5: TIPO 200 mV, 2000 mV, 20 V ou CORRENTE */
export const ESCALAX_TYPES: [EscalaXType, string][] = [
  ['mV210', '200 mV'],
  ['mV2100', '2000 mV'],
  ['V20', '20 V'],
  ['mA', 'CORRENTE'],
];
function EscalaX({ snap }: { snap?: string }) {
  const e = useApp((s) => s.cappo.config.escalaX);
  const setE = (p: Partial<typeof e>) => setC({ escalaX: { ...cfg().escalaX, ...p } });
  const sig = escalaXSignal(e);
  const u = sig.unit;
  const dRes = 10 ** -e.dec;
  const dLim = escalaXDispLimit(e.dec);
  const fit = (p: Partial<typeof e>) => {
    const sg = escalaXSignal({ ...cfg().escalaX, ...p });
    const cl = (x: number) => Math.min(sg.max, Math.max(sg.min, x));
    setE({ ...p, rangeLo: cl(cfg().escalaX.rangeLo), rangeHi: cl(cfg().escalaX.rangeHi) });
  };
  const pickType = (i: number) => {
    const type = ESCALAX_TYPES[i][0];
    if (type === 'mA')
      return push({
        id: 'dialog',
        question: 'SELECIONE O TIPO DO LOOP DA CORRENTE',
        options: ['PASSIVO', 'ATIVO'],
        pick: (j) => {
          fit({ type, loop: j ? 'ATIVO' : 'PASSIVO' });
          S().pop();
          S().pop();
        },
      });
    fit({ type });
    S().pop();
  };
  const range = () =>
    askThen(
      ['LOW', 'HIGH'],
      (j) =>
        num(`RANGE ${j ? 'HIGH' : 'LOW'}`, sig.min, sig.max, sig.res, u, j ? e.rangeHi : e.rangeLo, (v) =>
          setE(j ? { rangeHi: v } : { rangeLo: v }),
        ),
      'AJUSTAR O RANGE',
    );
  const dispKeypad = (dec: number) =>
    askThen(
      ['LOW', 'HIGH'],
      (j) => {
        const lim = escalaXDispLimit(dec);
        num(
          `DISPLAY ${j ? 'HIGH' : 'LOW'}`,
          -lim,
          lim,
          10 ** -dec,
          e.unit,
          j ? cfg().escalaX.dispHi : cfg().escalaX.dispLo,
          (v) => setE(j ? { dispHi: v } : { dispLo: v }),
        );
      },
      'AJUSTAR O DISPLAY',
    );
  const display = () =>
    askThen(
      ['SIM', 'NÃO'],
      (j) => {
        if (j) return dispKeypad(cfg().escalaX.dec);
        push({
          id: 'list',
          title: 'AJUSTE PONTO DECIMAL',
          items: ['000000', '00000.0', '0000.00', '000.000', '00.0000', '0.00000'],
          pick: (d) => {
            const lim = escalaXDispLimit(d);
            const cl = (x: number) => Math.min(lim, Math.max(-lim, +x.toFixed(d)));
            setE({ dec: d, dispLo: cl(cfg().escalaX.dispLo), dispHi: cl(cfg().escalaX.dispHi) });
            S().pop();
            dispKeypad(d);
          },
        });
      },
      'DESEJA AJUSTAR O PONTO DECIMAL?',
    );
  const rows: Row[] = [
    {
      label: 'TIPO',
      value: escalaXTypeLabel(e),
      onTap: () => push({ id: 'list', title: 'TIPO', items: ESCALAX_TYPES.map((x) => x[1]), pick: pickType }),
    },
    { label: 'RANGE LOW', value: `${formatValue(e.rangeLo, sig.res)} ${u}`, onTap: range },
    { label: 'RANGE HIGH', value: `${formatValue(e.rangeHi, sig.res)} ${u}`, onTap: range },
    { label: 'DISPLAY LOW', value: formatValue(e.dispLo, dRes), onTap: display },
    { label: 'DISPLAY HIGH', value: formatValue(e.dispHi, dRes), onTap: display },
    { label: 'UNIDADE', value: e.unit, onTap: () => text('UNIDADE', e.unit, 4, (t) => setE({ unit: t })) },
    {
      label: 'FUNÇÃO',
      value: e.fn === 'LINEAR' ? 'Linear' : 'Quadrática',
      onTap: () =>
        ask(
          ['LINEAR', 'QUADR.'],
          (i) => setE({ fn: i ? 'QUADR.' : 'LINEAR' }),
          'ESCALA DO USUÁRIO: ESCOLHA A FUNÇÃO',
        ),
    },
  ];
  return (
    <>
      <Title onBack={exitWithSave('escalaX', snap)}>ESCALA X</Title>
      <Rows rows={rows} />
      <div style={{ fontSize: 10.5, padding: '0 10px', color: '#bbb' }}>
        Display: ±{formatValue(dLim, dRes)} · resol. {formatValue(dRes, dRes)}
      </div>
    </>
  );
}

/** manual 6.11: os 9 ícones da página 1 do Menu Configuração que podem ser bloqueados */
export const LOCKABLE = CFG_MENU[0].filter((m) => m.id !== 'lang').map((m) => `cfg:${m.id}`);
function changePassword() {
  const L = cfg().lang;
  const pad = (title: string, ok: (v: string) => void) =>
    push({
      id: 'keypad',
      title,
      min: 0,
      max: 999999,
      res: 1,
      unit: '',
      initial: 0,
      ok: (v) => (S().pop(), ok(String(Math.round(v)))),
    });
  pad(L === 'PT' ? 'ENTRE NOVA SENHA' : 'ENTER NEW PASSWORD', (a) =>
    pad(L === 'PT' ? 'REPITA A NOVA SENHA' : 'REPEAT NEW PASSWORD', (b) => {
      if (a !== b) return S().flashMessage(L === 'PT' ? 'SENHAS DIFERENTES' : 'PASSWORDS DIFFER');
      push({
        id: 'dialog',
        question: L === 'PT' ? 'DESEJA SALVAR A NOVA SENHA?' : 'SAVE THE NEW PASSWORD?',
        options: ['SIM', 'NÃO'],
        pick: (j) => {
          S().pop();
          if (j) return;
          setC({ protection: { ...cfg().protection, password: a } });
          S().flashMessage(tr('saved', L));
        },
      });
    }),
  );
}
function Protection() {
  const p = useApp((s) => s.cappo.config.protection);
  const lang = useLang();
  const all = CFG_MENU[0]
    .filter((m) => LOCKABLE.includes(`cfg:${m.id}`))
    .map((m) => ({ key: `cfg:${m.id}`, label: m.id === 'unit' ? 'UNIDADE PRESSÃO' : m.pt }));
  const toggle = (k: string) =>
    setC({
      protection: { ...p, locked: p.locked.includes(k) ? p.locked.filter((x) => x !== k) : [...p.locked, k] },
    });
  return (
    <>
      <Title>PROTEÇÃO</Title>
      <div className="s-list">
        {all.map((a) => (
          <button
            key={a.key}
            onClick={() => (S().touch(), toggle(a.key))}
            aria-pressed={p.locked.includes(a.key)}
            style={{ color: p.locked.includes(a.key) ? '#ff5a5a' : '#3cc84a' }}
          >
            {a.label} <span className="v">{p.locked.includes(a.key) ? '🔒 BLOQUEADO' : '🔓 LIBERADO'}</span>
          </button>
        ))}
        <button onClick={() => (S().touch(), changePassword())}>
          {tr('changePassword', lang)} <span className="v">🔑</span>
        </button>
      </div>
    </>
  );
}

export function ConfigPage({ page, snap }: { page: string; snap?: string }) {
  const c = useApp((s) => s.cappo.config);
  const amb = useApp((s) => s.bench.ambient);
  switch (page) {
    case 'colors':
      return <Colors snap={snap} />;
    case 'probe1':
    case 'probe2':
    case 'probe3':
      return <Probe n={+page.slice(5) as 1} />;
    case 'probeAux':
      return <ProbeAux />;
    case 'ramp':
      return <Ramp />;
    case 'escalaX':
      return <EscalaX snap={snap} />;
    case 'protection':
      return <Protection />;
  }
  let title = '';
  let rows: Row[] = [];
  switch (page) {
    case 'unit':
      title = 'UNIDADE';
      rows = [
        {
          label: 'TEMPERATURA',
          value: c.tempUnit,
          onTap: () =>
            ask(['°C', '°F'], (i) => setC({ tempUnit: i ? '°F' : '°C' }), 'SELECIONE A UNIDADE DESEJADA'),
        },
        {
          label: 'PRESSÃO',
          value: c.pressUnit,
          onTap: () =>
            push({
              id: 'list',
              title: 'PRESSÃO',
              items: [...PRESSURE_UNITS],
              pick: (i) => (setC({ pressUnit: PRESSURE_UNITS[i] }), S().pop()),
            }),
        },
      ];
      break;
    case 'rj':
      title = 'JUNTA REFER.';
      rows = [
        {
          label: 'CH1 EXT',
          value: `${formatValue(c.rjExt.ch1, 0.01)} °C`,
          onTap: () =>
            num('CH1 EXT', -50, 50, 0.01, '°C', c.rjExt.ch1, (v) =>
              setC({ rjExt: { ...cfg().rjExt, ch1: v } }),
            ),
        },
        {
          label: 'CH2 EXT',
          value: `${formatValue(c.rjExt.ch2, 0.01)} °C`,
          onTap: () =>
            num('CH2 EXT', -50, 50, 0.01, '°C', c.rjExt.ch2, (v) =>
              setC({ rjExt: { ...cfg().rjExt, ch2: v } }),
            ),
        },
        { label: 'CH1 INT', value: `${formatValue(amb, 0.01)} °C` },
        { label: 'CH2 INT', value: `${formatValue(amb, 0.01)} °C` },
      ];
      break;
    case 'leakTime':
      title = 'TEMPO LEAK TEST';
      rows = [
        {
          label: 'TEMPO',
          value: `${c.leakTime} s`,
          onTap: () => num('TEMPO LEAK TEST', 1, 1800, 1, 's', c.leakTime, (v) => setC({ leakTime: v })),
        },
      ];
      break;
    case 'batSave':
      title = 'ECONOMIZA BATERIA';
      rows = [
        {
          label: 'BRILHO',
          value: c.batSave.dim ? `${c.batSave.dim} min` : 'NUNCA',
          onTap: () =>
            num('BRILHO (min)', 0, 20, 1, 'min', c.batSave.dim, (v) =>
              setC({ batSave: { ...cfg().batSave, dim: v } }),
            ),
        },
        {
          label: 'POWER OFF',
          value: c.batSave.off ? `${c.batSave.off} min` : 'NUNCA',
          onTap: () =>
            num('POWER OFF (min)', 0, 20, 1, 'min', c.batSave.off, (v) =>
              setC({ batSave: { ...cfg().batSave, off: v } }),
            ),
        },
        { label: 'Obs.', value: 'desabilitado na rampa/leak' },
      ];
      break;
    case 'lang':
      title = 'LANGUAGE';
      rows = [
        {
          label: 'IDIOMA',
          value: c.lang === 'PT' ? 'PORTUG.' : 'ENGLISH',
          onTap: () =>
            ask(
              ['PORTUG.', 'ENGLISH'],
              (i) => setC({ lang: i ? 'EN' : 'PT' }),
              'SELECIONE O IDIOMA DESEJADO',
            ),
        },
      ];
      break;
    case 'freqOut':
      title = 'FREQUÊNCIA SAÍDA';
      rows = [
        {
          label: 'AMPLITUDE',
          value: `${c.freqOutAmp} V`,
          onTap: () => num('AMPLITUDE', 3, 20, 1, 'V', c.freqOutAmp, (v) => setC({ freqOutAmp: v })),
        },
      ];
      break;
    case 'pulseIn':
      title = 'PULSO ENTRADA';
      rows = [
        {
          label: 'MODO',
          value: c.pulseIn.mode,
          onTap: () =>
            ask(
              ['CONTIN.', 'ONESHOT'],
              (i) => setC({ pulseIn: { ...cfg().pulseIn, mode: i ? 'ONESHOT' : 'CONTIN.' } }),
              'SELECIONE O MODO DE OPERAÇÃO DOS PULSOS',
            ),
        },
        {
          label: 'TEMPO',
          value: `${c.pulseIn.time} s`,
          onTap: () =>
            num('TEMPO', 1, 100, 1, 's', c.pulseIn.time, (v) =>
              setC({ pulseIn: { ...cfg().pulseIn, time: v } }),
            ),
        },
      ];
      break;
    case 'pulseOut':
      title = 'PULSO SAÍDA';
      rows = [
        {
          label: 'MODO',
          value: c.pulseOut.mode,
          onTap: () =>
            ask(
              ['CONTIN.', 'ONESHOT'],
              (i) => setC({ pulseOut: { ...cfg().pulseOut, mode: i ? 'ONESHOT' : 'CONTIN.' } }),
              'SELECIONE O MODO DE OPERAÇÃO DOS PULSOS',
            ),
        },
        {
          label: 'TEMPO',
          value: `${c.pulseOut.time} s`,
          onTap: () =>
            num('TEMPO', 1, 100, 1, 's', c.pulseOut.time, (v) =>
              setC({ pulseOut: { ...cfg().pulseOut, time: v } }),
            ),
        },
        {
          label: 'AMPLITUDE',
          value: `${c.pulseOut.amp} V`,
          onTap: () =>
            num('AMPLITUDE', 3, 20, 1, 'V', c.pulseOut.amp, (v) =>
              setC({ pulseOut: { ...cfg().pulseOut, amp: v } }),
            ),
        },
      ];
      break;
  }
  return (
    <>
      <Title>{title}</Title>
      <Rows rows={rows} />
    </>
  );
}
