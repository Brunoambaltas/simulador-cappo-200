/**
 * Busca "o que você quer fazer?": o usuário digita em linguagem livre (ex.: "calibrar transmissor
 * pt100 3 fios") e recebe os cenários e equipamentos que combinam, do mais para o menos relevante.
 */
import { SPECS } from './catalog';
import { SCENARIOS, type Scenario } from './scenarios';
import type { DeviceType } from './types';

/** minúsculas, sem acento, junta "3 fios" → "3fios" e "4 a 20"/"4–20" → "4-20" */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/\bi\s*\/\s*p\b/g, 'ip')
    .replace(/\b4\s*(?:-|a|ate)\s*20\b/g, '4-20')
    .replace(/\b([234])\s*fios?\b/g, '$1fios')
    .replace(/[^a-z0-9-]+/g, ' ')
    .trim();
}

const STOP = new Set(
  'a o as os de do da dos das um uma uns umas com sem para pra por no na nos nas em e ou que como quero queria fazer faco eu meu minha me se ser usar usando ter tenho preciso precisa vou quer qual quais onde pelo pela ao aos'.split(
    ' ',
  ),
);

/** grupos de sinônimos (já normalizados): qualquer palavra do grupo acha as outras */
const SYN: string[][] = [
  ['pt100', 'pt-100', 'rtd', 'termorresistencia', 'termoresistencia', 'resistencia'],
  ['termopar', 'tc', 'thermocouple', 'termopares'],
  [
    'calibrar',
    'calibracao',
    'aferir',
    'afericao',
    'verificar',
    'verificacao',
    'testar',
    'teste',
    'conferir',
    'checar',
    'ajustar',
    'ajuste',
  ],
  ['transmissor', 'tx', 'tt', 'transmissores'],
  ['indicador', 'ti', 'display', 'painel'],
  ['pressao', 'bar', 'psi', 'kgf', 'cp', 'modulo'],
  ['corrente', 'ma', 'miliampere', '4-20', 'loop', 'malha'],
  ['tensao', 'volt', 'volts', 'v', 'mv', 'milivolt'],
  ['valvula', 'posicionador', 'atuador'],
  ['vazao', 'frequencia', 'hz', 'pulso', 'pulsos', 'turbina', 'contagem'],
  ['forno', 'bloco', 'banho'],
  ['multimetro', 'dmm', 'multimeter'],
  ['manometro', 'relogio', 'gauge'],
  ['vazamento', 'leak', 'estanqueidade'],
  ['padrao', 'probe', 'referencia', 'certificado'],
  ['smart', 'probe', 'aux'],
  ['fonte', '24v', '24', 'alimentacao', 'ativo'],
  ['simular', 'simulacao', 'gerar', 'saida'],
  ['medir', 'medicao', 'ler', 'leitura', 'entrada'],
  ['decada', 'resistor'],
  ['rampa', 'autorampa', 'auto-rampa', 'loopback', 'autoteste'],
  ['conversor', 'ip'],
];

function expand(word: string): string[] {
  const out = new Set([word]);
  for (const g of SYN) if (g.includes(word)) g.forEach((w) => out.add(w));
  return [...out];
}

export const queryWords = (q: string) =>
  normalize(q)
    .split(' ')
    .filter((w) => w && !STOP.has(w));

/** 2 = a própria palavra (ou início dela); 1 = um sinônimo; 0 = nada */
function matchWord(word: string, docWords: string[]): number {
  const hit = (t: string) =>
    docWords.some((d) => d === t || (t.length >= 3 && d.startsWith(t)) || (d.length >= 4 && t.startsWith(d)));
  if (hit(word)) return 2;
  return expand(word).some(hit) ? 1 : 0;
}

/** verbos de ação: contam para cenários, não para escolher equipamentos */
const VERBS = new Set(
  [...SYN.filter((g) => g.includes('calibrar') || g.includes('simular') || g.includes('medir'))].flat(),
);

export interface Hit<T> {
  item: T;
  score: number;
  /** todas as palavras da busca foram encontradas */
  all: boolean;
}

function rank<T>(words: string[], items: T[], fields: (t: T) => { title: string; body: string }): Hit<T>[] {
  if (!words.length) return [];
  const hits: Hit<T>[] = [];
  for (const item of items) {
    const f = fields(item);
    const tw = normalize(f.title).split(' ');
    const bw = normalize(`${f.title} ${f.body}`).split(' ');
    let score = 0;
    let n = 0;
    for (const w of words) {
      const t = matchWord(w, tw);
      const b = t ? 0 : matchWord(w, bw);
      if (t) ((score += t === 2 ? 6 : 3), n++);
      else if (b) ((score += b === 2 ? 2 : 1), n++);
    }
    if (n) hits.push({ item, score: score + (n === words.length ? 100 : 0), all: n === words.length });
  }
  return hits.sort((a, b) => b.score - a.score);
}

const scenText = (sc: Scenario) => ({
  title: sc.title,
  body: [sc.summary, ...sc.steps, ...sc.needs.map((t) => `${SPECS[t].name} ${SPECS[t].short}`)].join(' '),
});

export function searchScenarios(q: string): Hit<Scenario>[] {
  const hits = rank(queryWords(q), SCENARIOS, scenText);
  // se algum cenário tem todas as palavras, mostra só esses
  return hits.some((h) => h.all) ? hits.filter((h) => h.all) : hits.slice(0, 6);
}

export function searchDevices(q: string): Hit<DeviceType>[] {
  const types = (Object.keys(SPECS) as DeviceType[]).filter((t) => t !== 'cappo');
  const words = queryWords(q).filter((w) => !VERBS.has(w));
  const hits = rank(words, types, (t) => ({
    title: `${SPECS[t].name} ${SPECS[t].short}`,
    body: SPECS[t].description,
  }));
  return hits.some((h) => h.all) ? hits.filter((h) => h.all) : hits.slice(0, 4);
}
