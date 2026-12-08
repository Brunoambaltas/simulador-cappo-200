/**
 * Termopares — polinômios oficiais NIST ITS-90 (NIST Monograph 175).
 * FEM em mV, temperatura em °C (ITS-90).
 *
 * Direta: E = Σ c_i·t^i (+ termo exponencial do tipo K para t > 0 °C).
 * Inversa: t = Σ d_i·E^i (polinômios inversos oficiais) usada como estimativa
 * inicial e refinada por Newton sobre o polinômio direto, garantindo ida e volta
 * (FEM → T → FEM) com erro muito abaixo de 0,01 °C. Não há interpolação de tabela.
 */

export type TcType = 'J' | 'K' | 'T' | 'E' | 'N' | 'R' | 'S' | 'B';
export const TC_TYPES: TcType[] = ['J', 'K', 'T', 'E', 'N', 'R', 'S', 'B'];

interface Seg {
  /** limite superior do trecho (°C para direta, mV para inversa) */
  max: number;
  c: number[];
}

const poly = (c: number[], x: number): number => {
  let r = 0;
  for (let i = c.length - 1; i >= 0; i--) r = r * x + c[i];
  return r;
};

const DIRECT: Record<TcType, Seg[]> = {
  J: [
    {
      max: 760,
      c: [
        0, 5.038118781e-2, 3.047583693e-5, -8.568106572e-8, 1.3228195295e-10, -1.7052958337e-13,
        2.0948090697e-16, -1.2538395336e-19, 1.5631725697e-23,
      ],
    },
    {
      max: 1200,
      c: [
        2.9645625681e2, -1.4976127786, 3.1787103924e-3, -3.1847686701e-6, 1.5720819004e-9, -3.0691369056e-13,
      ],
    },
  ],
  K: [
    {
      max: 0,
      c: [
        0, 3.9450128025e-2, 2.3622373598e-5, -3.2858906784e-7, -4.9904828777e-9, -6.7509059173e-11,
        -5.7410327428e-13, -3.1088872894e-15, -1.0451609365e-17, -1.9889266878e-20, -1.6322697486e-23,
      ],
    },
    {
      max: 1372,
      c: [
        -1.7600413686e-2, 3.8921204975e-2, 1.8558770032e-5, -9.9457592874e-8, 3.1840945719e-10,
        -5.6072844889e-13, 5.6075059059e-16, -3.2020720003e-19, 9.7151147152e-23, -1.2104721275e-26,
      ],
    },
  ],
  T: [
    {
      max: 0,
      c: [
        0, 3.8748106364e-2, 4.4194434347e-5, 1.1844323105e-7, 2.0032973554e-8, 9.0138019559e-10,
        2.2651156593e-11, 3.6071154205e-13, 3.8493939883e-15, 2.8213521925e-17, 1.4251594779e-19,
        4.8768662286e-22, 1.079553927e-24, 1.3945027062e-27, 7.9795153927e-31,
      ],
    },
    {
      max: 400,
      c: [
        0, 3.8748106364e-2, 3.329222788e-5, 2.0618243404e-7, -2.1882256846e-9, 1.0996880928e-11,
        -3.0815758772e-14, 4.547913529e-17, -2.7512901673e-20,
      ],
    },
  ],
  E: [
    {
      max: 0,
      c: [
        0, 5.8665508708e-2, 4.5410977124e-5, -7.7998048686e-7, -2.5800160843e-8, -5.9452583057e-10,
        -9.3214058667e-12, -1.0287605534e-13, -8.0370123621e-16, -4.3979497391e-18, -1.6414776355e-20,
        -3.9673619516e-23, -5.5827328721e-26, -3.4657842013e-29,
      ],
    },
    {
      max: 1000,
      c: [
        0, 5.866550871e-2, 4.5032275582e-5, 2.8908407212e-8, -3.3056896652e-10, 6.502440327e-13,
        -1.9197495504e-16, -1.2536600497e-18, 2.1489217569e-21, -1.4388041782e-24, 3.5960899481e-28,
      ],
    },
  ],
  N: [
    {
      max: 0,
      c: [
        0, 2.6159105962e-2, 1.0957484228e-5, -9.3841111554e-8, -4.6412039759e-11, -2.6303357716e-12,
        -2.2653438003e-14, -7.6089300791e-17, -9.3419667835e-20,
      ],
    },
    {
      max: 1300,
      c: [
        0, 2.5929394601e-2, 1.571014188e-5, 4.3825627237e-8, -2.5261169794e-10, 6.4311819339e-13,
        -1.0063471519e-15, 9.9745338992e-19, -6.0863245607e-22, 2.0849229339e-25, -3.0682196151e-29,
      ],
    },
  ],
  R: [
    {
      max: 1064.18,
      c: [
        0, 5.28961729765e-3, 1.39166589782e-5, -2.38855693017e-8, 3.56916001063e-11, -4.62347666298e-14,
        5.00777441034e-17, -3.73105886191e-20, 1.57716482367e-23, -2.81038625251e-27,
      ],
    },
    {
      max: 1664.5,
      c: [
        2.95157925316, -2.52061251332e-3, 1.59564501865e-5, -7.64085947576e-9, 2.05305291024e-12,
        -2.93359668173e-16,
      ],
    },
    {
      max: 1768.1,
      c: [1.52232118209e2, -2.68819888545e-1, 1.71280280471e-4, -3.45895706453e-8, -9.34633971046e-15],
    },
  ],
  S: [
    {
      max: 1064.18,
      c: [
        0, 5.40313308631e-3, 1.2593428974e-5, -2.32477968689e-8, 3.22028823036e-11, -3.31465196389e-14,
        2.55744251786e-17, -1.25068871393e-20, 2.71443176145e-24,
      ],
    },
    {
      max: 1664.5,
      c: [1.32900444085, 3.34509311344e-3, 6.54805192818e-6, -1.64856259209e-9, 1.29989605174e-14],
    },
    {
      max: 1768.1,
      c: [1.46628232636e2, -2.58430516752e-1, 1.63693574641e-4, -3.30439046987e-8, -9.43223690612e-15],
    },
  ],
  B: [
    {
      max: 630.615,
      c: [
        0, -2.4650818346e-4, 5.9040421171e-6, -1.3257931636e-9, 1.5668291901e-12, -1.694452924e-15,
        6.2990347094e-19,
      ],
    },
    {
      max: 1820,
      c: [
        -3.8938168621, 2.857174747e-2, -8.4885104778e-5, 1.5785280164e-7, -1.6835344864e-10, 1.1109794013e-13,
        -4.4515431033e-17, 9.8975640821e-21, -9.3791330218e-25,
      ],
    },
  ],
};

