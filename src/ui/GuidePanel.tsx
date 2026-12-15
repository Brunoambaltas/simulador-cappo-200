import { useEffect, useRef, useState } from 'react';
import { stepDone } from '../engine/guide';
import { useApp } from '../store/store';
import { coach, type Tap } from './guideCoach';

const TAP_CLASS = 'guide-tap';

/** Painel do modo guiado: um passo por vez, pisca onde tocar (bornes e tela do CAPPO) e avança sozinho. */
export function GuidePanel() {
  const guide = useApp((s) => s.guide);
  const cappo = useApp((s) => s.cappo);
  const nets = useApp((s) => s.ev.nets);
  const doStep = useApp((s) => s.guideShow);
  const stop = useApp((s) => s.stopGuide);
  const finish = useApp((s) => s.guideFinish);
  const flash = useApp((s) => s.showFlash);
  const requestFocus = useApp((s) => s.requestFocus);
  const [praise, setPraise] = useState(false);
  const [hint, setHint] = useState<Tap>({ el: null, say: '' });
  const [demo, setDemo] = useState(false);
  const [alt, setAlt] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const last = useRef(-1);
  const flipped = useRef(0);

  const steps = guide?.g.steps ?? [];
  const done = steps.map((st) => stepDone(st, cappo, nets));
  let cur = steps.findIndex((_st, i) => !done[i] && !guide?.skipped.includes(i));
  if (cur < 0) cur = steps.length - 1;
  const step = steps[cur];
  const nDone = done.filter(Boolean).length + (guide?.skipped.length ?? 0);
  const onScreen = step && !['wire', 'power', 'final'].includes(step.kind);

  // elogio ao avançar
  useEffect(() => {
    if (!guide) return void (last.current = -1);
    if (last.current >= 0 && cur > last.current) {
      setPraise(true);
      setDemo(false);
      const t = setTimeout(() => setPraise(false), 1400);
      last.current = cur;
      return () => clearTimeout(t);
    }
    last.current = cur;
  }, [cur, guide]);

  // bornes do fio piscando
  useEffect(() => {
    if (!guide || guide.done || step?.kind !== 'wire') return;
    const blink = () => flash([step.wire.a, step.wire.b]);
    blink();
    const t = setInterval(blink, 4000);
    return () => clearInterval(t);
  }, [guide, step, flash]);

  // aproxima o CAPPO: inteiro para ligar, a tela para configurar
  useEffect(() => {
    if (!guide || guide.done || !step) return;
    if (step.kind === 'power') requestFocus('fit');
    else if (onScreen) requestFocus('screen');
  }, [guide, step, onScreen, requestFocus]);

  // botão que deve ser tocado agora: pisca (reavaliado sempre, pois teclados têm estado próprio)
  useEffect(() => {
    const clear = () =>
      document.querySelectorAll('.' + TAP_CLASS).forEach((e) => e.classList.remove(TAP_CLASS));
    if (!guide || guide.done || !step) return clear;
    const tick = () => {
      const s = useApp.getState();
      const h = coach(step, s.cappo, s.nav);
      document.querySelectorAll('.' + TAP_CLASS).forEach((e) => e !== h.el && e.classList.remove(TAP_CLASS));
      h.el?.classList.add(TAP_CLASS);
      // o painel nunca cobre o que pisca: troca de lado se encostar
      const el =
        h.el ?? (step.kind === 'wire' ? document.querySelector(`[data-ref="${step.wire.a}"]`) : null);
      const box = panel.current?.getBoundingClientRect();
      const r = el?.getBoundingClientRect();
      if (box && r && r.width) {
        const hit =
          r.left < box.right + 8 &&
          r.right > box.left - 8 &&
          r.top < box.bottom + 8 &&
          r.bottom > box.top - 8;
        if (hit && Date.now() - flipped.current > 1500) {
          flipped.current = Date.now();
          setAlt((a) => !a);
        }
      }
      setHint((o) => (o.el === h.el && o.say === h.say ? o : h));
    };
    tick();
    const t = setInterval(tick, 250);
    return () => (clearInterval(t), clear());
  }, [guide, step, cappo]);

  // "Me mostra" na tela do CAPPO: toca sozinho, um botão por vez, no ritmo de uma pessoa:
  // mostra o botão piscando (~1,6 s), "aperta" (animação) e só então toca.
  useEffect(() => {
    if (!demo || !step) return;
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(
        () => {
          if (!alive) return;
          const s = useApp.getState();
          const el = coach(step, s.cappo, s.nav).el as HTMLElement | null;
          if (!el) return setDemo(false);
          el.classList.add('guide-press');
          t = setTimeout(() => {
            el.classList.remove('guide-press');
            if (!alive) return;
            el.click();
            next();
          }, 450);
        },
        1300 + Math.random() * 600,
      );
    };
    next();
    return () => {
      alive = false;
      clearTimeout(t);
      document.querySelectorAll('.guide-press').forEach((e) => e.classList.remove('guide-press'));
    };
  }, [demo, step]);

  useEffect(() => {
    if (!guide) setDemo(false);
  }, [guide]);

  if (!guide || !step) return null;
  const total = steps.length;
  if (guide.done)
    return (
      <section
        ref={panel}
        className={'guide' + (alt ? ' alt' : '')}
        aria-label="Modo guiado"
        data-testid="guia"
      >
        <header>
          <span>
            <b>Modo guiado</b> · {guide.g.scenario.title}
          </span>
        </header>
        <div className="guide-body">
          <p className="guide-text">🎉 Parabéns! Você concluiu o cenário.</p>
          <p className="guide-detail">
            Quer treinar de novo sem ajuda? Use “Só equipamentos” no cenário e monte sozinho.
          </p>
        </div>
        <footer>
          <button className="primary" onClick={stop}>
            Fechar
          </button>
        </footer>
      </section>
    );
  const show = () => {
    if (onScreen) {
      // power desligado no meio do caminho: o próprio coach manda ligar; deixa a demonstração tocar
      setDemo(true);
    } else doStep(cur);
  };
  return (
    <section
      ref={panel}
      className={'guide' + (alt ? ' alt' : '')}
      aria-label="Modo guiado"
      data-testid="guia"
    >
      <header>
        <span>
          <b>Modo guiado</b> · {guide.g.scenario.title}
        </span>
        <button aria-label="Sair do modo guiado" title="Sair do modo guiado" onClick={stop}>
          ✕
        </button>
      </header>
      <div className="guide-progress" aria-hidden="true">
        <i style={{ width: `${(Math.min(nDone, total - 1) / (total - 1)) * 100}%` }} />
      </div>
      <div className="guide-body" aria-live="polite">
        <p className="guide-count">
          Passo {cur + 1} de {total}
          {praise && <span className="guide-praise"> ✓ Muito bem!</span>}
        </p>
        <p className="guide-text">{step.text}</p>
        {hint.say ? (
          <p className="guide-hint" data-testid="guia-dica">
            👉 {hint.say}
          </p>
        ) : (
          <p className="guide-detail">{step.detail}</p>
        )}
      </div>
      <footer>
        {step.kind === 'final' ? (
          <button className="primary" onClick={finish}>
            Concluir
          </button>
        ) : (
          <>
            <button className="primary" onClick={show} disabled={demo}>
              {demo ? 'Mostrando…' : 'Me mostra'}
            </button>
            <button onClick={() => (setDemo(false), doStep(cur))}>Fazer por mim</button>
          </>
        )}
      </footer>
    </section>
  );
}
