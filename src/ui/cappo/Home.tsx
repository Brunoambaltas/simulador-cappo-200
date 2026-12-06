import { useEffect, useRef, useState } from 'react';
import {
  baseToOut,
  c565css,
  effectiveOutput,
  OHM_RANGES,
  outIsSecondInput,
  outputSpec,
  RAMP_PHASE_LABEL,
  rampUnit,
  tr,
  V_RANGES,
} from '../../engine/cappo';
import type { ChReading } from '../../engine/evaluate';
import { formatValue, withNoise } from '../../engine/format';
import { RTD_RANGES } from '../../engine/rtd';
import { TC_RANGES } from '../../engine/thermocouple';
import { isCharging, rampReset as rampResetS, rampStart as rampStartS } from '../../engine/tick';
import type { CappoState, ChColors } from '../../engine/types';
import { barTo, tempOut } from '../../engine/units';
import { useApp } from '../../store/store';
import { SBtn, useLang } from './Common';
import { editOutputValue } from './flows';

/** Valor com ruído no último dígito, atualizado ~3×/s (como um display real). */
function useNoisy(v: number, res: number, active: boolean) {
  const [n, setN] = useState(v);
  const ref = useRef(v);
  ref.current = v;
  useEffect(() => {
    if (!active) return setN(v);
    setN(withNoise(ref.current, res));
    const t = setInterval(() => setN(withNoise(ref.current, res)), 350);
    return () => clearInterval(t);
  }, [active, res, v]);
  return active ? n : v;
}

function Big({ r, size = 34, noisy = true }: { r: ChReading; size?: number; noisy?: boolean }) {
  const v = useNoisy(r.value, r.res, noisy && r.status === 'ok' && r.unit !== 'pulsos');
  let txt: string;
  if (r.status === 'open' || r.status === 'over') txt = '↑↑↑↑↑';
  else if (r.status === 'under') txt = '↓↓↓↓↓';
  else if (r.status === 'none') txt = '';
  else if (r.status === 'nomodule') txt = '-----';
  else if (r.status === 'error') txt = 'ERRO';
  else txt = formatValue(v, r.res);
  const fs = txt.length > 9 ? size * 0.78 : size;
  return (
    <div className="s-val" style={{ fontSize: fs }} data-testid="value">
      {txt}
      <span className="u">{r.unit}</span>
    </div>
  );
}

const FN_PT: Record<string, [string, string]> = {
  tc: ['TERMOPAR', 'THERMOCOUPLE'],
  rtd: ['TERMORRESISTÊNCIA', 'RTD'],
  ma: ['CORRENTE', 'CURRENT'],
  v: ['TENSÃO', 'VOLTAGE'],
  ohm: ['RESISTÊNCIA', 'RESISTANCE'],
  escalaX: ['ESCALA X', 'X SCALE'],
  probe: ['PROBE', 'PROBE'],
  leak: ['LEAK TEST', 'LEAK TEST'],
  pressure: ['PRESSÃO', 'PRESSURE'],
  probeAux: ['PROBE AUX', 'PROBE AUX'],
  freq: ['FREQUÊNCIA', 'FREQUENCY'],
  pulse: ['PULSO', 'PULSE'],
  autoramp: ['AUTORAMPA', 'AUTORAMP'],
  switch: ['SWITCH TESTE', 'SWITCH TEST'],
};

