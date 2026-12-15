let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, ms: number, vol: number, type: OscillatorType = 'square', delay = 0) {
  const a = ac();
  if (!a || vol <= 0) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.15 * vol), t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + ms / 1000 + 0.02);
}

/** Bipe curto do toque na tela (volume 0–100). */
let lastBeep = 0;
export const beep = (volume: number) => {
  // um toque = um bipe, mesmo que dois manipuladores chamem
  const now = Date.now();
  if (now - lastBeep < 90) return;
  lastBeep = now;
  tone(2700, 45, volume / 100);
};
/** Som de alerta de ligação errada. */
export const alertSound = () => {
  tone(520, 160, 0.6, 'sawtooth');
  tone(380, 220, 0.6, 'sawtooth', 0.18);
};
