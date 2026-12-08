import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CAPPO_ID, CAPPO_SCREEN, specOf, splitRef, terminalsOf } from '../engine/catalog';
import type { Device, Terminal, Wire } from '../engine/types';
import { useApp } from '../store/store';
import { CappoBody } from './cappo/CappoBody';
import { DeviceBody } from './devices/Bodies';

const MIN_K = 0.25;
const MAX_K = 2.5;

/** Bézier do cabo. Pontas em bornes do CAPPO (no topo do aparelho) saem para cima. */
function wirePath(ax: number, ay: number, bx: number, by: number, upA = false, upB = false): string {
  const dist = Math.hypot(bx - ax, by - ay);
  const sag = Math.min(180, 30 + dist * 0.28);
  const up = Math.min(160, 70 + dist * 0.15);
  return `M${ax},${ay} C${ax},${upA ? ay - up : ay + sag} ${bx},${upB ? by - up : by + sag} ${bx},${by}`;
}
const upward = (t: Terminal) => t.deviceId === CAPPO_ID && t.kind === 'eletrico';

function wireColor(w: Wire, terms: Map<string, Terminal>): { c: string; width: number } {
  if (w.kind === 'mangueira') return { c: '#5b7fa6', width: 9 };
  if (w.kind === 'plugue') return { c: '#2c2c2c', width: 8 };
  const a = terms.get(w.a);
  const b = terms.get(w.b);
  const dev = [a, b].find((t) => t && t.deviceId !== CAPPO_ID);
  return { c: dev?.color ?? '#e0a800', width: 5 };
}

const TerminalBtn = memo(function TerminalBtn({
  t,
  pending,
  flash,
}: {
  t: Terminal;
  pending: boolean;
  flash: boolean;
}) {
  const click = useApp((s) => s.clickTerminal);
  const cls = t.kind === 'pneumatico' ? 'pneumatico' : t.kind.startsWith('plug') ? 'plug' : 'eletrico';
  return (
    <button
      className={`term ${cls}${pending ? ' pend' : ''}${flash ? ' flash' : ''}`}
      style={{ left: t.x, top: t.y }}
      aria-label={t.hint}
      title={t.hint}
      data-ref={t.ref}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        click(t.ref);
      }}
    >
      <i style={{ background: t.color }} />
      {t.deviceId !== CAPPO_ID && <span className="tl">{t.label}</span>}
    </button>
  );
});