/** Polinômios inversos oficiais (t em °C a partir de E em mV). */
const INVERSE: Record<TcType, Seg[]> = {
  J: [
    {
      max: 0,
      c: [
        0, 1.9528268e1, -1.2286185, -1.0752178, -5.9086933e-1, -1.7256713e-1, -2.8131513e-2, -2.396337e-3,
        -8.3823321e-5,
      ],
    },
    {
      max: 42.919,
      c: [0, 1.978425e1, -2.001204e-1, 1.036969e-2, -2.549687e-4, 3.585153e-6, -5.344285e-8, 5.09989e-10],
    },
    {
      max: 69.553,
      c: [-3.11358187e3, 3.00543684e2, -9.9477323, 1.7027663e-1, -1.43033468e-3, 4.73886084e-6],
    },
  ],
  K: [
    {
      max: 0,
      c: [
        0, 2.5173462e1, -1.1662878, -1.0833638, -8.977354e-1, -3.7342377e-1, -8.6632643e-2, -1.0450598e-2,
        -5.1920577e-4,
      ],
    },
    {
      max: 20.644,
      c: [
        0, 2.508355e1, 7.860106e-2, -2.503131e-1, 8.31527e-2, -1.228034e-2, 9.804036e-4, -4.41303e-5,
        1.057734e-6, -1.052755e-8,
      ],
    },
    {
      max: 54.886,
      c: [-1.318058e2, 4.830222e1, -1.646031, 5.464731e-2, -9.650715e-4, 8.802193e-6, -3.11081e-8],
    },
  ],
  T: [
    {
      max: 0,
      c: [
        0, 2.5949192e1, -2.1316967e-1, 7.9018692e-1, 4.2527777e-1, 1.3304473e-1, 2.0241446e-2, 1.2668171e-3,
      ],
    },
    { max: 20.872, c: [0, 2.5928e1, -7.602961e-1, 4.637791e-2, -2.165394e-3, 6.048144e-5, -7.293422e-7] },
  ],
  E: [
    {
      max: 0,
      c: [
        0, 1.6977288e1, -4.351497e-1, -1.5859697e-1, -9.2502871e-2, -2.6084314e-2, -4.1360199e-3,
        -3.403403e-4, -1.156489e-5,
      ],
    },
    {
      max: 76.373,
      c: [
        0, 1.7057035e1, -2.3301759e-1, 6.5435585e-3, -7.3562749e-5, -1.7896001e-6, 8.4036165e-8,
        -1.3735879e-9, 1.0629823e-11, -3.2447087e-14,
      ],
    },
  ],
  N: [
    {
      max: 0,
      c: [
        0, 3.8436847e1, 1.1010485, 5.2229312, 7.2060525, 5.8488586, 2.7754916, 7.7075166e-1, 1.1582665e-1,
        7.3138868e-3,
      ],
    },
    {
      max: 20.613,
      c: [0, 3.86896e1, -1.08267, 4.70205e-2, -2.12169e-6, -1.17272e-4, 5.3928e-6, -7.98156e-8],
    },
    { max: 47.513, c: [1.972485e1, 3.300943e1, -3.915159e-1, 9.855391e-3, -1.274371e-4, 7.767022e-7] },
  ],
  R: [
    {
      max: 1.923,
      c: [
        0, 1.889138e2, -9.383529e1, 1.3068619e2, -2.270358e2, 3.5145659e2, -3.89539e2, 2.8239471e2,
        -1.2607281e2, 3.1353611e1, -3.3187769,
      ],
    },
    {
      max: 11.361,
      c: [
        1.334584505e1, 1.472644573e2, -1.844024844e1, 4.031129726, -6.24942836e-1, 6.468412046e-2,
        -4.458750426e-3, 1.994710149e-4, -5.31340179e-6, 6.481976217e-8,
      ],
    },
    {
      max: 19.739,
      c: [-8.199599416e1, 1.553962042e2, -8.342197663, 4.279433549e-1, -1.19157791e-2, 1.492290091e-4],
    },
    { max: 21.103, c: [3.406177836e4, -7.023729171e3, 5.582903813e2, -1.952394635e1, 2.560740231e-1] },
  ],
  S: [
    {
      max: 1.874,
      c: [
        0, 1.8494946e2, -8.00504062e1, 1.0223743e2, -1.52248592e2, 1.88821343e2, -1.59085941e2, 8.2302788e1,
        -2.34181944e1, 2.7978626,
      ],
    },
    {
      max: 10.332,
      c: [
        1.291507177e1, 1.466298863e2, -1.534713402e1, 3.145945973, -4.163257839e-1, 3.187963771e-2,
        -1.2916375e-3, 2.183475087e-5, -1.447379511e-7, 8.211272125e-9,
      ],
    },
    {
      max: 17.536,
      c: [-8.087801117e1, 1.621573104e2, -8.536869453, 4.719686976e-1, -1.441693666e-2, 2.08161889e-4],
    },
    { max: 18.693, c: [5.333875126e4, -1.235892298e4, 1.092657613e3, -4.265693686e1, 6.24720542e-1] },
  ],
  B: [
    {
      max: 2.431,
      c: [
        9.8423321e1, 6.99715e2, -8.4765304e2, 1.0052644e3, -8.3345952e2, 4.5508542e2, -1.5523037e2,
        2.988675e1, -2.474286,
      ],
    },
    {
      max: 13.82,
      c: [
        2.1315071e2, 2.8510504e2, -5.2742887e1, 9.9160804, -1.2965303, 1.119587e-1, -6.0625199e-3,
        1.8661696e-4, -2.4878585e-6,
      ],
    },
  ],
};

