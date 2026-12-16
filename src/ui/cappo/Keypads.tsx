import { useState } from 'react';
import { tr } from '../../engine/cappo';
import { decimalsOf, formatValue } from '../../engine/format';
import { kpApply } from '../../engine/keypad';
import { useApp } from '../../store/store';
import { Title, useLang } from './Common';

/** Teclado numérico no estilo do manual: caixa "Limites", visor ciano e teclas verdes.
 *  "→" move o cursor entre os dígitos (o primeiro toque carrega o valor atual para edição);
 *  digitar com o cursor sobre um dígito o substitui. */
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
  const [cur, setCur] = useState(-1); // -1 = cursor no fim
  const [err, setErr] = useState(false);
  const fmt = (v: number) => (p.exp ? v.toExponential(4) : formatValue(v, p.res));
  const typeAt = (k: string) => {
    if (cur < 0 || cur >= txt.length) return setTxt((t) => kpApply(t, k));
    let i = cur;
    while (i < txt.length && !/\d/.test(txt[i])) i++;
    if (i >= txt.length) return (setTxt(txt + k), setCur(-1));
    setTxt(txt.slice(0, i) + k + txt.slice(i + 1));
    setCur(i + 1 >= txt.length ? -1 : i + 1);
  };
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
        setCur(-1);
        return setTxt('');
      case '→': {
        if (!txt) {
          setTxt(p.exp ? p.initial.toExponential(4) : p.initial.toFixed(decimalsOf(p.res)));
          return setCur(0);
        }
        let i = cur < 0 ? 0 : cur + 1;
        while (i < txt.length && !/\d/.test(txt[i])) i++;
        return setCur(i >= txt.length ? 0 : i);
      }
      case 'ESC':
        return pop();
      case '±':
      case 'EXP':
        return setTxt((t) => kpApply(t, k));
      case '.':
        if (cur >= 0) return;
        return setTxt((t) => kpApply(t, k));
      default:
        typeAt(k);
    }
  };
  const keys = ['7', '8', '9', 'E', '4', '5', '6', 'C', '1', '2', '3', '→', '0', '.', '±', 'ESC'];
  if (p.exp) keys.push('EXP');
  const cls = (k: string) =>
    k === 'E' ? 'e' : k === 'C' ? 'c' : k === 'ESC' ? 'esc' : k === '0' ? 'zero' : '';
  const aria = (k: string) =>
    k === 'E' ? 'Confirmar (E)' : k === '→' ? 'Mover cursor' : k === '±' ? 'Trocar sinal' : k;
  const shown =
    cur >= 0 && cur < txt.length ? (
      <>
        {txt.slice(0, cur)}
        <span className="cur">{txt[cur]}</span>
        {txt.slice(cur + 1)}
      </>
    ) : (
      txt
    );
  return (
    <>
      <Title back={false}>{p.title}</Title>
      <div className="kp" role="group" aria-label="Teclado numérico">
        <div className="lim">
          <div className="lt">{tr('limits', lang)}</div>
          <div className="lr">
            <span>
              Máx: <b>{fmt(p.max)}</b>
            </span>
            <span>
              Mín: <b>{fmt(p.min)}</b>
            </span>
          </div>
          <div className="lr">
            <span>
              Resol: <b>{p.exp ? 'EXP' : formatValue(p.res, p.res)}</b>
            </span>
            <span>{p.unit}</span>
          </div>
        </div>
        <div className="disp" data-testid="kp-display" data-txt={cur < 0 ? txt : '\u0000'}>
          {txt ? shown : <span style={{ opacity: 0.45 }}>{fmt(p.initial)}</span>}
          <span className="u">{p.unit}</span>
        </div>
        <div className="keys">
          {keys.map((k) => (
            <button key={k} className={cls(k)} onClick={() => press(k)} aria-label={aria(k)}>
              {k}
            </button>
          ))}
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

/** Tamanhos do cabeçalho (manual 6.2): X1 2×30, X2 2×15, X3 1×11, X4 1×8 caracteres. */
export const HEADER_MAX = [60, 30, 11, 8] as const;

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
  const max = p.sizes ? HEADER_MAX[size - 1] : p.max;
  const add = (c: string) => {
    touch();
    if (txt.length < max) setTxt(txt + c);
  };
  const chars = sym
    ? [...SYMS, ')', ':', '#', '*', '=', ' ', '<', '>']
    : ROWS_UP.join('')
        .split('')
        .map((c) => (lower ? c.toLowerCase() : c));
  return (
    <>
      <Title back={false}>{p.title}</Title>
      <div
        className="kp ab"
        role="group"
        aria-label="Teclado alfanumérico"
        data-mode={sym ? 'sym' : lower ? 'lower' : 'upper'}
      >
        <div className="disp" style={{ fontSize: 18 }} data-testid="ab-display" data-txt={txt}>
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
                onClick={() => (touch(), setSize(n), setTxt((t) => t.slice(0, HEADER_MAX[n - 1])))}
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
