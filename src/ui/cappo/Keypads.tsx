import { useState } from 'react';
import { tr } from '../../engine/cappo';
import { decimalsOf, formatValue } from '../../engine/format';
import { useApp } from '../../store/store';
import { Title, useLang } from './Common';

export function NumKeypad(p: {
  title: string;
  min: number;
  max: number;
  res: number;
  unit: string;
  initial: number;
  exp?: boolean;
  ok: (v: number) => void;
}) {
  const touch = useApp((s) => s.touch);
  const pop = useApp((s) => s.pop);
  const lang = useLang();
  const [txt, setTxt] = useState('');
  const [err, setErr] = useState(false);
  const fmt = (v: number) => (p.exp ? v.toExponential(4) : formatValue(v, p.res));
  const press = (k: string) => {
    touch();
    setErr(false);
    switch (k) {
      case 'E': {
        if (!txt) return pop();
        const v = Number(txt.replace(',', '.'));
        if (!Number.isFinite(v) || v < p.min - 1e-12 || v > p.max + 1e-12) {
          setErr(true);
          setTimeout(() => setErr(false), 1300);
          return;
        }
        const q = p.exp ? v : +(Math.round(v / p.res) * p.res).toFixed(decimalsOf(p.res));
        p.ok(q);
        return;
      }
      case 'C':
        return setTxt('');
      case '⌫':
        return setTxt((t) => t.slice(0, -1));
      case 'ESC':
        return pop();
      case '+':
        return setTxt((t) => t.replace(/^-/, ''));
      case '−':
        return setTxt((t) => (t.startsWith('-') ? t : '-' + t));
      case 'EXP':
        return setTxt((t) => (t.includes('e') || !t ? t : t + 'e'));
      case '.':
        return setTxt((t) =>
          t.includes('.') || t.includes('e') ? t : t === '' || t === '-' ? t + '0.' : t + '.',
        );
      default:
        if (txt.length < 14) setTxt((t) => (t.endsWith('e') && k === '0' ? t : t + k));
    }
  };
  const keys = ['7', '8', '9', 'E', '4', '5', '6', 'C', '1', '2', '3', '⌫', '+', '−', '0', '.'];
  const cls = (k: string) => (k === 'E' ? 'e' : k === 'C' ? 'c' : '');
  return (
    <>
      <Title back={false}>{p.title}</Title>
      <div className="kp" role="group" aria-label="Teclado numérico">
        <div className="disp" data-testid="kp-display">
          {txt || <span style={{ opacity: 0.4 }}>{fmt(p.initial)}</span>}
          <span style={{ fontSize: 13, marginLeft: 4 }}>{p.unit}</span>
        </div>
        <div className="lim">
          <div>
            Máx<b>{fmt(p.max)}</b>
          </div>
          <div>
            Resol<b>{p.exp ? 'EXP' : formatValue(p.res, p.res)}</b>
          </div>
          <div style={{ borderRight: 0 }}>
            Mín<b>{fmt(p.min)}</b>
          </div>
        </div>
        <div className="keys">
          {keys.map((k) => (
            <button
              key={k}
              className={cls(k)}
              onClick={() => press(k)}
              aria-label={k === 'E' ? 'Confirmar (E)' : k}
            >
              {k}
            </button>
          ))}
          <button
            className="esc"
            style={{ gridColumn: p.exp ? 'span 2' : 'span 4' }}
            onClick={() => press('ESC')}
          >
            ESC
          </button>
          {p.exp && (
            <button style={{ gridColumn: 'span 2' }} onClick={() => press('EXP')}>
              EXP
            </button>
          )}
        </div>
        {err && (
          <div className="err" role="alert">
            {tr('outOfLimits', lang)}
          </div>
        )}
      </div>
    </>
  );
}

const ROWS_UP = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const SYMS = ['-', '.', '/', '%', '°', '²', '³', '_', '+', '('];

export function AlphaKeypad(p: {
  title: string;
  initial: string;
  max: number;
  sizes?: boolean;
  size?: 1 | 2 | 3 | 4;
  mask?: boolean;
  ok: (s: string, size?: 1 | 2 | 3 | 4) => void;
}) {
  const touch = useApp((s) => s.touch);
  const pop = useApp((s) => s.pop);
  const [txt, setTxt] = useState(p.initial);
  const [lower, setLower] = useState(false);
  const [sym, setSym] = useState(false);
  const [size, setSize] = useState<1 | 2 | 3 | 4>(p.size ?? 2);
  const add = (c: string) => {
    touch();
    if (txt.length < p.max) setTxt(txt + c);
  };
  const chars = sym
    ? [...SYMS, ')', ':', '#', '*', '=', ' ', '<', '>']
    : ROWS_UP.join('')
        .split('')
        .map((c) => (lower ? c.toLowerCase() : c));
  return (
    <>
      <Title back={false}>{p.title}</Title>
      <div className="kp ab" role="group" aria-label="Teclado alfanumérico">
        <div className="disp" style={{ fontSize: 18 }} data-testid="ab-display">
          {p.mask ? '•'.repeat(txt.length) : txt}
          <span style={{ animation: 'blink 1s steps(2) infinite' }}>▏</span>
        </div>
        {p.sizes && (
          <div style={{ display: 'flex', gap: 4, margin: '3px 0' }}>
            {([1, 2, 3, 4] as const).map((n) => (
              <button
                key={n}
                className={'s-btn' + (size === n ? ' on' : '')}
                style={{ flex: 1 }}
                onClick={() => (touch(), setSize(n))}
              >
                X{n}
              </button>
            ))}
          </div>
        )}
        <div className="keys" style={{ marginTop: 4 }}>
          {chars.map((c, i) => (
            <button key={c + i} onClick={() => add(c)}>
              {c}
            </button>
          ))}
          <button onClick={() => (touch(), setLower(!lower), setSym(false))}>{lower ? 'ABC' : 'abc'}</button>
          <button onClick={() => (touch(), setSym(!sym))}>{sym ? 'A1' : '#%'}</button>
          <button style={{ gridColumn: 'span 2' }} onClick={() => add(' ')}>
            ␣
          </button>
          <button className="c" onClick={() => (touch(), setTxt(txt.slice(0, -1)))}>
            ⌫
          </button>
          <button className="esc" onClick={() => (touch(), pop())}>
            ESC
          </button>
          <button
            className="e"
            aria-label="Confirmar (E)"
            onClick={() => (touch(), p.ok(txt, p.sizes ? size : undefined))}
          >
            E
          </button>
        </div>
      </div>
    </>
  );
}