/** Faixas do CAPPO 200 por tipo (°C) e resolução de exibição. */
export const TC_RANGES: Record<TcType, { min: number; max: number; res: number }> = {
  J: { min: -210, max: 1200, res: 0.01 },
  K: { min: -270, max: 1372, res: 0.01 },
  N: { min: -270, max: 1300, res: 0.01 },
  E: { min: -270, max: 1000, res: 0.01 },
  T: { min: -210, max: 400, res: 0.01 },
  R: { min: -50, max: 1768, res: 0.1 },
  S: { min: -50, max: 1768, res: 0.1 },
  B: { min: 0, max: 1820, res: 0.1 },
};

/**
 * Trecho monotônico usado na inversão. O tipo B tem mínimo de FEM perto de 21 °C
 * (FEM ≈ −0,0026 mV), então a inversa só é unívoca acima disso.
 */
const INV_DOMAIN: Record<TcType, [number, number]> = {
  J: [-210, 1200],
  K: [-270, 1372],
  N: [-270, 1300],
  E: [-270, 1000],
  T: [-270, 400],
  R: [-50, 1768.1],
  S: [-50, 1768.1],
  B: [21.02, 1820],
};

function pickSeg(segs: Seg[], x: number): Seg {
  for (const s of segs) if (x <= s.max) return s;
  return segs[segs.length - 1];
}