function inLabels(s: CappoState): [string, string] {
  const i = s.input;
  const L = s.config.lang === 'PT' ? 0 : 1;
  const tu = s.config.tempUnit;
  const name = i.fn ? FN_PT[i.fn][L] : tr('noFn', s.config.lang);
  const rng = (a: number, b: number) =>
    `${formatValue(tempOut(a, tu), 1)} a ${formatValue(tempOut(b, tu), 1)} ${tu}`;
  switch (i.fn) {
    case 'tc':
      return [`${name} ${i.tcType}`, `Rj ${i.rj}  ${rng(TC_RANGES[i.tcType].min, TC_RANGES[i.tcType].max)}`];
    case 'rtd':
      return [
        `${i.rtdCurve}`,
        `${i.wires} FIOS  ${rng(RTD_RANGES[i.rtdCurve].min, RTD_RANGES[i.rtdCurve].max)}`,
      ];
    case 'ma':
      return [name, `LOOP ${i.loop}  0 a ${i.loop === 'PASSIVO' ? 21 : 51} mA`];
    case 'v':
      return [name, V_RANGES[i.vRange].label];
    case 'ohm':
      return [name, `0 a ${OHM_RANGES[i.ohmRange].max} Ω  ${i.wires} FIOS`];
    case 'escalaX': {
      const e = s.config.escalaX;
      return [name, `${e.rangeLo}-${e.rangeHi} ${e.type} → ${e.dispLo}-${e.dispHi} ${e.unit} ${e.fn}`];
    }
    case 'probe':
    case 'probeAux':
      return [`${name} ${i.probe}`, s.config.probes[i.probe - 1].tag];
    case 'leak':
    case 'pressure':
      return [`${name} ${i.cp}`, s.config.pressUnit];
    case 'pulse':
      return [name, `${s.config.pulseIn.mode} ${s.config.pulseIn.time} s`];
    default:
      return [name, ''];
  }
}

function outLabels(s: CappoState): [string, string] {
  const o = s.output;
  const L = s.config.lang === 'PT' ? 0 : 1;
  const name = o.fn ? FN_PT[o.fn][L] : tr('noFn', s.config.lang);
  switch (o.fn) {
    case 'tc':
      return [`${name} ${o.tcType}`, `Rj ${o.rj}`];
    case 'rtd':
      return [o.rtdCurve, '2 FIOS (3 → 1)'];
    case 'ma':
      return [name, `LOOP ${o.loop}  0 a 51 mA`];
    case 'v':
      return [name, V_RANGES[o.vRange].label];
    case 'ohm':
      return [name, `0 a ${o.ohmRange} Ω (3 → 1)`];
    case 'freq':
      return [name, `${s.config.freqOutAmp} V`];
    case 'pulse':
      return [name, `${s.config.pulseOut.mode} ${s.config.pulseOut.time} s ${s.config.pulseOut.amp} V`];
    case 'pressure':
      return [`${name} ${o.cp}`, s.config.pressUnit];
    case 'probeAux':
      return [`${name} ${o.probe}`, s.config.probes[o.probe - 1].tag];
    case 'autoramp':
      return [name, RAMP_PHASE_LABEL[s.rt.ramp.phase][L]];
    default:
      return [name, ''];
  }
}

function Box({
  colors,
  children,
  onClick,
  testid,
}: {
  colors: ChColors;
  children: React.ReactNode;
  onClick?: () => void;
  testid: string;
}) {
  const touch = useApp((s) => s.touch);
  return (
    <div
      className="s-box"
      data-testid={testid}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? 'Ajustar valor da Saída' : undefined}
      onClick={onClick ? () => (touch(), onClick()) : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      style={{
        background: c565css(colors.bg),
        color: c565css(colors.text),
        borderColor: c565css(colors.frame),
        cursor: onClick ? 'pointer' : undefined,
      }}
    >
      {children}
    </div>
  );
}

