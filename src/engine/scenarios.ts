import { DEFAULT_OUT_VALUE, defaultCappo } from './cappo';
import { C, CAPPO_ID, makeDevice } from './catalog';
import type { Bench, CappoState, Device, DevicePropsMap, DeviceType, Wire } from './types';

export type ScenarioLevel = 'equip' | 'wires' | 'full';

export interface Scenario {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  build: (level: ScenarioLevel, base: CappoState) => { bench: Bench; cappo: CappoState };
}

export function cappoDevice(): Device {
  return makeDevice('cappo', CAPPO_ID, 0, 0);
}

function dev<K extends DeviceType>(
  type: K,
  id: string,
  x: number,
  y: number,
  props?: Partial<DevicePropsMap[K]>,
): Device {
  const d = makeDevice(type, id, x, y);
  if (props) (d as { props: object }).props = { ...d.props, ...props };
  return d;
}

let wn = 0;
const w = (a: string, b: string, kind: Wire['kind'] = 'cabo'): Wire => ({ id: `sw${++wn}`, a, b, kind });

type Cfg = (s: CappoState) => CappoState;

function scenario(
  id: string,
  title: string,
  summary: string,
  steps: string[],
  devices: () => Device[],
  wires: () => Wire[],
  cfg: Cfg,
  ambient = 23,
): Scenario {
  return {
    id,
    title,
    summary,
    steps,
    build: (level, base) => {
      const bench: Bench = {
        devices: [cappoDevice(), ...devices()],
        wires: level === 'equip' ? [] : wires(),
        ambient,
      };
      // a configuração do usuário (cores, senha, idioma…) é preservada; só funções mudam
      const fresh = defaultCappo();
      let cappo: CappoState = {
        ...fresh,
        config: { ...base.config },
        rt: { ...fresh.rt, battery: base.rt.battery },
      };
      if (level === 'full') {
        cappo = cfg({ ...cappo, rt: { ...cappo.rt, power: 'on' } });
      }
      return { bench, cappo };
    },
  };
}

const withIn = (s: CappoState, p: Partial<CappoState['input']>): CappoState => ({
  ...s,
  input: { ...s.input, ...p },
});
const withOut = (s: CappoState, p: Partial<CappoState['output']>): CappoState => ({
  ...s,
  output: { ...s.output, ...p },
});