/** FEM (mV) do termopar com junta de referência a 0 °C. */
export function tcEmf(type: TcType, t: number): number {
  const seg = pickSeg(DIRECT[type], t);
  let e = poly(seg.c, t);
  if (type === 'K' && t > 0) {
    e += 0.1185976 * Math.exp(-1.183432e-4 * (t - 126.9686) ** 2);
  }
  return e;
}

/** Derivada dE/dt (mV/°C), numérica centrada. */
export function tcSeebeck(type: TcType, t: number): number {
  const h = 1e-3;
  return (tcEmf(type, t + h) - tcEmf(type, t - h)) / (2 * h);
}

/** Temperatura (°C) a partir da FEM (mV), junta de referência a 0 °C. */
export function tcTemp(type: TcType, mv: number): number {
  const [lo, hi] = INV_DOMAIN[type];
  const eLo = tcEmf(type, lo);
  const eHi = tcEmf(type, hi);
  // estimativa inicial: polinômio inverso oficial
  let t = poly(pickSeg(INVERSE[type], mv).c, mv);
  if (!Number.isFinite(t) || t < lo || t > hi) t = lo + ((mv - eLo) / (eHi - eLo)) * (hi - lo);
  // refinamento de Newton
  for (let i = 0; i < 30; i++) {
    const err = tcEmf(type, t) - mv;
    if (Math.abs(err) < 1e-10) return t;
    const d = tcSeebeck(type, t);
    if (!(d > 0)) break;
    const next = t - err / d;
    if (!Number.isFinite(next) || next < lo - 50 || next > hi + 50) break;
    t = next;
  }
  // fallback robusto: bisseção no trecho monotônico (aceita leve extrapolação)
  let a = lo - 50;
  let b = hi + 50;
  for (let i = 0; i < 200; i++) {
    const m = (a + b) / 2;
    if (tcEmf(type, m) < mv) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** Cores ANSI MC96.1: negativo sempre vermelho. */
/**
 * Cores dos fios de termopar pela ANSI MC96.1: o negativo é sempre vermelho.
 * R e S (cabo de compensação RX/SX): + preto, − vermelho, capa verde.
 */
export const TC_COLORS: Record<
  TcType,
  { pos: string; neg: string; jacket: string; name: string; negName: string; norma: string }
> = {
  J: {
    pos: '#f4f4f4',
    neg: '#d32020',
    jacket: '#1a1a1a',
    name: 'branco',
    negName: 'vermelho',
    norma: 'ANSI',
  },
  K: {
    pos: '#f2c400',
    neg: '#d32020',
    jacket: '#f2c400',
    name: 'amarelo',
    negName: 'vermelho',
    norma: 'ANSI',
  },
  T: { pos: '#1f5fd1', neg: '#d32020', jacket: '#1f5fd1', name: 'azul', negName: 'vermelho', norma: 'ANSI' },
  E: { pos: '#7a2fa8', neg: '#d32020', jacket: '#7a2fa8', name: 'roxo', negName: 'vermelho', norma: 'ANSI' },
  N: {
    pos: '#f07a10',
    neg: '#d32020',
    jacket: '#f07a10',
    name: 'laranja',
    negName: 'vermelho',
    norma: 'ANSI',
  },
  R: { pos: '#1a1a1a', neg: '#d32020', jacket: '#1f8a3a', name: 'preto', negName: 'vermelho', norma: 'ANSI' },
  S: { pos: '#1a1a1a', neg: '#d32020', jacket: '#1f8a3a', name: 'preto', negName: 'vermelho', norma: 'ANSI' },
  B: { pos: '#8a8a8a', neg: '#d32020', jacket: '#8a8a8a', name: 'cinza', negName: 'vermelho', norma: 'ANSI' },
};

/** Frase curta sobre qual fio é o negativo (ANSI MC96.1). */
export const negNote = () => 'Na ANSI o vermelho é o negativo.';

/** Apenas o polinômio inverso oficial (sem refinamento) — exposto para teste. */
export function tcTempInversePoly(type: TcType, mv: number): number {
  return poly(pickSeg(INVERSE[type], mv).c, mv);
}
