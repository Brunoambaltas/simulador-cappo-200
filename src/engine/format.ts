/** Quantidade de casas decimais para uma resolução (0,001 → 3). */
export function decimalsOf(res: number): number {
  if (res >= 1) return 0;
  return Math.max(0, Math.round(-Math.log10(res)));
}

/** Formata com a resolução dada, sem jamais exibir "−0.000". Separador decimal: ponto, como o display. */
export function formatValue(v: number, res: number): string {
  if (!Number.isFinite(v)) return '------';
  const d = decimalsOf(res);
  const q = Math.round(v / res) * res;
  let s = q.toFixed(d);
  if (/^-0(\.0+)?$/.test(s)) s = s.slice(1);
  return s;
}

/** Arredonda à resolução (mantém número). */
export function quantize(v: number, res: number): number {
  const q = Math.round(v / res) * res;
  return Object.is(q, -0) || Math.abs(q) < res / 2 ? 0 : q;
}

/** Gerador pseudoaleatório determinístico (mulberry32), útil para testes. */
export function rng(seed = 1): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruído realista: ±1 dígito na última casa (distribuição triangular). */
export function withNoise(v: number, res: number, rand: () => number = Math.random): number {
  if (!Number.isFinite(v)) return v;
  return v + (rand() - rand()) * res * 1.2;
}

/** Formatação para textos da bancada (vírgula decimal, pt-BR). */
export function br(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '—';
  let s = v.toFixed(digits);
  if (/^-0(\.0+)?$/.test(s)) s = s.slice(1);
  return s.replace('.', ',');
}