export const SCENARIOS: Scenario[] = [
  scenario(
    's1',
    '1. Termopar K no forno',
    'Medir um termopar tipo K com junta de referência interna; depois ver o efeito da Rj Externa.',
    [
      'Ligue o CAPPO no botão ON/OFF e toque na tela.',
      'Entrada › Termopar › K › INTERNA.',
      'Fio amarelo (+) no borne 2 e fio vermelho (−) no borne 3 da ENTRADA (na ANSI o vermelho é o negativo).',
      'Ajuste o setpoint do forno e acompanhe a leitura.',
      'Teste: Config › Junta Refer. › CH1 EXT = 0 °C; depois Entrada › Termopar › K › EXTERNA. A leitura cai ~ a temperatura ambiente.',
    ],
    () => [
      dev('oven', 'oven1', 440, 30, { setpoint: 200, temp: 23 }),
      dev('tc', 'tc1', 470, 300, { tcType: 'K' }),
    ],
    () => [w('tc1:+', C('in2')), w('tc1:-', C('in3'))],
    (s) => withIn(s, { fn: 'tc', tcType: 'K', rj: 'INT' }),
  ),
  scenario(
    's2',
    '2. Pt100 a 4 fios',
    'Medir uma Pt100 ASTM a 4 fios (vermelhos no 1-2, brancos no 3-4).',
    [
      'Entrada › Termorresistência › Pt100 IEC › 4 FIOS (mesma α 0,00385 da ASTM).',
      'Vermelhos (lado A) nos bornes 1 e 2; brancos (lado B) nos bornes 3 e 4 da ENTRADA.',
      'Mude o setpoint do forno e compare com a tolerância do grau A.',
    ],
    () => [
      dev('oven', 'oven1', 440, 30, { setpoint: 100, temp: 23 }),
      dev('rtd', 'rtd1', 460, 300, { wires: 4 }),
    ],
    () => [w('rtd1:A1', C('in1')), w('rtd1:A2', C('in2')), w('rtd1:B1', C('in3')), w('rtd1:B2', C('in4'))],
    (s) => withIn(s, { fn: 'rtd', rtdCurve: 'Pt100 IEC', wires: 4 }),
  ),
  scenario(
    's3',
    '3. Calibrar transmissor de temperatura',
    'A Saída simula TC K e a Entrada lê o 4–20 mA (loop passivo). Pontos 0/250/500 °C → 4/12/20 mA.',
    [
      'Tx LOOP+ no borne 1 e LOOP− no borne 2 da ENTRADA. Entrada › Corrente › PASSIVO (o CAPPO alimenta com 24 V).',
      'Entrada TC+ do transmissor no borne 2 e TC− no borne 3 da SAÍDA. Saída › Termopar › K › INTERNA.',
      'Toque na caixa da Saída e digite 0, 250 e 500 °C. Anote 4, 12 e 20 mA esperados.',
      'Em 0 °C ajuste o ZERO do transmissor; em 500 °C ajuste o SPAN. Repita até ficar dentro de ±0,02 mA.',
    ],
    () => [dev('txTemp', 'tt1', 450, 260)],
    () => [w('tt1:+', C('in1')), w('tt1:-', C('in2')), w('tt1:i+', C('out2')), w('tt1:i-', C('out3'))],
    (s) =>
      withOut(withIn(s, { fn: 'ma', loop: 'PASSIVO' }), { fn: 'tc', tcType: 'K', rj: 'INT', value: 250 }),
  ),
  scenario(
    's4',
    '4. Calibrar transmissor de pressão',
    'Bomba + transmissor 0–10 bar + módulo CP1 como referência na 2ª entrada (Saída › Pressão).',
    [
      'Mangueira: bomba saída 1 → transmissor; bomba saída 2 → módulo CP.',
      'Plugue do módulo no CP1 (embaixo do CAPPO).',
      'Tx LOOP+ no borne 1, LOOP− no borne 2 da ENTRADA; Entrada › Corrente › PASSIVO.',
      'Saída › Pressão › CP1 (vira 2ª entrada). Faça ZERO com a bomba aliviada.',
      'Bombeie 0, 5 e 10 bar e compare: 4, 12 e 20 mA.',
    ],
    () => [
      dev('pump', 'pump1', -320, 240, { pressure: 5, target: 5 }),
      dev('txPress', 'pt1', 440, 250),
      dev('cpModule', 'cp1m', 100, 800, { fs: 20 }),
    ],
    () => [
      w('pump1:p1', 'pt1:p', 'mangueira'),
      w('pump1:p2', 'cp1m:p', 'mangueira'),
      w('cp1m:plug', C('cp1'), 'plugue'),
      w('pt1:+', C('in1')),
      w('pt1:-', C('in2')),
    ],
    (s) => withOut(withIn(s, { fn: 'ma', loop: 'PASSIVO' }), { fn: 'pressure', cp: 'CP1' }),
  ),
  scenario(
    's5',
    '5. Loop ativo com fonte externa',
    'Fonte 24 V externa alimenta o transmissor; o CAPPO só mede (Entrada em mA ATIVO).',
    [
      'Fonte +24V no LOOP+ do transmissor.',
      'LOOP− do transmissor no borne 2 da ENTRADA.',
      'Borne 3 da ENTRADA no 0 V da fonte.',
      'Entrada › Corrente › ATIVO (até 51 mA).',
      'O termopar K no forno alimenta a entrada do transmissor.',
    ],
    () => [
      dev('oven', 'oven1', 760, 20, { setpoint: 250, temp: 250 }),
      dev('tc', 'tc1', 790, 270, { tcType: 'K' }),
      dev('txTemp', 'tt1', 460, 260, { zeroErr: 0, spanErr: 0 }),
      dev('supply24', 'ps1', 470, 40),
    ],
    () => [
      w('ps1:+', 'tt1:+'),
      w('tt1:-', C('in2')),
      w(C('in3'), 'ps1:-'),
      w('tc1:+', 'tt1:i+'),
      w('tc1:-', 'tt1:i-'),
    ],
    (s) => withIn(s, { fn: 'ma', loop: 'ATIVO' }),
  ),
  scenario(
    's6',
    '6. Testar indicador com simulação de Pt100',
    'A Saída simula Pt100 (2 fios, entre 3 e 1) e o indicador deve mostrar a mesma temperatura.',
    [
      'RTD A do indicador no borne 3 da SAÍDA (a excitação entra no 3).',
      'RTD B do indicador no borne 1 da SAÍDA.',
      'Saída › Termorresistência › Pt100 IEC.',
      'Toque na caixa da Saída e digite 0, 100 e 200 °C; confira o indicador.',
    ],
    () => [dev('indicator', 'ti1', 450, 300, { input: 'Pt100' })],
    () => [w('ti1:i+', C('out3')), w('ti1:i-', C('out1'))],
    (s) => withOut(s, { fn: 'rtd', rtdCurve: 'Pt100 IEC', value: 100 }),
  ),
  scenario(
    's7',
    '7. Comandar válvula 4–20 mA',
    'A Saída gera corrente (loop passivo, 24 V internos) para o posicionador.',
    [
      'Válvula+ no borne 1 e Válvula− no borne 2 da SAÍDA.',
      'Saída › Corrente › PASSIVO.',
      'Digite 4, 8, 12, 16 e 20 mA e veja a haste: 0, 25, 50, 75 e 100 %.',
    ],
    () => [dev('valve', 'fv1', 460, 260)],
    () => [w('fv1:+', C('out1')), w('fv1:-', C('out2'))],
    (s) => withOut(s, { fn: 'ma', loop: 'PASSIVO', value: 12 }),
  ),
  scenario(
    's8',
    '8. Pressostato com Switch Teste',
    'A Entrada lê a pressão no CP1 e a Saída detecta o contato; o CAPPO memoriza onde fechou e abriu.',
    [
      'Mangueiras: bomba → pressostato e bomba → módulo CP; plugue do módulo no CP1.',
      'Contatos C e NA nos bornes 2 e 3 da SAÍDA.',
      'Entrada › Pressão › CP1. Saída › Switch Teste.',
      'Suba devagar até fechar (≈ 6,0 bar) e desça até abrir (≈ 5,5 bar). Veja a histerese.',
    ],
    () => [
      dev('pump', 'pump1', -320, 240),
      dev('pswitch', 'ps1', 450, 280),
      dev('cpModule', 'cp1m', 100, 800, { fs: 20 }),
    ],
    () => [
      w('pump1:p1', 'ps1:p', 'mangueira'),
      w('pump1:p2', 'cp1m:p', 'mangueira'),
      w('cp1m:plug', C('cp1'), 'plugue'),
      w('ps1:C', C('out2')),
      w('ps1:NA', C('out3')),
    ],
    (s) => withOut(withIn(s, { fn: 'pressure', cp: 'CP1' }), { fn: 'switch' }),
  ),
  scenario(
    's9',
    '9. Leak Test com vazamento simulado',
    'Pressurize, dispare o Leak Test e veja a diferença entre a pressão inicial e a final.',
    [
      'Mangueira da bomba no módulo CP; plugue no CP1.',
      'Entrada › Leak Test › CP1. Config › Tempo Leak Test (ex.: 30 s).',
      'Bombeie ~10 bar. Marque "simular vazamento" na bomba.',
      'Toque START: o CAPPO conta o tempo e mostra inicial, final e diferença.',
    ],
    () => [
      dev('pump', 'pump1', -320, 240, { pressure: 10, target: 10, leak: true }),
      dev('cpModule', 'cp1m', 100, 800, { fs: 20 }),
    ],
    () => [w('pump1:p1', 'cp1m:p', 'mangueira'), w('cp1m:plug', C('cp1'), 'plugue')],
    (s) => withIn({ ...s, config: { ...s.config, leakTime: 30 } }, { fn: 'leak', cp: 'CP1' }),
  ),
  scenario(
    's10',
    '10. Autoteste (loopback) + Auto-Rampa',
    'A Entrada lê a própria Saída: Saída 2 → Entrada 2 e Saída 3 → Entrada 3. Depois rode a autorampa.',
    [
      'Jumper Saída 2 → Entrada 2 e Saída 3 → Entrada 3.',
      'Entrada › Tensão › 210 mV.',
      'Config › Autorampa: tipo Tensão, 0 a 100 mV, step 20 mV, 2 s por step.',
      'Saída › Autorampa e toque START na tela inicial. Acompanhe as fases.',
    ],
    () => [],
    () => [w(C('out2'), C('in2')), w(C('out3'), C('in3'))],
    (s) =>
      withOut(
        withIn(
          {
            ...s,
            config: {
              ...s.config,
              ramp: {
                type: 'v',
                start: 0,
                end: 100,
                step: 20,
                tUp: 2,
                tDown: 2,
                holdHigh: 3,
                holdLow: 3,
                cycles: 1,
              },
            },
          },
          { fn: 'v', vRange: 'mV210' },
        ),
        { fn: 'autoramp' },
      ),
  ),
  scenario(
    's11',
    '11. Termopar × Smart Probe (Δ e gráfico)',
    'Compare um termopar K com a Smart Probe de referência no mesmo forno.',
    [
      'Termopar K: + (amarelo) no borne 2, − (vermelho) no borne 3 da ENTRADA.',
      'Plugue da Smart Probe no conector do topo.',
      'Entrada › Termopar › K › INTERNA. Saída › Probe Aux (2ª entrada).',
      'Toque Δ para ver CH1 − CH2 e o botão de gráfico para acompanhar a estabilização.',
    ],
    () => [
      dev('oven', 'oven1', 440, 20, { setpoint: 150, temp: 150 }),
      dev('tc', 'tc1', 470, 290, { tcType: 'K' }),
      dev('smartProbe', 'sp1', 120, -190),
    ],
    () => [w('tc1:+', C('in2')), w('tc1:-', C('in3')), w('sp1:plug', C('sp'), 'plugue')],
    (s) => {
      const r = withOut(withIn(s, { fn: 'tc', tcType: 'K', rj: 'INT' }), { fn: 'probeAux', probe: 1 });
      return { ...r, rt: { ...r.rt, delta: true } };
    },
  ),
  scenario(
    's12',
    '12. Vazão por frequência',
    'A turbina gera pulsos proporcionais à vazão; o CAPPO mede a frequência.',
    [
      'PULSO+ no borne 2 e PULSO− no borne 3 da ENTRADA.',
      'Entrada › Frequência (pág. 2).',
      'Mude a vazão: f (Hz) = vazão (m³/h) × 1000 × K / 3600.',
    ],
    () => [dev('turbine', 'ft1', 450, 300, { flow: 36 })],
    () => [w('ft1:+', C('in2')), w('ft1:-', C('in3'))],
    (s) => withIn(s, { fn: 'freq' }),
  ),
];

export { DEFAULT_OUT_VALUE };
