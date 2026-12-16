import type { ReactNode } from 'react';
import { PRESS_MODULES } from '../../engine/cappo';
import { br } from '../../engine/format';
import { certificateCoefs, probePtResistance, probeTcEmf, type ProbeKind } from '../../engine/probe';
import { astmTolerance, rtdResistance } from '../../engine/rtd';
import { TC_COLORS, TC_TYPES, type TcType, tcEmf } from '../../engine/thermocouple';
import type { Device, DeviceOf, DevicePropsMap, DeviceType } from '../../engine/types';
import { useApp } from '../../store/store';

function useSet<K extends DeviceType>(id: string) {
  const setProps = useApp((s) => s.setProps);
  return (patch: Partial<DevicePropsMap[K]>) => setProps<K>(id, patch);
}

const stop = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() };

function Num({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
  w = 70,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  w?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        value={Number.isFinite(value) ? +value.toFixed(4) : 0}
        step={step}
        min={min}
        max={max}
        style={{ width: w }}
        aria-label={label}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v))
            onChange(min !== undefined || max !== undefined ? Math.min(max ?? v, Math.max(min ?? v, v)) : v);
        }}
      />
    </label>
  );
}

/** Ligação do Pt100 no instrumento: 2 ou 3 fios */
function WiresSelect({ value, onChange }: { value: 2 | 3; onChange: (w: 2 | 3) => void }) {
  return (
    <select value={value} aria-label="Ligação do Pt100" onChange={(e) => onChange(+e.target.value as 2 | 3)}>
      <option value={2}>2 fios</option>
      <option value={3}>3 fios</option>
    </select>
  );
}