export function Home() {
  const s = useApp((st) => st.cappo);
  const ev = useApp((st) => st.ev);
  const bench = useApp((st) => st.bench);
  const enter = useApp((st) => st.enterMenu);
  const push = useApp((st) => st.push);
  const setRt = useApp((st) => st.setRt);
  const setCappo = useApp((st) => st.setCappo);
  const setConfig = useApp((st) => st.setConfig);
  const lang = useLang();
  const [panel, setPanel] = useState(false);
  const cfg = s.config;
  const hc = cfg.colors.header;
  const [i1, i2] = inLabels(s);
  const [o1, o2] = outLabels(s);
  const second = outIsSecondInput(s.output.fn);
  const spec = outputSpec(s.output, cfg);
  const charging = isCharging(bench, ev);
  const pct = Math.max(0, Math.min(1, (s.rt.battery - 3.0) / 1.2));
  const numCol1 = c565css(cfg.colors.ch1.number);
  const numCol2 = c565css(cfg.colors.ch2.number);
  const compact = second || s.output.fn === 'switch' || s.input.fn === 'leak' || s.output.fn === 'autoramp';

  // valor da Saída exibido
  const eo = effectiveOutput(s);
  let outReading: ChReading | null = null;
  if (spec && s.output.fn !== 'autoramp')
    outReading = {
      status: 'ok',
      value: baseToOut(s.output, cfg, s.output.value),
      unit: spec.unit,
      res: spec.res,
      base: s.output.value,
    };
  if (s.output.fn === 'autoramp') {
    const u = rampUnit(cfg.ramp.type, cfg);
    const v = cfg.ramp.type === 'tc' || cfg.ramp.type === 'rtd' ? tempOut(eo.value, cfg.tempUnit) : eo.value;
    outReading = {
      status: 'ok',
      value: v,
      unit: u,
      res: cfg.ramp.type === 'ma' ? 0.001 : 0.01,
      base: eo.value,
    };
  }

  const hSize = [12, 15, 18, 22][cfg.header.size - 1];
  const busyRamp = ['SUBIDA', 'PATAMAR_SUP', 'DESCIDA', 'PATAMAR_INF'].includes(s.rt.ramp.phase);
  const zeroBtn = (slot: 'CP1' | 'CP2', r: ChReading | null) => (
    <SBtn
      onClick={() =>
        setRt({
          zero: {
            ...s.rt.zero,
            [slot]: s.rt.zero[slot] !== 0 ? 0 : r && r.status === 'ok' ? r.base + s.rt.zero[slot] : 0,
          },
        })
      }
      help={{
        title: 'ZERO',
        text: 'Aplica offset de zero na pressão (aparece "(Z)"). Toque de novo para remover.',
      }}
    >
      {tr('zero', lang)}
      {s.rt.zero[slot] !== 0 ? ' (Z)' : ''}
    </SBtn>
  );

  return (
    <>
      <div
        className="s-head"
        style={{
          background: c565css(hc.bg),
          color: c565css(hc.text),
          borderColor: c565css(hc.frame),
          fontSize: hSize,
        }}
      >
        <span
          role="button"
          tabIndex={0}
          aria-label="Editar cabeçalho"
          style={{ cursor: 'pointer', overflow: 'hidden', whiteSpace: 'nowrap', flex: 1 }}
          onClick={() =>
            push({
              id: 'alpha',
              title: 'CABEÇALHO',
              initial: cfg.header.text,
              max: 24,
              sizes: true,
              ok: (t, size) => {
                setConfig({ header: { text: t, size: size ?? cfg.header.size } });
                useApp.getState().pop();
              },
            })
          }
        >
          {cfg.header.text}
        </span>
        <button
          className="tri"
          aria-label="Brilho e volume"
          aria-expanded={panel}
          onClick={() => (useApp.getState().touch(), setPanel(!panel))}
        >
          {panel ? '▾' : '▸'}
        </button>
      </div>
      {panel && (
        <div
          style={{
            position: 'absolute',
            top: 34,
            left: 0,
            right: 0,
            zIndex: 4,
            background: '#f4f2fb',
            borderBottom: '2px solid #4b1f8c',
            padding: 6,
            fontSize: 12,
          }}
        >
          {(
            [
              ['brightness', tr('brightness', lang)],
              ['volume', tr('volume', lang)],
            ] as const
          ).map(([k, l]) => (
            <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '3px 0' }}>
              <b style={{ width: 90 }}>{l}</b>
              <SBtn onClick={() => setConfig({ [k]: Math.max(k === 'brightness' ? 10 : 0, cfg[k] - 10) })}>
                −
              </SBtn>
              <div style={{ flex: 1, height: 10, background: '#ccd', borderRadius: 5 }}>
                <div
                  style={{ width: `${cfg[k]}%`, height: '100%', background: '#4b1f8c', borderRadius: 5 }}
                />
              </div>
              <SBtn onClick={() => setConfig({ [k]: Math.min(100, cfg[k] + 10) })}>+</SBtn>
            </div>
          ))}
        </div>
      )}

      {/* Canal 1 — ENTRADA */}
      <Box colors={cfg.colors.ch1} testid="ch1">
        <div className="t1">
          <span>CH1 · {tr('input', lang)}</span>
          <span>{ev.ch1.note ?? ''}</span>
        </div>
        <div className="t1" style={{ fontSize: 12 }}>
          {i1}
        </div>
        <div className="t2">{i2}</div>
        <div style={{ color: numCol1 }}>
          <Big r={ev.ch1} size={compact ? 30 : 38} />
        </div>
        {s.input.fn === 'pressure' && <div style={{ textAlign: 'right' }}>{zeroBtn(s.input.cp, ev.ch1)}</div>}
        {s.input.fn === 'pulse' && (
          <div style={{ textAlign: 'right' }}>
            <SBtn onClick={() => setRt({ pulseCount: 0, pulseTimer: 0 })}>{tr('reset', lang)}</SBtn>
          </div>
        )}
        {s.input.fn === 'leak' && (
          <div style={{ fontSize: 11, display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
            <SBtn
              onClick={() =>
                setRt({
                  leak:
                    s.rt.leak.state === 'running'
                      ? { state: 'idle', remaining: 0, pStart: 0, pEnd: 0 }
                      : { state: 'running', remaining: cfg.leakTime, pStart: ev.ch1.base, pEnd: ev.ch1.base },
                  idle: 0,
                })
              }
            >
              {s.rt.leak.state === 'running' ? tr('reset', lang) : tr('start', lang)}
            </SBtn>
            <span>
              {tr('remaining', lang)}:{' '}
              <b>{Math.ceil(s.rt.leak.state === 'idle' ? cfg.leakTime : s.rt.leak.remaining)} s</b>
            </span>
            {s.rt.leak.state !== 'idle' && (
              <div style={{ width: '100%' }} data-testid="leak-info">
                {tr('initial', lang)} {formatValue(barOut(s.rt.leak.pStart, s), ev.ch1.res)} ·{' '}
                {tr('final', lang)} {formatValue(barOut(s.rt.leak.pEnd, s), ev.ch1.res)} · Δ{' '}
                {formatValue(barOut(s.rt.leak.pEnd - s.rt.leak.pStart, s), ev.ch1.res)} {cfg.pressUnit}
              </div>
            )}
          </div>
        )}
      </Box>

      {/* Canal 2 — SAÍDA */}
      <Box
        colors={cfg.colors.ch2}
        testid="ch2"
        onClick={spec && s.output.fn !== 'autoramp' ? editOutputValue : undefined}
      >
        <div className="t1">
          <span>CH2 · {tr('output', lang)}</span>
          <span>
            {ev.ch2?.note ??
              (s.output.fn === 'ma' && ev.out.loop && !ev.out.loop.closed ? tr('loopOpen', lang) : '')}
          </span>
        </div>
        <div className="t1" style={{ fontSize: 12 }}>
          {o1}
        </div>
        <div className="t2">{o2}</div>
        {second && ev.ch2 && (
          <div style={{ color: numCol2 }}>
            <Big r={ev.ch2} size={28} />
          </div>
        )}
        {outReading && (
          <div style={{ color: numCol2 }}>
            <Big r={outReading} size={compact ? 28 : 36} noisy={false} />
          </div>
        )}
        {spec && s.output.fn !== 'autoramp' && (
          <div className="t2" style={{ textAlign: 'right' }}>
            {tr('touchToSet', lang)}
          </div>
        )}
        {s.output.fn === 'autoramp' && (
          <div
            style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11 }}
            onClick={(e) => e.stopPropagation()}
          >
            <SBtn onClick={() => setCappo((c) => (busyRamp ? rampResetS(c) : rampStartS(c)))}>
              {busyRamp ? tr('reset', lang) : tr('start', lang)}
            </SBtn>
            <span>
              {s.rt.ramp.cycle}/{cfg.ramp.cycles}
            </span>
          </div>
        )}
        {s.output.fn === 'switch' && (
          <div style={{ fontSize: 12 }} data-testid="switch-info">
            <div style={{ fontSize: 26, fontWeight: 800, textAlign: 'right' }}>{s.rt.sw.state}</div>
            {tr('close', lang)}: {s.rt.sw.closeAt === null ? '—' : formatValue(s.rt.sw.closeAt, ev.ch1.res)} ·{' '}
            {tr('open', lang)}: {s.rt.sw.openAt === null ? '—' : formatValue(s.rt.sw.openAt, ev.ch1.res)}
            <br />
            {tr('hyst', lang)}:{' '}
            {s.rt.sw.closeAt !== null && s.rt.sw.openAt !== null
              ? formatValue(s.rt.sw.closeAt - s.rt.sw.openAt, ev.ch1.res)
              : '—'}{' '}
            {ev.ch1.unit}
          </div>
        )}
        {second && (
          <div
            style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}
            onClick={(e) => e.stopPropagation()}
          >
            {s.output.fn === 'pressure' && zeroBtn(s.output.cp, ev.ch2)}
            <SBtn
              className={'s-btn' + (s.rt.delta ? ' on' : '')}
              label="Delta CH1 − CH2"
              onClick={() => setRt({ delta: !s.rt.delta })}
              help={{ title: 'Δ', text: 'Mostra a diferença CH1 − CH2.' }}
            >
              Δ
            </SBtn>
            <SBtn
              label="Gráfico"
              onClick={() => push({ id: 'graph' })}
              help={{
                title: 'Gráfico',
                text: 'Gráfico de CH1 e CH2 no tempo. RESET, ZOOM+/−, MAX/MIN e BACK.',
              }}
            >
              📈
            </SBtn>
          </div>
        )}
        {second && s.rt.delta && ev.ch2 && ev.ch1.status === 'ok' && ev.ch2.status === 'ok' && (
          <div className="s-val" style={{ fontSize: 18 }} data-testid="delta">
            Δ {formatValue(ev.ch1.value - ev.ch2.value, Math.max(ev.ch1.res, ev.ch2.res))}
            <span className="u">{ev.ch1.unit}</span>
          </div>
        )}
      </Box>

      <div className="s-foot">
        <SBtn
          className=""
          label={tr('input', lang)}
          onClick={() => enter('in')}
          help={{ title: tr('input', lang), text: 'Escolhe a função de medição da ENTRADA (canal 1).' }}
        >
          <span className="ico">⇥</span>
          {tr('input', lang)}
        </SBtn>
        <SBtn
          className=""
          label={tr('output', lang)}
          onClick={() => enter('out')}
          help={{
            title: tr('output', lang),
            text: 'Escolhe a função da SAÍDA (canal 2): gerar/simular sinal ou 2ª entrada.',
          }}
        >
          <span className="ico">↦</span>
          {tr('output', lang)}
        </SBtn>
        <SBtn
          className=""
          label={tr('config', lang)}
          onClick={() => enter('cfg')}
          help={{ title: tr('config', lang), text: 'Configurações do instrumento.' }}
        >
          <span className="ico">⚙</span>
          {tr('config', lang)}
        </SBtn>
        <div
          className="bat"
          aria-label={`Bateria ${s.rt.battery.toFixed(2)} V${charging ? ', carregando' : ''}`}
        >
          <div className="cell">
            <div
              className="lvl"
              style={{ width: `${pct * 100}%`, background: pct < 0.2 ? '#c62828' : '#1a3' }}
            />
          </div>
          {s.rt.battery.toFixed(2)}V{charging ? ' P' : ''}
        </div>
      </div>
    </>
  );
}

const barOut = (bar: number, s: CappoState) => barTo(bar, s.config.pressUnit);
