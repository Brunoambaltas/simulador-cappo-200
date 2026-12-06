import { useState } from 'react';
import { formatValue } from '../../engine/format';
import { useApp } from '../../store/store';
import { SBtn, Title } from './Common';

const WINDOWS = [30, 60, 120, 300, 600];

export function Graph() {
  const h = useApp((s) => s.cappo.rt.history);
  const setRt = useApp((s) => s.setRt);
  const pop = useApp((s) => s.pop);
  const ch1 = useApp((s) => s.ev.ch1);
  const [wi, setWi] = useState(1);
  const [mm, setMm] = useState(false);
  const win = WINDOWS[wi];
  const now = h.length ? h[h.length - 1][0] : 0;
  const pts = h.filter((p) => p[0] >= now - win);
  const vals = pts.flatMap((p) => [p[1], p[2]]).filter(Number.isFinite);
  let lo = vals.length ? Math.min(...vals) : 0;
  let hi = vals.length ? Math.max(...vals) : 1;
  if (hi - lo < 1e-6) ((lo -= 0.5), (hi += 0.5));
  const pad = (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const W = 286;
  const H = 230;
  const x = (t: number) => ((t - (now - win)) / win) * W;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const line = (k: 1 | 2) =>
    pts
      .filter((p) => Number.isFinite(p[k]))
      .map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[k]).toFixed(1)}`)
      .join(' ');
  const stat = (k: 1 | 2) => {
    const v = pts.map((p) => p[k]).filter(Number.isFinite);
    return v.length ? [Math.max(...v), Math.min(...v)] : [NaN, NaN];
  };
  const r = Math.max(ch1.res, 0.001);
  return (
    <>
      <Title back={false}>GRÁFICO · {win} s</Title>
      <svg
        width={W + 14}
        height={H + 8}
        style={{ margin: '4px 0 0 0', display: 'block' }}
        aria-label="Gráfico CH1 e CH2"
      >
        <g transform="translate(7,4)">
          <rect width={W} height={H} fill="#000" stroke="#3cc84a" />
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="#333" />
          ))}
          <path d={line(1)} stroke="#ff5252" strokeWidth={2} fill="none" />
          <path d={line(2)} stroke="#3ee8f0" strokeWidth={2} fill="none" />
          <text x={4} y={12} fontSize={10}>
            {formatValue(hi, r)}
          </text>
          <text x={4} y={H - 4} fontSize={10}>
            {formatValue(lo, r)}
          </text>
        </g>
      </svg>
      <div style={{ fontSize: 10.5, padding: '0 8px' }}>
        <span style={{ color: '#ff5252' }}>■ CH1</span> <span style={{ color: '#3ee8f0' }}>■ CH2</span>{' '}
        {ch1.unit}
        {mm && (
          <div>
            CH1 máx {formatValue(stat(1)[0], r)} mín {formatValue(stat(1)[1], r)} · CH2 máx{' '}
            {formatValue(stat(2)[0], r)} mín {formatValue(stat(2)[1], r)}
          </div>
        )}
      </div>
      <div
        style={{ display: 'flex', gap: 3, padding: 4, position: 'absolute', bottom: 2, left: 0, right: 0 }}
      >
        <SBtn style={{ flex: 1 }} onClick={() => setRt({ history: [] })}>
          RESET
        </SBtn>
        <SBtn style={{ flex: 1 }} onClick={() => setWi(Math.max(0, wi - 1))}>
          ZOOM+
        </SBtn>
        <SBtn style={{ flex: 1 }} onClick={() => setWi(Math.min(WINDOWS.length - 1, wi + 1))}>
          ZOOM−
        </SBtn>
        <SBtn className={'s-btn' + (mm ? ' on' : '')} style={{ flex: 1 }} onClick={() => setMm(!mm)}>
          MAX/MIN
        </SBtn>
        <SBtn style={{ flex: 1 }} onClick={pop}>
          BACK
        </SBtn>
      </div>
    </>
  );
}
