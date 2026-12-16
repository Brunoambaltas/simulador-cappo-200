import { DEFAULT_OUT_VALUE, defaultCappo } from './cappo';
import { C, CAPPO_ID, makeDevice } from './catalog';
import { certificateCoefs, type ProbeKind } from './probe';
import type { Bench, CappoState, Device, DevicePropsMap, DeviceType, Wire } from './types';

export type ScenarioLevel = 'equip' | 'wires' | 'full';

export interface Scenario {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  /** equipamentos necessários (além do CAPPO e de cabos/jumpers) */
  needs: DeviceType[];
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
    needs: [...new Set(devices().map((d) => d.type))],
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

/** Grava no CAPPO (Config › Probe) os coeficientes do certificado do sensor padrão. */
const withProbe = (s: CappoState, idx: 1 | 2 | 3, kind: ProbeKind, tag: string): CappoState => {
  const c = certificateCoefs(kind);
  const probes = s.config.probes.map((p, i) =>
    i === idx - 1 ? { ...p, type: kind, rj: 'INT' as const, tag, A: c.A, B: c.B, C: c.C, R0: c.R0 } : p,
  ) as CappoState['config']['probes'];
  return withIn({ ...s, config: { ...s.config, probes } }, { fn: 'probe', probe: idx });
};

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
      dev('cpModule', 'cp1m', 105, 880, { fs: 20 }),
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
      'Contatos C e NA (contato seco) nos bornes 1 e 2 da SAÍDA.',
      'Entrada › Pressão › CP1. Saída › Switch Teste.',
      'Suba devagar até fechar (≈ 6,0 bar) e desça até abrir (≈ 5,5 bar). Veja a histerese.',
    ],
    () => [
      dev('pump', 'pump1', -320, 240),
      dev('pswitch', 'ps1', 450, 280),
      dev('cpModule', 'cp1m', 105, 880, { fs: 20 }),
    ],
    () => [
      w('pump1:p1', 'ps1:p', 'mangueira'),
      w('pump1:p2', 'cp1m:p', 'mangueira'),
      w('cp1m:plug', C('cp1'), 'plugue'),
      w('ps1:C', C('out1')),
      w('ps1:NA', C('out2')),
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
      dev('cpModule', 'cp1m', 105, 880, { fs: 20 }),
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
                ...s.config.ramp,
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
      dev('smartProbe', 'sp1', 65, -180),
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
  scenario(
    's13',
    '13. Calibrar manômetro com bomba e módulo CP',
    'O manômetro só indica; o padrão é o módulo CP no CAPPO. Compare os dois na mesma linha de pressão.',
    [
      'Mangueiras: bomba saída 1 → manômetro; bomba saída 2 → módulo CP. Plugue do módulo no CP1.',
      'Entrada › Pressão › CP1. Com a bomba aliviada, toque ZERO.',
      'Gere 0, 2,5, 5, 7,5 e 10 bar (subindo e descendo) e anote: padrão (CAPPO) × manômetro.',
      'Erro = manômetro − padrão. Compare com a classe do manômetro (ex.: ±1 % do FE = ±0,1 bar).',
      'Fora da tolerância? Ajuste o zero/span do manômetro e repita.',
    ],
    () => [
      dev('pump', 'pump1', -320, 240, { pressure: 5, target: 5 }),
      dev('gauge', 'pg1', 450, 260),
      dev('cpModule', 'cp1m', 105, 880, { fs: 20 }),
    ],
    () => [
      w('pump1:p1', 'pg1:p', 'mangueira'),
      w('pump1:p2', 'cp1m:p', 'mangueira'),
      w('cp1m:plug', C('cp1'), 'plugue'),
    ],
    (s) => withIn(s, { fn: 'pressure', cp: 'CP1' }),
  ),
  scenario(
    's14',
    '14. Aferir multímetro em tensão (V)',
    'A Saída do CAPPO gera a tensão padrão; o multímetro sob teste mede. Compare em vários pontos.',
    [
      'Multímetro em V: ponta vermelha (V) no borne 2 e preta (COM) no borne 3 da SAÍDA.',
      'Saída › Tensão › 20 V.',
      'Toque na caixa da Saída e digite 1, 5 e 10 V.',
      'Erro = leitura do multímetro − valor gerado. Compare com a especificação do multímetro.',
    ],
    () => [dev('dmm', 'dmm1', 460, 260, { mode: 'V' })],
    () => [w('dmm1:v', C('out2')), w('dmm1:com', C('out3'))],
    (s) => withOut(s, { fn: 'v', vRange: 'V20', value: 5000 }),
  ),
  scenario(
    's15',
    '15. Aferir multímetro em corrente (mA)',
    'A Saída gera 4–20 mA (PASSIVO, 24 V internos) e o multímetro mede EM SÉRIE.',
    [
      'Multímetro em mA: ponta vermelha (mA) no borne 1 e preta (COM) no borne 2 da SAÍDA.',
      'Nunca ligue o multímetro em mA em paralelo com uma fonte: é um curto.',
      'Saída › Corrente › PASSIVO.',
      'Digite 4, 12 e 20 mA e compare com a leitura do multímetro.',
    ],
    () => [dev('dmm', 'dmm1', 460, 260, { mode: 'mA' })],
    () => [w('dmm1:ma', C('out1')), w('dmm1:com', C('out2'))],
    (s) => withOut(s, { fn: 'ma', loop: 'PASSIVO', value: 12 }),
  ),
  scenario(
    's16',
    '16. Conversor I/P com módulo CP de 2 bar',
    'A Saída gera 4–20 mA para o I/P; o módulo CP de 2 bar mede a pressão gerada (0,2–1,0 bar).',
    [
      'I/P + no borne 1 e − no borne 2 da SAÍDA. Saída › Corrente › PASSIVO.',
      'Mangueira: saída de ar do I/P → módulo CP de 2 bar; plugue no CP1.',
      'Entrada › Pressão › CP1 (use psi em Config › Unidade de pressão, se preferir).',
      'Digite 4, 12 e 20 mA: esperado 0,2, 0,6 e 1,0 bar (3, 9 e 15 psi).',
    ],
    () => [dev('ipConv', 'ip1', 450, 260), dev('cpModule', 'cp1m', 105, 880, { fs: 2 })],
    () => [
      w('ip1:+', C('out1')),
      w('ip1:-', C('out2')),
      w('ip1:p', 'cp1m:p', 'mangueira'),
      w('cp1m:plug', C('cp1'), 'plugue'),
    ],
    (s) => withOut(withIn(s, { fn: 'pressure', cp: 'CP1' }), { fn: 'ma', loop: 'PASSIVO', value: 12 }),
  ),
  scenario(
    's17',
    '17. Sensor padrão Pt100 (PROBE 1, 4 fios)',
    'Pt100 padrão com certificado lido pela função Probe: sempre a 4 fios, com os coeficientes A, B, C e R0 digitados.',
    [
      'Vermelhos (lado A) nos bornes 1 e 2; brancos (lado B) nos bornes 3 e 4 da ENTRADA.',
      'Config › Probe › PROBE 1 › TIPO › Pt 100 IEC; TAG; COEF A, B, C e R0 do certificado; TESTE; Sair › SIM.',
      'Entrada › Probe › PROBE 1.',
      'Use o padrão para comparar com outro sensor no mesmo forno (ex.: Saída › Probe AUX).',
    ],
    () => [
      dev('oven', 'oven1', 440, 20, { setpoint: 120, temp: 120 }),
      dev('refProbe', 'std1', 460, 290, {
        kind: 'Pt100',
        coefs: certificateCoefs('Pt100'),
        tag: 'PT-PADR',
      }),
    ],
    () => [w('std1:A1', C('in1')), w('std1:A2', C('in2')), w('std1:B1', C('in3')), w('std1:B2', C('in4'))],
    (s) => withProbe(s, 1, 'Pt100', 'PT-PADR'),
  ),
  scenario(
    's18',
    '18. Termopar padrão tipo S (PROBE 2)',
    'Termopar S com certificado (desvio E = A + B·t + C·t²) lido pela função Probe com RJ INTERNA.',
    [
      '+ (preto, ANSI) no borne 2 e − (vermelho) no borne 3 da ENTRADA.',
      'Config › Probe › PROBE 2 › TIPO › TC S › RJ INTERNA; COEF A, B, C do certificado; Sair › SIM.',
      'Entrada › Probe › PROBE 2.',
      'Para termopar R, faça o mesmo escolhendo TC R (ex.: PROBE 3).',
    ],
    () => [
      dev('oven', 'oven1', 440, 20, { setpoint: 600, temp: 600 }),
      dev('refProbe', 'std1', 460, 290, { kind: 'TC S', coefs: certificateCoefs('TC S'), tag: 'TCS-PADR' }),
    ],
    () => [w('std1:+', C('in2')), w('std1:-', C('in3'))],
    (s) => withProbe(s, 2, 'TC S', 'TCS-PADR'),
  ),
  scenario(
    's19',
    '19. Pt100 a 2 fios (jumper 1-2)',
    'Ligação a 2 fios do manual: sensor entre os bornes 2 e 3, jumper unindo 1 e 2, Entrada em 3 FIOS.',
    [
      'Fio vermelho no borne 2 e fio branco no borne 3 da ENTRADA.',
      'Jumper entre os bornes 1 e 2 da ENTRADA.',
      'Entrada › Termorresistência › Pt100 IEC › 3 FIOS.',
      'A resistência dos cabos soma na leitura: a 2 fios a incerteza é maior.',
    ],
    () => [
      dev('oven', 'oven1', 440, 30, { setpoint: 100, temp: 100 }),
      dev('rtd', 'rtd1', 460, 300, { wires: 2 }),
    ],
    () => [w('rtd1:A1', C('in2')), w('rtd1:B1', C('in3')), w(C('in1'), C('in2'))],
    (s) => withIn(s, { fn: 'rtd', rtdCurve: 'Pt100 IEC', wires: 3 }),
  ),
  scenario(
    's20',
    '20. Pt100 a 3 fios',
    'Ligação a 3 fios: vermelhos nos bornes 1 e 2, branco no borne 3 (compensa o cabo).',
    [
      'Vermelhos (lado A) nos bornes 1 e 2; branco (lado B) no borne 3 da ENTRADA.',
      'Entrada › Termorresistência › Pt100 IEC › 3 FIOS.',
    ],
    () => [
      dev('oven', 'oven1', 440, 30, { setpoint: 100, temp: 100 }),
      dev('rtd', 'rtd1', 460, 300, { wires: 3 }),
    ],
    () => [w('rtd1:A1', C('in1')), w('rtd1:A2', C('in2')), w('rtd1:B1', C('in3'))],
    (s) => withIn(s, { fn: 'rtd', rtdCurve: 'Pt100 IEC', wires: 3 }),
  ),
  scenario(
    's21',
    '21. Verificar a Entrada de resistência com década',
    'A década resistiva é o padrão: confira a leitura de Ω do CAPPO a 4 fios (dois cabos em cada borne da década).',
    [
      'Borne A da década nos bornes 1 e 2 da ENTRADA (dois cabos).',
      'Borne B da década nos bornes 3 e 4 da ENTRADA (dois cabos).',
      'Entrada › Resistência › 0 a 500 Ω › 4 FIOS.',
      'Ajuste 18,52 / 100 / 138,51 / 390,48 Ω (≈ −200, 0, 100 e 850 °C do Pt100) e compare.',
    ],
    () => [dev('decade', 'rd1', 460, 280, { ohms: 100 })],
    () => [w('rd1:a', C('in1')), w('rd1:a', C('in2')), w('rd1:b', C('in3')), w('rd1:b', C('in4'))],
    (s) => withIn(s, { fn: 'ohm', ohmRange: 500, wires: 4 }),
  ),
  scenario(
    's22',
    '22. Testar indicador Pt100 a 3 fios',
    'A Saída simula Pt100 a 2 fios (bornes 3 e 1); os dois fios vermelhos do indicador vão juntos no borne 3.',
    [
      'No indicador escolha Pt100 e 3 fios.',
      'Os dois fios RTD A (vermelhos) no borne 3 da SAÍDA.',
      'O fio RTD B (branco) no borne 1 da SAÍDA.',
      'Saída › Termorresistência › Pt100 IEC; digite 0, 100 e 200 °C e confira o indicador.',
    ],
    () => [dev('indicator', 'ti1', 450, 300, { input: 'Pt100', wires: 3 })],
    () => [w('ti1:i+', C('out3')), w('ti1:ia', C('out3')), w('ti1:i-', C('out1'))],
    (s) => withOut(s, { fn: 'rtd', rtdCurve: 'Pt100 IEC', value: 100 }),
  ),
  scenario(
    's23',
    '23. Calibrar transmissor com Pt100 a 3 fios',
    'A Saída simula Pt100 (bornes 3 e 1) e a Entrada lê o 4–20 mA. Pontos 0/250/500 °C → 4/12/20 mA.',
    [
      'No transmissor escolha Pt100 e 3 fios.',
      'Tx LOOP+ no borne 1 e LOOP− no borne 2 da ENTRADA. Entrada › Corrente › PASSIVO.',
      'Os dois RTD A (vermelhos) do transmissor no borne 3 da SAÍDA; o RTD B (branco) no borne 1.',
      'Saída › Termorresistência › Pt100 IEC. Digite 0, 250 e 500 °C e ajuste ZERO e SPAN.',
    ],
    () => [dev('txTemp', 'tt1', 450, 260, { input: 'Pt100', wires: 3 })],
    () => [
      w('tt1:+', C('in1')),
      w('tt1:-', C('in2')),
      w('tt1:i+', C('out3')),
      w('tt1:ia', C('out3')),
      w('tt1:i-', C('out1')),
    ],
    (s) =>
      withOut(withIn(s, { fn: 'ma', loop: 'PASSIVO' }), { fn: 'rtd', rtdCurve: 'Pt100 IEC', value: 250 }),
  ),
];

export { DEFAULT_OUT_VALUE };