function DeviceFrame({ d }: { d: Device }) {
  const spec = specOf(d.type);
  const k = useApp((s) => s.view.k);
  const move = useApp((s) => s.moveDevice);
  const remove = useApp((s) => s.removeDevice);
  const pending = useApp((s) => s.pending);
  const flash = useApp((s) => s.flash);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const terms = terminalsOf(d);
  const flashSet = new Set(flash?.refs ?? []);
  const flashKey = flash?.at ?? 0;
  const isCappo = d.type === 'cappo';
  const onDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, dx: d.x, dy: d.y };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    move(
      d.id,
      drag.current.dx + (e.clientX - drag.current.x) / k,
      drag.current.dy + (e.clientY - drag.current.y) / k,
    );
  };
  const onUp = () => (drag.current = null);
  return (
    <div
      className={isCappo ? 'dev-cappo' : 'dev'}
      style={{ position: 'absolute', left: d.x, top: d.y, width: spec.w, height: spec.h }}
      data-device={d.id}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {isCappo ? (
        <CappoBody onDragStart={onDown} onDragMove={onMove} onDragEnd={onUp} />
      ) : (
        <>
          <div
            className="dev-head"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <span className="nm">{spec.short}</span>
            <button
              className="x"
              aria-label={`Remover ${spec.name}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => remove(d.id)}
            >
              ×
            </button>
          </div>
          <DeviceBody d={d} />
        </>
      )}
      {terms.map((t) => (
        <TerminalBtn
          key={t.ref + (flashSet.has(t.ref) ? flashKey : '')}
          t={t}
          pending={pending === t.ref}
          flash={flashSet.has(t.ref)}
        />
      ))}
    </div>
  );
}

export function Bench() {
  const bench = useApp((s) => s.bench);
  const view = useApp((s) => s.view);
  const setView = useApp((s) => s.setView);
  const pending = useApp((s) => s.pending);
  const selectedWire = useApp((s) => s.selectedWire);
  const selectWire = useApp((s) => s.selectWire);
  const removeWire = useApp((s) => s.removeWire);
  const cancelPending = useApp((s) => s.cancelPending);
  const focus = useApp((s) => s.focus);
  const ref = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    dist?: number;
    k?: number;
    moved: boolean;
  } | null>(null);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const [panning, setPanning] = useState(false);

  const terms = useMemo(() => {
    const m = new Map<string, Terminal & { wx: number; wy: number }>();
    for (const d of bench.devices)
      for (const t of terminalsOf(d)) m.set(t.ref, { ...t, wx: d.x + t.x, wy: d.y + t.y });
    return m;
  }, [bench.devices]);

  const clickTerminal = useApp((s) => s.clickTerminal);
  /** Borne sob o ponteiro (raio de 16 px na tela): um cabo passando por cima não "rouba" o toque. */
  const terminalNear = (clientX: number, clientY: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return null;
    const x = (clientX - r.left - view.x) / view.k;
    const y = (clientY - r.top - view.y) / view.k;
    const lim = 16 / view.k;
    let best: string | null = null;
    let bd = lim;
    for (const t of terms.values()) {
      const dd = Math.hypot(t.wx - x, t.wy - y);
      if (dd < bd) ((bd = dd), (best = t.ref));
    }
    return best;
  };

  /* Caixa da camada de cabos em coordenadas do mundo: um SVG de tamanho real com viewBox 1:1
     (em vez de um SVG 1×1 com overflow visível, que o Safari/WebKit desenha com escala errada). */
  const box = useMemo(() => {
    const M = 420;
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const t of terms.values()) {
      x0 = Math.min(x0, t.wx);
      y0 = Math.min(y0, t.wy);
      x1 = Math.max(x1, t.wx);
      y1 = Math.max(y1, t.wy);
    }
    if (mouse) {
      x0 = Math.min(x0, mouse.x);
      y0 = Math.min(y0, mouse.y);
      x1 = Math.max(x1, mouse.x);
      y1 = Math.max(y1, mouse.y);
    }
    if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 10, h: 10 };
    const q = (v: number) => Math.floor(v / 200) * 200; // arredonda para não redimensionar a todo instante
    const x = q(x0 - M),
      y = q(y0 - M);
    return { x, y, w: q(x1 + M) + 200 - x, h: q(y1 + M) + 200 - y };
  }, [terms, mouse]);

  const toWorld = useCallback(
    (cx: number, cy: number) => {
      const r = ref.current!.getBoundingClientRect();
      return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k };
    },
    [view],
  );

  const zoomAt = useCallback(
    (cx: number, cy: number, factor: number) => {
      const r = ref.current!.getBoundingClientRect();
      const px = cx - r.left;
      const py = cy - r.top;
      const v = useApp.getState().view;
      const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor));
      setView({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k });
    },
    [setView],
  );

  // enquadrar / TELA
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const W = el.clientWidth;
    const H = el.clientHeight;
    const { bench: b } = useApp.getState();
    if (focus.kind === 'screen') {
      const c = b.devices.find((d) => d.id === CAPPO_ID)!;
      const sx = c.x + CAPPO_SCREEN.x;
      const sy = c.y + CAPPO_SCREEN.y;
      const k = Math.min(MAX_K, Math.min(W / (CAPPO_SCREEN.w + 60), H / (CAPPO_SCREEN.h + 120)));
      setView({
        k,
        x: W / 2 - (sx + CAPPO_SCREEN.w / 2) * k,
        y: Math.max(10, H / 2 - (CAPPO_SCREEN.h * k) / 2 - 40) - sy * k,
      });
      return;
    }
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const d of b.devices) {
      const s = specOf(d.type);
      x0 = Math.min(x0, d.x);
      y0 = Math.min(y0, d.y);
      x1 = Math.max(x1, d.x + s.w);
      y1 = Math.max(y1, d.y + s.h + 40);
    }
    const pad = 40;
    const k = Math.min(1.2, Math.max(MIN_K, Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0))));
    setView({ k, x: W / 2 - ((x0 + x1) / 2) * k, y: H / 2 - ((y0 + y1) / 2) * k });
  }, [focus, setView]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useApp.getState();
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        st.selectedWire &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        st.removeWire(st.selectedWire);
      }
      if (e.key === 'Escape') st.cancelPending();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    ref.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const v = useApp.getState().view;
    const pts = [...pointers.current.values()];
    if (pts.length === 1) gesture.current = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false };
    else if (pts.length === 2) {
      const [a, b] = pts;
      gesture.current = {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        vx: v.x,
        vy: v.y,
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        k: v.k,
        moved: true,
      };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (pending) setMouse(toWorld(e.clientX, e.clientY));
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const pts = [...pointers.current.values()];
    if (pts.length >= 2 && g.dist && g.k) {
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      const r = ref.current!.getBoundingClientRect();
      const k = Math.min(MAX_K, Math.max(MIN_K, (g.k * dist) / g.dist));
      const px = g.x - r.left;
      const py = g.y - r.top;
      setView({ k, x: cx - r.left - ((px - g.vx) * k) / g.k, y: cy - r.top - ((py - g.vy) * k) / g.k });
      return;
    }
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      g.moved = true;
      setPanning(true);
    }
    if (g.moved) setView({ ...useApp.getState().view, x: g.vx + dx, y: g.vy + dy });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 0) {
      if (g && !g.moved) cancelPending();
      gesture.current = null;
      setPanning(false);
    } else if (pointers.current.size === 1) {
      const [p] = [...pointers.current.values()];
      const v = useApp.getState().view;
      gesture.current = { x: p.x, y: p.y, vx: v.x, vy: v.y, moved: true };
    }
  };

  const pend = pending ? terms.get(pending) : undefined;
  const sel = bench.wires.find((w) => w.id === selectedWire);
  const gridSize = 40 * view.k;

  return (
    <div
      ref={ref}
      className={'bench' + (panning ? ' panning' : '')}
      style={{ backgroundSize: `${gridSize}px ${gridSize}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      aria-label="Bancada"
      data-testid="bancada"
    >
      <div className="world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {bench.devices.map((d) => (
          <DeviceFrame key={d.id} d={d} />
        ))}
        <svg
          className="wires"
          width={box.w}
          height={box.h}
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          preserveAspectRatio="none"
          style={{ zIndex: 4, left: box.x, top: box.y, width: box.w, height: box.h }}
        >
          {bench.wires.map((w) => {
            const a = terms.get(w.a);
            const b = terms.get(w.b);
            if (!a || !b) return null;
            const d = wirePath(a.wx, a.wy, b.wx, b.wy, upward(a), upward(b));
            const { c, width } = wireColor(w, terms);
            const isSel = w.id === selectedWire;
            return (
              <g key={w.id} data-wire={w.id}>
                {isSel && (
                  <path
                    d={d}
                    stroke="#ffb300"
                    strokeWidth={width + 10}
                    fill="none"
                    strokeLinecap="round"
                    opacity={0.7}
                  />
                )}
                <path d={d} stroke="#0008" strokeWidth={width + 2.5} fill="none" strokeLinecap="round" />
                <path
                  d={d}
                  stroke={c}
                  strokeWidth={width}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={w.kind === 'mangueira' ? '0' : undefined}
                />
                <path
                  className="hit"
                  d={d}
                  stroke="transparent"
                  strokeWidth={18}
                  fill="none"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    const t = terminalNear(e.clientX, e.clientY);
                    if (t) clickTerminal(t);
                    else selectWire(isSel ? null : w.id);
                  }}
                />
              </g>
            );
          })}
          {pend && mouse && (
            <path
              d={wirePath(pend.wx, pend.wy, mouse.x, mouse.y, upward(pend))}
              stroke="#333"
              strokeWidth={3}
              strokeDasharray="8 6"
              fill="none"
            />
          )}
        </svg>
      </div>

      {(pending || sel) && (
        <div className="hintbar" onPointerDown={(e) => e.stopPropagation()}>
          {pending && (
            <>
              <span>Toque no segundo borne… ({terms.get(pending)?.hint})</span>
              <button onClick={cancelPending}>Cancelar</button>
            </>
          )}
          {sel && !pending && (
            <>
              <span>
                Cabo: {describe(sel.a, terms)} ↔ {describe(sel.b, terms)}
              </span>
              <button className="danger" onClick={() => removeWire(sel.id)}>
                Remover cabo
              </button>
              <button onClick={() => selectWire(null)}>✕</button>
            </>
          )}
        </div>
      )}

      <div className="zoombar" onPointerDown={(e) => e.stopPropagation()}>
        <button
          aria-label="Aproximar"
          onClick={() => zoomAt(window.innerWidth / 2, window.innerHeight / 2, 1.25)}
        >
          +
        </button>
        <button
          aria-label="Afastar"
          onClick={() => zoomAt(window.innerWidth / 2, window.innerHeight / 2, 0.8)}
        >
          −
        </button>
        <button aria-label="Enquadrar tudo" onClick={() => useApp.getState().requestFocus('fit')}>
          ⤢
        </button>
        <button
          className="tela"
          aria-label="Centralizar a tela do CAPPO"
          onClick={() => useApp.getState().requestFocus('screen')}
        >
          TELA
        </button>
      </div>
    </div>
  );
}

function describe(ref: string, terms: Map<string, Terminal>) {
  const t = terms.get(ref);
  if (!t) return ref;
  if (t.deviceId === CAPPO_ID) return t.hint.replace('Borne ', 'B');
  const d = useApp.getState().bench.devices.find((x) => x.id === splitRef(ref)[0]);
  return `${d ? specOf(d.type).short : ''} ${t.label}`;
}
