import { useEffect, useRef, useState } from 'react';
import { stepDone } from '../engine/guide';
import { useApp } from '../store/store';

/** Painel do modo guiado: um passo por vez, confere sozinho e avança. */
export function GuidePanel() {
  const guide = useApp((s) => s.guide);
  const cappo = useApp((s) => s.cappo);
  const nets = useApp((s) => s.ev.nets);
  const show = useApp((s) => s.guideShow);
  const skip = useApp((s) => s.guideSkip);
  const stop = useApp((s) => s.stopGuide);
  const finish = useApp((s) => s.guideFinish);
  const flash = useApp((s) => s.showFlash);
  const requestFocus = useApp((s) => s.requestFocus);
  const [praise, setPraise] = useState(false);
  const last = useRef(-1);

  const steps = guide?.g.steps ?? [];
  const done = steps.map((st) => stepDone(st, cappo, nets));
  let cur = steps.findIndex((_st, i) => !done[i] && !guide?.skipped.includes(i));
  if (cur < 0) cur = steps.length - 1;
  const step = steps[cur];
  const nDone = done.filter(Boolean).length + (guide?.skipped.length ?? 0);

  // elogio ao avançar
  useEffect(() => {
    if (!guide) return void (last.current = -1);
    if (last.current >= 0 && cur > last.current) {
      setPraise(true);
      const t = setTimeout(() => setPraise(false), 1400);
      last.current = cur;
      return () => clearTimeout(t);
    }
    last.current = cur;
  }, [cur, guide]);

  // destaque do que tocar: bornes piscando ou botão do CAPPO
  useEffect(() => {
    const root = document.documentElement;
    if (!guide || guide.done || !step) {
      delete root.dataset.guide;
      return;
    }
    if (step.kind === 'wire') {
      delete root.dataset.guide;
      const blink = () => flash([step.wire.a, step.wire.b]);
      blink();
      const t = setInterval(blink, 4000);
      return () => clearInterval(t);
    }
    root.dataset.guide = step.kind;
    if (step.kind !== 'final') requestFocus(step.kind === 'power' ? 'fit' : 'screen');
    return () => void delete root.dataset.guide;
  }, [guide, step, flash, requestFocus]);

  if (!guide || !step) return null;
  const total = steps.length;
  if (guide.done)
    return (
      <section className="guide" aria-label="Modo guiado" data-testid="guia">
        <header>
          <b>Modo guiado</b> · {guide.g.scenario.title}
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
  return (
    <section className="guide" aria-label="Modo guiado" data-testid="guia">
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
        <p className="guide-detail">{step.detail}</p>
      </div>
      <footer>
        {step.kind === 'final' ? (
          <button className="primary" onClick={finish}>
            Concluir
          </button>
        ) : (
          <>
            <button className="primary" onClick={() => show(cur)}>
              Me mostra
            </button>
            <button onClick={() => skip(cur)}>Pular passo</button>
          </>
        )}
      </footer>
    </section>
  );
}