function TcSelect({ value, onChange }: { value: TcType; onChange: (t: TcType) => void }) {
  return (
    <label>
      Tipo
      <select
        value={value}
        aria-label="Tipo de termopar"
        onChange={(e) => onChange(e.target.value as TcType)}
      >
        {TC_TYPES.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
    </label>
  );
}

function InOven({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const hasOven = useApp((s) => s.bench.devices.some((d) => d.type === 'oven'));
  return (
    <label title={hasOven ? '' : 'Adicione um forno para imergir o sensor'}>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /> no forno
      {!hasOven && ' (sem forno)'}
    </label>
  );
}

/* ── corpos ── */

function Oven({ d }: { d: DeviceOf<'oven'> }) {
  const set = useSet<'oven'>(d.id);
  const ambient = useApp((s) => s.bench.ambient);
  const setAmbient = useApp((s) => s.setAmbient);
  const stable = Math.abs(d.props.temp - d.props.setpoint) < 0.05;
  return (
    <div className="dev-body" {...stop}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="lcd red" style={{ minWidth: 110 }} aria-label="Temperatura do forno">
          {br(d.props.temp, 2)} <small>°C</small>
        </div>
        <span style={{ fontWeight: 700, color: stable ? '#1f8a3a' : '#d38a00' }}>
          {stable ? 'ESTÁVEL' : 'AQUECENDO'}
        </span>
      </div>
      <Num
        label="Setpoint °C"
        value={d.props.setpoint}
        min={-30}
        max={1200}
        onChange={(v) => set({ setpoint: v })}
      />
      <input
        type="range"
        min={-30}
        max={1200}
        step={1}
        value={d.props.setpoint}
        aria-label="Setpoint do forno"
        style={{ width: '100%' }}
        onChange={(e) => set({ setpoint: +e.target.value })}
      />
      <Num label="Ambiente °C" value={ambient} min={-10} max={50} step={0.5} onChange={setAmbient} />
      <div style={{ fontSize: 10.5, color: '#666' }}>
        1ª ordem, τ ≈ 4 s. Sensores "no forno" leem esta temperatura.
      </div>
    </div>
  );
}

function Tc({ d }: { d: DeviceOf<'tc'> }) {
  const set = useSet<'tc'>(d.id);
  const ev = useApp((s) => s.ev);
  const amb = useApp((s) => s.bench.ambient);
  const col = TC_COLORS[d.props.tcType];
  const T = ev.sensorTemp(d.id);
  const emf = tcEmf(d.props.tcType, T) - tcEmf(d.props.tcType, amb);
  return (
    <div className="dev-body" {...stop}>
      <div className="row">
        <TcSelect value={d.props.tcType} onChange={(t) => set({ tcType: t })} />
        <span
          title={`Capa externa (${col.norma})`}
          style={{
            width: 46,
            height: 14,
            borderRadius: 7,
            background: col.jacket,
            border: '1px solid #0006',
          }}
        />
      </div>
      <InOven value={d.props.inOven} onChange={(v) => set({ inOven: v })} />
      <div style={{ fontSize: 11 }}>
        + {col.name} · − <b style={{ color: '#d32020' }}>{col.negName}</b> ({col.norma})
        <br />
        {br(T, 1)} °C → {br(emf, 3)} mV
      </div>
      <svg
        width="170"
        height="30"
        style={{ position: 'absolute', left: 0, bottom: 0, pointerEvents: 'none' }}
      >
        <path d="M85,0 C85,14 55,10 55,30" stroke={col.pos} strokeWidth="5" fill="none" />
        <path d="M85,0 C85,14 115,10 115,30" stroke={col.neg} strokeWidth="5" fill="none" />
      </svg>
    </div>
  );
}

function Rtd({ d }: { d: DeviceOf<'rtd'> }) {
  const set = useSet<'rtd'>(d.id);
  const ev = useApp((s) => s.ev);
  const T = ev.sensorTemp(d.id);
  const R = rtdResistance(d.props.element === 'Pt100' ? 'Pt100 IEC' : 'Pt1000 IEC', T);
  return (
    <div className="dev-body" {...stop}>
      <div className="row">
        <b aria-label="Elemento">Pt100 IEC</b>
        <select
          value={d.props.wires}
          aria-label="Número de fios"
          onChange={(e) => set({ wires: +e.target.value as 4 })}
        >
          <option value={2}>2 fios</option>
          <option value={3}>3 fios</option>
          <option value={4}>4 fios</option>
        </select>
        <select
          value={d.props.grade}
          aria-label="Grau ASTM"
          onChange={(e) => set({ grade: e.target.value as 'A' })}
        >
          <option value="A">Grau A</option>
          <option value="B">Grau B</option>
        </select>
      </div>
      <InOven value={d.props.inOven} onChange={(v) => set({ inOven: v })} />
      <div style={{ fontSize: 10.5 }}>
        {br(T, 1)} °C → {br(R, 3)} Ω · tol. ±{br(astmTolerance(d.props.grade, T), 2)} °C
        <br />
        <i>No CAPPO use a curva Pt100 IEC (mesma α).</i>
      </div>
    </div>
  );
}

function Decade({ d }: { d: DeviceOf<'decade'> }) {
  const set = useSet<'decade'>(d.id);
  const steps = [-100, -10, -1, 1, 10, 100];
  return (
    <div className="dev-body" {...stop}>
      <div className="lcd" style={{ marginBottom: 4 }}>
        {br(d.props.ohms, 2)} <small>Ω</small>
      </div>
      <div className="row">
        {steps.map((s) => (
          <button
            key={s}
            className="mini"
            onClick={() => set({ ohms: Math.min(4000, Math.max(0, +(d.props.ohms + s).toFixed(2))) })}
          >
            {s > 0 ? '+' : ''}
            {s}
          </button>
        ))}
      </div>
      <Num
        label="Ω"
        value={d.props.ohms}
        min={0}
        max={4000}
        step={0.01}
        onChange={(v) => set({ ohms: v })}
        w={90}
      />
    </div>
  );
}

function SmartProbe({ d }: { d: DeviceOf<'smartProbe'> }) {
  const set = useSet<'smartProbe'>(d.id);
  const ev = useApp((s) => s.ev);
  return (
    <div className="dev-body" {...stop}>
      <div className="row">
        <select
          value={d.props.kind}
          aria-label="Tipo da Smart Probe"
          onChange={(e) => set({ kind: e.target.value as ProbeKind })}
        >
          <option value="Pt100">Pt100 IEC</option>
          <option value="TC R">Termopar R</option>
          <option value="TC S">Termopar S</option>
        </select>
        <InOven value={d.props.inOven} onChange={(v) => set({ inOven: v })} />
      </div>
      <div style={{ fontSize: 11 }}>
        TAG {d.props.tag} · curva de calibração gravada
        <br />
        {br(ev.sensorTemp(d.id), 2)} °C
      </div>
    </div>
  );
}

function ZeroSpan({
  zero,
  span,
  set,
  step = 0.01,
}: {
  zero: number;
  span: number;
  set: (z: number, s: number) => void;
  step?: number;
}) {
  const r = (v: number) => +v.toFixed(6);
  return (
    <div className="row" style={{ marginTop: 3 }}>
      <span>Zero</span>
      <button className="mini" aria-label="Zero menos" onClick={() => set(r(zero - step), span)}>
        −
      </button>
      <button className="mini" aria-label="Zero mais" onClick={() => set(r(zero + step), span)}>
        +
      </button>
      <span>Span</span>
      <button className="mini" aria-label="Span menos" onClick={() => set(zero, r(span - step))}>
        −
      </button>
      <button className="mini" aria-label="Span mais" onClick={() => set(zero, r(span + step))}>
        +
      </button>
    </div>
  );
}

function TxTemp({ d }: { d: DeviceOf<'txTemp'> }) {
  const set = useSet<'txTemp'>(d.id);
  const tx = useApp((s) => s.ev.tx[d.id]);
  return (
    <div className="dev-body" {...stop}>
      <div className="lcd" style={{ fontSize: 13 }} aria-label="Display do transmissor">
        {!tx?.powered
          ? '—— sem alim.'
          : tx.burnout
            ? 'BURNOUT 21mA'
            : tx.short
              ? `CURTO ${br(tx.mA, 2)}mA`
              : `${br(tx.pv ?? 0, 1)}°C ${br(tx.mA, 2)}mA`}
      </div>
      <div className="row">
        <select
          value={d.props.input}
          aria-label="Entrada do transmissor"
          onChange={(e) => set({ input: e.target.value as 'TC' })}
        >
          <option value="TC">TC</option>
          <option value="Pt100">Pt100</option>
        </select>
        {d.props.input === 'TC' && <TcSelect value={d.props.tcType} onChange={(t) => set({ tcType: t })} />}
        {d.props.input === 'Pt100' && (
          <WiresSelect value={d.props.wires} onChange={(w) => set({ wires: w })} />
        )}
      </div>
      <div className="row">
        <Num label="Faixa" value={d.props.lo} w={52} onChange={(v) => set({ lo: v })} />
        <Num label="a" value={d.props.hi} w={52} onChange={(v) => set({ hi: v })} />
        °C
      </div>
      <ZeroSpan
        zero={d.props.zeroErr}
        span={d.props.spanErr}
        set={(z, s) => set({ zeroErr: z, spanErr: s })}
      />
    </div>
  );
}

function TxPress({ d }: { d: DeviceOf<'txPress'> }) {
  const set = useSet<'txPress'>(d.id);
  const tx = useApp((s) => s.ev.tx[d.id]);
  return (
    <div className="dev-body" {...stop}>
      <div className="lcd" style={{ fontSize: 13 }} aria-label="Display do transmissor">
        {!tx?.powered ? '—— sem alim.' : `${br(tx.pv ?? 0, 2)}bar ${br(tx.mA, 2)}mA`}
      </div>
      <div style={{ fontSize: 11 }}>
        Faixa {d.props.lo}–{d.props.hi} bar → 4–20 mA
      </div>
      <ZeroSpan
        zero={d.props.zeroErr}
        span={d.props.spanErr}
        set={(z, s) => set({ zeroErr: z, spanErr: s })}
      />
    </div>
  );
}

function Indicator({ d }: { d: DeviceOf<'indicator'> }) {
  const set = useSet<'indicator'>(d.id);
  const r = useApp((s) => s.ev.indicator[d.id]);
  return (
    <div className="dev-body" {...stop}>
      <div className="lcd red" aria-label="Display do indicador">
        {r?.short ? 'CURTO' : !r || r.open ? 'OPEN' : `${br(r.pv!, 1)} °C`}
      </div>
      <div className="row">
        <select
          value={d.props.input}
          aria-label="Entrada do indicador"
          onChange={(e) => set({ input: e.target.value as 'TC' })}
        >
          <option value="TC">TC</option>
          <option value="Pt100">Pt100</option>
        </select>
        {d.props.input === 'TC' && <TcSelect value={d.props.tcType} onChange={(t) => set({ tcType: t })} />}
        {d.props.input === 'Pt100' && (
          <WiresSelect value={d.props.wires} onChange={(w) => set({ wires: w })} />
        )}
      </div>
    </div>
  );
}

function Valve({ d }: { d: DeviceOf<'valve'> }) {
  const v = useApp((s) => s.ev.valve[d.id]);
  const pos = v?.pos ?? 0;
  return (
    <div className="dev-body" {...stop}>
      <svg
        width="150"
        height="120"
        viewBox="0 0 150 120"
        aria-label={`Válvula ${Math.round(pos * 100)} % aberta`}
      >
        <rect x="45" y="4" width="60" height="34" rx="6" fill="#6a7d99" stroke="#333" />
        <text x="75" y="25" textAnchor="middle" fontSize="10" fill="#fff">
          POSICIONADOR
        </text>
        <g style={{ transform: `translateY(${pos * 22}px)`, transition: 'transform 1.2s ease' }}>
          <rect x="71" y="38" width="8" height="40" fill="#bbb" stroke="#555" />
          <rect x="63" y="76" width="24" height="6" fill="#888" />
        </g>
        <path
          d="M10,88 h40 l25,-12 l25,12 h40 v26 h-40 l-25,-12 l-25,12 h-40z"
          fill="#9aa4b4"
          stroke="#333"
        />
      </svg>
      <div style={{ fontWeight: 700, textAlign: 'center' }}>
        {br(v?.mA ?? 0, 2)} mA → {Math.round(pos * 100)} %
      </div>
    </div>
  );
}

function Supply({ d }: { d: DeviceOf<'supply24'> }) {
  const set = useSet<'supply24'>(d.id);
  return (
    <div className="dev-body" {...stop}>
      <div className="row">
        <span className={'led' + (d.props.on ? ' on' : '')} style={{ position: 'static' }} />
        <b>24,0 Vdc</b>
        <button className="mini" aria-pressed={d.props.on} onClick={() => set({ on: !d.props.on })}>
          {d.props.on ? 'Desligar' : 'Ligar'}
        </button>
      </div>
      <div style={{ fontSize: 10.5, color: '#666' }}>Limite 100 mA</div>
    </div>
  );
}

function Turbine({ d }: { d: DeviceOf<'turbine'> }) {
  const set = useSet<'turbine'>(d.id);
  const f = (d.props.flow * 1000 * d.props.kFactor) / 3600;
  return (
    <div className="dev-body" {...stop}>
      <div className="row">
        <Num
          label="Vazão m³/h"
          value={d.props.flow}
          min={0}
          max={100}
          step={0.5}
          w={58}
          onChange={(v) => set({ flow: v })}
        />
        <Num
          label="K p/L"
          value={d.props.kFactor}
          min={1}
          max={1000}
          w={50}
          onChange={(v) => set({ kFactor: v })}
        />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={d.props.flow}
        aria-label="Vazão"
        style={{ width: '100%' }}
        onChange={(e) => set({ flow: +e.target.value })}
      />
      <div>
        Saída: <b>{br(f, 1)} Hz</b>
      </div>
    </div>
  );
}

function Gauge({
  bar,
  min = -1,
  max = 25,
  every = 5,
  size = 96,
}: {
  bar: number;
  min?: number;
  max?: number;
  every?: number;
  size?: number;
}) {
  const a = -225 + ((Math.min(max * 1.04, Math.max(min, bar)) - min) / (max - min)) * 270;
  const ticks: ReactNode[] = [];
  for (let v = Math.max(0, min); v <= max + 1e-9; v += every) {
    const ang = ((-225 + ((v - min) / (max - min)) * 270) * Math.PI) / 180;
    ticks.push(
      <g key={v}>
        <line
          x1={50 + Math.cos(ang) * 40}
          y1={50 + Math.sin(ang) * 40}
          x2={50 + Math.cos(ang) * 45}
          y2={50 + Math.sin(ang) * 45}
          stroke="#333"
          strokeWidth="1.2"
        />
        <text x={50 + Math.cos(ang) * 32} y={52.5 + Math.sin(ang) * 32} fontSize="8" textAnchor="middle">
          {+v.toFixed(2)}
        </text>
      </g>,
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label={`Manômetro ${br(bar, 2)} bar`}>
      <circle cx="50" cy="50" r="46" fill="#fff" stroke="#333" strokeWidth="3" />
      {ticks}
      <text x="50" y="72" fontSize="8" textAnchor="middle">
        bar
      </text>
      <line
        x1="50"
        y1="50"
        x2={50 + Math.cos((a * Math.PI) / 180) * 38}
        y2={50 + Math.sin((a * Math.PI) / 180) * 38}
        stroke="#c62828"
        strokeWidth="2.5"
      />
      <circle cx="50" cy="50" r="4" fill="#333" />
    </svg>
  );
}

function Pump({ d }: { d: DeviceOf<'pump'> }) {
  const set = useSet<'pump'>(d.id);
  const t = d.props.target;
  const clamp = (v: number) => Math.min(25, Math.max(-0.9, +v.toFixed(2)));
  return (
    <div className="dev-body" {...stop}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <Gauge bar={d.props.pressure} />
        <div>
          <div className="lcd" style={{ fontSize: 13 }}>
            {br(d.props.pressure, 3)} bar
          </div>
          <div className="row" style={{ marginTop: 3 }}>
            <button className="mini" onClick={() => set({ target: clamp(t - 1) })}>
              −1
            </button>
            <button className="mini" onClick={() => set({ target: clamp(t + 1) })}>
              +1
            </button>
          </div>
          <div className="row" style={{ marginTop: 3 }}>
            <button className="mini" onClick={() => set({ target: clamp(t - 0.1) })}>
              −.1
            </button>
            <button className="mini" onClick={() => set({ target: clamp(t + 0.1) })}>
              +.1
            </button>
          </div>
        </div>
      </div>
      <input
        type="range"
        min={-0.9}
        max={25}
        step={0.05}
        value={t}
        aria-label="Pressão alvo da bomba"
        style={{ width: '100%' }}
        onChange={(e) => set({ target: +e.target.value })}
      />
      <div className="row">
        <span>Alvo {br(t, 2)} bar</span>
        <button className="mini" onClick={() => set({ target: 0 })}>
          Aliviar
        </button>
        <label>
          <input type="checkbox" checked={d.props.leak} onChange={(e) => set({ leak: e.target.checked })} />{' '}
          vazamento
        </label>
      </div>
    </div>
  );
}

function CpModule({ d }: { d: DeviceOf<'cpModule'> }) {
  const set = useSet<'cpModule'>(d.id);
  const c = useApp((s) => s.ev.cp[d.id]);
  return (
    <div className="dev-body" {...stop}>
      <select
        value={`${d.props.fs}${d.props.abs ? 'A' : ''}`}
        aria-label="Faixa do módulo"
        onChange={(e) => {
          const v = e.target.value;
          set({ fs: parseFloat(v), abs: v.endsWith('A') });
        }}
      >
        {/* as 13 faixas do manual (tabela "Módulo de Pressão Externo") */}
        {PRESS_MODULES.map((m) => (
          <option key={m.label} value={`${m.fs}${m.abs ? 'A' : ''}`}>
            {m.label}
          </option>
        ))}
      </select>
      <div style={{ fontSize: 11, marginTop: 3 }}>
        {c?.slot ? `Em ${c.slot}` : 'Plugue solto'}
        {c?.over && <b style={{ color: '#c62828' }}> · OVER</b>}
      </div>
    </div>
  );
}

function PSwitch({ d }: { d: DeviceOf<'pswitch'> }) {
  const set = useSet<'pswitch'>(d.id);
  return (
    <div className="dev-body" {...stop}>
      <div className="row">
        <span className={'led' + (d.props.closed ? ' on' : '')} style={{ position: 'static' }} />
        <b>{d.props.closed ? 'FECHADO' : 'ABERTO'}</b>
      </div>
      <div className="row">
        <Num label="Fecha" value={d.props.close} step={0.1} w={48} onChange={(v) => set({ close: v })} />
        <Num label="Abre" value={d.props.open} step={0.1} w={48} onChange={(v) => set({ open: v })} />
      </div>
      <div style={{ fontSize: 10.5, color: '#666' }}>bar · contato NA</div>
    </div>
  );
}

function RefProbe({ d }: { d: DeviceOf<'refProbe'> }) {
  const set = useSet<'refProbe'>(d.id);
  const T = useApp((s) => s.ev.sensorTemp(d.id));
  const amb = useApp((s) => s.bench.ambient);
  const { kind, coefs } = d.props;
  const pt = kind === 'Pt100';
  const sig = pt
    ? `${br(probePtResistance(coefs, T), 3)} Ω`
    : `${br(probeTcEmf(kind, coefs, T) - probeTcEmf(kind, coefs, amb), 3)} mV`;
  const e = (v: number) => v.toExponential(4).replace('e', 'E');
  return (
    <div className="dev-body" {...stop}>
      <div className="row">
        <select
          value={kind}
          aria-label="Tipo do sensor padrão"
          onChange={(ev) => {
            const k = ev.target.value as ProbeKind;
            set({ kind: k, coefs: certificateCoefs(k) });
          }}
        >
          <option value="Pt100">Pt100 IEC</option>
          <option value="TC R">Termopar R</option>
          <option value="TC S">Termopar S</option>
        </select>
        <input
          value={d.props.tag}
          maxLength={8}
          aria-label="TAG do sensor padrão"
          style={{ width: 70 }}
          onChange={(ev) => set({ tag: ev.target.value.toUpperCase().slice(0, 8) })}
        />
      </div>
      <InOven value={d.props.inOven} onChange={(v) => set({ inOven: v })} />
      <div className="cert" aria-label="Coeficientes do certificado">
        Certificado: A {e(coefs.A)} · B {e(coefs.B)}
        <br />C {e(coefs.C)}
        {pt && ` · R0 ${br(coefs.R0, 3)} Ω`}
      </div>
      <div style={{ fontSize: 11 }}>
        {br(T, 2)} °C → <b>{sig}</b>
      </div>
    </div>
  );
}

function PressureGauge({ d }: { d: DeviceOf<'gauge'> }) {
  const set = useSet<'gauge'>(d.id);
  const g = useApp((s) => s.ev.gauge[d.id]);
  const fs = d.props.fs;
  return (
    <div className="dev-body" {...stop}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <Gauge bar={g?.reading ?? 0} min={0} max={fs} every={fs / 5} size={118} />
        <div style={{ fontSize: 11 }}>
          <select value={fs} aria-label="Fundo de escala" onChange={(e) => set({ fs: +e.target.value })}>
            <option value={2}>0–2 bar</option>
            <option value={10}>0–10 bar</option>
            <option value={16}>0–16 bar</option>
            <option value={20}>0–20 bar</option>
          </select>
          <div style={{ marginTop: 4 }}>Classe 1,0</div>
          <div>Div. {br(fs / 100, 2)} bar</div>
          {g?.over && <b style={{ color: '#c62828' }}>ACIMA DO FE</b>}
        </div>
      </div>
      <ZeroSpan
        zero={d.props.zeroErr}
        span={d.props.spanErr}
        step={fs / 200}
        set={(z, s) => set({ zeroErr: z, spanErr: s })}
      />
    </div>
  );
}

function Multimeter({ d }: { d: DeviceOf<'dmm'> }) {
  const set = useSet<'dmm'>(d.id);
  const r = useApp((s) => s.ev.dmm[d.id]);
  const isV = d.props.mode === 'V';
  const txt =
    !r || r.reading === null
      ? isV
        ? '0.000 V'
        : '0.00 mA'
      : Math.abs(r.reading) > (isV ? 40 : 400)
        ? 'OL'
        : `${r.reading.toFixed(isV ? 3 : 2)} ${r.unit}`;
  return (
    <div className="dev-body" {...stop}>
      <div className="lcd dmm-lcd" aria-label="Display do multímetro">
        {txt}
      </div>
      <div className="row">
        <span>Escala</span>
        <select
          value={d.props.mode}
          aria-label="Escala do multímetro"
          onChange={(e) => set({ mode: e.target.value as 'V' })}
        >
          <option value="V">V⎓ (tensão)</option>
          <option value="mA">mA⎓ (corrente)</option>
        </select>
      </div>
      <ZeroSpan
        zero={d.props.zeroErr}
        span={d.props.spanErr}
        step={0.0005}
        set={(z, s) => set({ zeroErr: z, spanErr: s })}
      />
    </div>
  );
}

function IpConverter({ d }: { d: DeviceOf<'ipConv'> }) {
  const set = useSet<'ipConv'>(d.id);
  const ip = useApp((s) => s.ev.ipConv[d.id]);
  return (
    <div className="dev-body" {...stop}>
      <div className="lcd" style={{ fontSize: 13 }} aria-label="Sinal do conversor">
        {br(ip?.mA ?? 0, 2)} mA → {br((ip?.bar ?? 0) * 14.5038, 2)} psi
      </div>
      <div style={{ fontSize: 11 }}>4–20 mA → 0,2–1,0 bar ({br(ip?.bar ?? 0, 3)} bar)</div>
      <ZeroSpan
        zero={d.props.zeroErr}
        span={d.props.spanErr}
        step={0.002}
        set={(z, s) => set({ zeroErr: z, spanErr: s })}
      />
    </div>
  );
}

function Charger() {
  return (
    <div className="dev-body" style={{ fontSize: 11 }}>
      9 V / 1 A<br />
      Ligue no USB-B lateral do CAPPO.
    </div>
  );
}

export function DeviceBody({ d }: { d: Device }) {
  switch (d.type) {
    case 'oven':
      return <Oven d={d} />;
    case 'tc':
      return <Tc d={d} />;
    case 'rtd':
      return <Rtd d={d} />;
    case 'decade':
      return <Decade d={d} />;
    case 'smartProbe':
      return <SmartProbe d={d} />;
    case 'txTemp':
      return <TxTemp d={d} />;
    case 'txPress':
      return <TxPress d={d} />;
    case 'indicator':
      return <Indicator d={d} />;
    case 'valve':
      return <Valve d={d} />;
    case 'supply24':
      return <Supply d={d} />;
    case 'turbine':
      return <Turbine d={d} />;
    case 'pump':
      return <Pump d={d} />;
    case 'cpModule':
      return <CpModule d={d} />;
    case 'pswitch':
      return <PSwitch d={d} />;
    case 'charger':
      return <Charger />;
    case 'refProbe':
      return <RefProbe d={d} />;
    case 'gauge':
      return <PressureGauge d={d} />;
    case 'dmm':
      return <Multimeter d={d} />;
    case 'ipConv':
      return <IpConverter d={d} />;
    default:
      return null;
  }
}
