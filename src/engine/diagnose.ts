/**
 * Diagnóstico puro: recebe o estado (bancada + CAPPO + avaliação) e devolve a lista
 * de itens para o Assistente de ligação. Textos curtos, em linguagem de técnico de
 * campo, sempre dizendo qual borne usar.
 */
import { C, CAPPO_ID, specOf, splitRef } from './catalog';
import { effectiveOutput, outLoop, pressModule, V_RANGES } from './cappo';
import type { Evaluation } from './evaluate';
import { formatValue } from './format';
import { type ProbeKind, sameCoefs } from './probe';
import { negNote, TC_COLORS } from './thermocouple';
import type { Bench, CappoState, Device, DeviceOf, Diagnostic, Nivel, Terminal, TerminalRef } from './types';

const ORDER: Record<Nivel, number> = { erro: 0, aviso: 1, info: 2, ok: 3 };

type Side = string[]; // ex.: ['in2', 'out3']

function mk(
  id: string,
  nivel: Nivel,
  titulo: string,
  explicacao: string,
  comoCorrigir: string,
  bornesCorretos: TerminalRef[] = [],
  bornesEnvolvidos: TerminalRef[] = [],
): Diagnostic {
  return { id, nivel, titulo, explicacao, comoCorrigir, bornesCorretos, bornesEnvolvidos };
}

const B = (s: string) => {
  const m = /^(in|out)(\d)$/.exec(s);
  if (!m) return s.toUpperCase();
  return `borne ${m[2]} da ${m[1] === 'in' ? 'ENTRADA' : 'SAÍDA'}`;
};

/** Resultado da checagem de compatibilidade ao criar uma ligação (regra 15). */
export function checkConnection(
  a: Terminal,
  b: Terminal,
  bench: Bench,
  taken: (ref: TerminalRef) => boolean,
): Diagnostic | null {
  const name = (t: Terminal) => {
    const d = bench.devices.find((x) => x.id === t.deviceId);
    return d ? `${specOf(d.type).short} · ${t.label}` : t.label;
  };
  const where: Record<string, string> = {
    plugCP: 'no conector CP1 ou CP2, na parte de baixo do CAPPO',
    plugSmartProbe: 'no conector da Smart Probe, no topo do CAPPO',
    plugUSB: 'na entrada USB-B, na lateral do CAPPO',
    pneumatico: 'numa tomada de pressão (bomba, módulo CP, transmissor ou pressostato)',
    eletrico: 'num borne elétrico',
  };
  const fix = (t: Terminal) => where[t.kind];
  if (a.ref === b.ref) return null;
  if (a.kind !== b.kind) {
    const pl = [a, b].find((t) => t.kind.startsWith('plug'));
    const hose = [a, b].find((t) => t.kind === 'pneumatico');
    const titulo = hose
      ? 'Mangueira em borne elétrico'
      : pl
        ? 'Plugue no lugar errado'
        : 'Ligação incompatível';
    const sujeito = hose ?? pl ?? a;
    return mk(
      'conn',
      'erro',
      titulo,
      `${name(a)} e ${name(b)} não são do mesmo tipo de ligação.`,
      `${name(sujeito)} vai ${fix(sujeito)}.`,
      [],
      [a.ref, b.ref],
    );
  }
  if (a.kind.startsWith('plug')) {
    const capp = [a, b].filter((t) => t.deviceId === CAPPO_ID);
    if (capp.length !== 1)
      return mk(
        'conn',
        'erro',
        'Plugue no lugar errado',
        'Plugue de acessório só encaixa no conector do CAPPO.',
        `Ligue ${fix(a)}.`,
        [],
        [a.ref, b.ref],
      );
    if (taken(a.ref) || taken(b.ref))
      return mk(
        'conn',
        'erro',
        'Conector ocupado',
        'Já existe um plugue encaixado aqui.',
        'Remova o plugue atual antes (toque no cabo e "Remover cabo").',
        [],
        [a.ref, b.ref],
      );
  }
  if (a.kind === 'eletrico' && a.deviceId === CAPPO_ID && b.deviceId === CAPPO_ID) {
    const [x, y] = [splitRef(a.ref)[1], splitRef(b.ref)[1]];
    if (x === y) return null;
  }
  return null;
}

export function diagnose(bench: Bench, s: CappoState, ev: Evaluation): Diagnostic[] {
  const out: Diagnostic[] = [];
  const { nets } = ev;
  const N = nets.elec;
  const on = s.rt.power === 'on';
  const inp = s.input;
  const o = s.output;
  // Escala X e autorampa usam o loop escolhido na Config (manual 6.4 e 6.5)
  const inLp = inp.fn === 'escalaX' ? s.config.escalaX.loop : inp.loop;
  const oLp = outLoop(s);
  const eo = effectiveOutput(s);
  const cap = (ref: TerminalRef): Side =>
    nets
      .members(ref)
      .filter((r) => r.startsWith(`${CAPPO_ID}:`))
      .map((r) => splitRef(r)[1]);
  const has = (side: Side, ...t: string[]) => t.some((x) => side.includes(x));
  const outs = (side: Side) => side.filter((x) => x.startsWith('out'));
  const ins = (side: Side) => side.filter((x) => x.startsWith('in'));
  const devOfNet = (ref: TerminalRef, type: Device['type']) =>
    nets.members(ref).some((r) => nets.devices.get(splitRef(r)[0])?.type === type);
  const anyWire = bench.wires.length > 0;
  /** o equipamento ainda tem borne elétrico sem fio (ligação em andamento) */
  const hasFree = (devId: string) =>
    [...nets.terminals.values()].some(
      (t) =>
        t.deviceId === devId &&
        t.kind === 'eletrico' &&
        !bench.wires.some((w) => w.a === t.ref || w.b === t.ref),
    );
  const devs = <K extends Device['type']>(t: K) =>
    bench.devices.filter((d): d is DeviceOf<K> => d.type === t);
  const unit = s.config.tempUnit;

  if (!on && anyWire)
    out.push(
      mk(
        'power',
        'info',
        'CAPPO desligado',
        'As leituras só aparecem com o instrumento ligado.',
        'Pressione o botão ON/OFF verde do CAPPO.',
      ),
    );
  if (s.rt.battery <= 3.2)
    out.push(
      mk(
        'bat',
        'aviso',
        'Bateria baixa',
        `Bateria em ${s.rt.battery.toFixed(2)} V; o LED pisca.`,
        'Ligue o carregador 9 V na entrada USB-B da lateral.',
        [C('usb')],
      ),
    );

  /* ── Termopares ── */
  for (const d of devs('tc')) {
    const p = `${d.id}:+`;
    const n = `${d.id}:-`;
    const P = cap(p);
    const M = cap(n);
    const col = TC_COLORS[d.props.tcType];
    const tag = `Termopar ${d.props.tcType}`;
    const envol = [p, n, ...[...P, ...M].map(C)];
    if (N(p) === N(n)) {
      out.push(
        mk(
          `${d.id}-short`,
          'erro',
          `${tag} em curto`,
          'Os dois fios do termopar estão no mesmo nó: a FEM vai a zero.',
          `Separe: + (${col.name}) no borne 2 e − (${col.negName}) no borne 3 da ENTRADA.`,
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (outs(P).length || outs(M).length) {
      out.push(
        mk(
          `${d.id}-out`,
          'erro',
          'Termopar ligado na SAÍDA',
          'Sensor deve ir na ENTRADA. A SAÍDA gera sinal, não mede.',
          `Passe o + (${col.name}) para o borne 2 e o − (${col.negName}) para o borne 3 da ENTRADA.`,
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (!P.length && !M.length) continue; // ligado em transmissor/indicador ou solto
    if (has(P, 'in3') && has(M, 'in2')) {
      out.push(
        mk(
          `${d.id}-inv`,
          'erro',
          'Termopar invertido',
          `O + está no borne 3 e o − no borne 2. ${negNote()}`,
          `${col.negName[0].toUpperCase() + col.negName.slice(1)} (−) no borne 3; ${col.name} (+) no borne 2 da ENTRADA.`,
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (has(M, 'in1', 'in4')) {
      out.push(
        mk(
          `${d.id}-neg`,
          'erro',
          'Negativo do termopar no borne errado',
          `O fio ${col.negName} (−) está no ${B(M.find((x) => x === 'in1' || x === 'in4')!)}. ${negNote()}`,
          `Ligue o − (${col.negName}) no borne 3 da ENTRADA.`,
          [C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (has(P, 'in1', 'in4')) {
      out.push(
        mk(
          `${d.id}-pos`,
          'erro',
          'Positivo do termopar no borne errado',
          `O fio ${col.name} (+) está no ${B(P.find((x) => x === 'in1' || x === 'in4')!)}.`,
          `Ligue o + (${col.name}) no borne 2 da ENTRADA.`,
          [C('in2')],
          envol,
        ),
      );
      continue;
    }
    if (!(has(P, 'in2') && has(M, 'in3'))) {
      out.push(
        mk(
          `${d.id}-half`,
          'info',
          `${tag}: falta um fio`,
          'Só um dos fios está no CAPPO.',
          `+ (${col.name}) no borne 2 e − (${col.negName}) no borne 3 da ENTRADA.`,
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (!on) continue;
    if (inp.fn === 'probe' && s.config.probes[inp.probe - 1].type === `TC ${d.props.tcType}`) {
      if (ev.ch1.status === 'ok')
        out.push(
          mk(
            `${d.id}-probe`,
            'ok',
            `${tag} lido como PROBE ${inp.probe}`,
            `Lendo ${formatValue(ev.ch1.value, 0.01)} ${unit}. Para usar como padrão, digite os coeficientes do certificado em Config › Probe.`,
            '',
          ),
        );
      continue;
    }
    if (inp.fn !== 'tc') {
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Entrada não está em Termopar',
          `O ${tag} está ligado, mas a Entrada está em "${inp.fn ?? 'sem função'}".`,
          `Toque em Entrada › Termopar › tipo ${d.props.tcType}.`,
          [],
          envol,
        ),
      );
      continue;
    }
    if (inp.tcType !== d.props.tcType) {
      out.push(
        mk(
          `${d.id}-type`,
          'erro',
          'Tipo do termopar diferente do configurado',
          `Sensor tipo ${d.props.tcType}, CAPPO configurado em ${inp.tcType}. A leitura sai errada.`,
          `Entrada › Termopar › escolha ${d.props.tcType}.`,
          [],
          envol,
        ),
      );
      continue;
    }
    if (inp.rj === 'EXT') {
      const diff = s.config.rjExt.ch1 - bench.ambient;
      out.push(
        mk(
          `${d.id}-rj`,
          Math.abs(diff) > 0.5 ? 'aviso' : 'info',
          'Rj Externa com termopar real',
          `A junta fria está nos bornes do CAPPO, a ${bench.ambient.toFixed(1)} °C, mas a Rj Externa vale ${s.config.rjExt.ch1.toFixed(1)} °C (diferença ${diff.toFixed(1)} °C). A leitura desloca ~ essa diferença.`,
          'Use Rj INTERNA com termopar ligado direto no CAPPO, ou ajuste Config › Junta Refer. › CH1 EXT para a temperatura real da junta.',
        ),
      );
      continue;
    }
    if (ev.ch1.status === 'ok')
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          `${tag} ligado corretamente`,
          `Lendo ${formatValue(ev.ch1.value, 0.1)} ${unit} com Rj INTERNA.`,
          '',
        ),
      );
  }

  /* ── RTD ── */
  for (const d of devs('rtd')) {
    const A = cap(`${d.id}:A1`);
    const Bs = cap(`${d.id}:B1`);
    const tag = `${d.props.element} ${d.props.wires} fios`;
    const envol = [`${d.id}:A1`, `${d.id}:B1`, ...[...A, ...Bs].map(C)];
    if (!A.length && !Bs.length) continue;
    if (N(`${d.id}:A1`) === N(`${d.id}:B1`)) {
      out.push(
        mk(
          `${d.id}-short`,
          'erro',
          'RTD em curto',
          'Lado A (vermelho) e lado B (branco) estão no mesmo nó.',
          'Vermelhos nos bornes 1-2 e brancos nos bornes 3-4 da ENTRADA.',
          [C('in1'), C('in2'), C('in3'), C('in4')],
          envol,
        ),
      );
      continue;
    }
    if (outs(A).length || outs(Bs).length) {
      out.push(
        mk(
          `${d.id}-out`,
          'erro',
          'RTD ligada na SAÍDA',
          'Sensor deve ir na ENTRADA. A SAÍDA só simula RTD.',
          'Vermelhos nos bornes 1-2, brancos no 3 (3 fios) ou 3-4 (4 fios) da ENTRADA.',
          [C('in1'), C('in2'), C('in3'), C('in4')],
          envol,
        ),
      );
      continue;
    }
    if (!A.length || !Bs.length) {
      out.push(
        mk(
          `${d.id}-half`,
          'info',
          `${tag}: faltam fios`,
          A.length ? 'Falta ligar o lado B (branco).' : 'Falta ligar o lado A (vermelho).',
          d.props.wires === 2
            ? 'Vermelho no borne 2, branco no borne 3 e jumper 1-2 (Entrada em 3 FIOS).'
            : d.props.wires === 3
              ? 'Vermelhos nos bornes 1 e 2; branco no borne 3 da ENTRADA.'
              : 'Vermelhos nos bornes 1 e 2; brancos nos bornes 3 e 4 da ENTRADA.',
          [C('in1'), C('in2'), C('in3'), C('in4')],
          envol,
        ),
      );
      continue;
    }
    const pair12 = (x: Side) => has(x, 'in1', 'in2');
    const pair34 = (x: Side) => has(x, 'in3', 'in4');
    if ((pair12(A) && pair12(Bs)) || (pair34(A) && pair34(Bs))) {
      out.push(
        mk(
          `${d.id}-pair`,
          'erro',
          'Vermelho e branco no mesmo par de bornes',
          'Os bornes 1-2 são de um lado da RTD e os 3-4 do outro.',
          'Vermelhos (lado A) nos bornes 1-2; brancos (lado B) nos bornes 3-4.',
          [C('in1'), C('in2'), C('in3'), C('in4')],
          envol,
        ),
      );
      continue;
    }
    if (d.props.wires === 2 && pair12(A) !== (has(A, 'in1') && has(A, 'in2'))) {
      out.push(
        mk(
          `${d.id}-2w`,
          'aviso',
          'RTD a 2 fios: falta o jumper 1-2',
          'Pelo manual, a 2 fios o sensor fica entre os bornes 2 e 3 e os bornes 1 e 2 são unidos por um jumper.',
          'Vermelho no borne 2, branco no borne 3, jumper entre os bornes 1 e 2; Entrada › Termorresistência › 3 FIOS. A resistência dos cabos entra na leitura.',
          [C('in1'), C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (!on) continue;
    if (
      inp.fn === 'probe' &&
      s.config.probes[inp.probe - 1].type === 'Pt100' &&
      d.props.element === 'Pt100'
    ) {
      if (d.props.wires !== 4 || (!has(Bs, 'in4') && !has(A, 'in4')))
        out.push(
          mk(
            `${d.id}-probe4w`,
            'erro',
            'Probe Pt100 é sempre a 4 fios',
            'Na função Probe o CAPPO lê o Pt100 só a 4 fios (manual, item 7.8).',
            'Vermelhos nos bornes 1 e 2; brancos nos bornes 3 e 4 da ENTRADA.',
            [C('in1'), C('in2'), C('in3'), C('in4')],
            envol,
          ),
        );
      else if (ev.ch1.status === 'ok')
        out.push(
          mk(
            `${d.id}-probe`,
            'ok',
            `Pt100 lido como PROBE ${inp.probe}`,
            `Lendo ${formatValue(ev.ch1.value, 0.001)} ${unit} com os coeficientes do Probe ${inp.probe}.`,
            '',
          ),
        );
      continue;
    }
    if (inp.fn !== 'rtd' && inp.fn !== 'ohm') {
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Entrada não está em Termorresistência',
          `A ${tag} está ligada, mas a Entrada está em "${inp.fn ?? 'sem função'}".`,
          'Toque em Entrada › Termorresistência › Pt100 IEC.',
          [],
          envol,
        ),
      );
      continue;
    }
    if (inp.wires === 4 && !(has(Bs, 'in4') || has(A, 'in4'))) {
      out.push(
        mk(
          `${d.id}-4w`,
          d.props.wires === 4 && hasFree(d.id) ? 'info' : 'erro',
          'Modo 4 fios sem o 4º fio',
          'O CAPPO está em 4 fios, mas o borne 4 está vazio.',
          d.props.wires === 3
            ? 'Mude a Entrada para 3 FIOS, ou use RTD a 4 fios.'
            : 'Ligue o segundo fio branco no borne 4 da ENTRADA.',
          [C('in4')],
          envol,
        ),
      );
      continue;
    }
    if (inp.wires === 3 && !has(A, 'in1') && !has(Bs, 'in1')) {
      out.push(
        mk(
          `${d.id}-3w`,
          hasFree(d.id) || d.props.wires === 2 ? 'info' : 'erro',
          'Falta o borne 1 (3 fios)',
          'A 3 fios os dois vermelhos vão nos bornes 1 e 2.',
          'Ligue o outro fio vermelho no borne 1 da ENTRADA.',
          [C('in1')],
          envol,
        ),
      );
      continue;
    }
    if (inp.fn === 'rtd') {
      const want = d.props.element === 'Pt100' ? 'Pt100' : 'Pt1000';
      if (!inp.rtdCurve.startsWith(want + ' ')) {
        out.push(
          mk(
            `${d.id}-elem`,
            'erro',
            `${d.props.element} × ${inp.rtdCurve}`,
            `O sensor é ${d.props.element} e o CAPPO está em ${inp.rtdCurve}.`,
            `Entrada › Termorresistência › ${want} IEC.`,
            [],
            envol,
          ),
        );
        continue;
      }
      if (inp.rtdCurve !== 'Pt100 IEC' && inp.rtdCurve !== 'Pt1000 IEC') {
        out.push(
          mk(
            `${d.id}-curve`,
            'aviso',
            'Curva diferente da ASTM',
            `Sensor ASTM E1137 (α 0,00385) lido com a curva ${inp.rtdCurve}.`,
            'No CAPPO use a curva Pt100 IEC (mesma α).',
            [],
            envol,
          ),
        );
        continue;
      }
    }
    if (ev.ch1.status === 'ok')
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          `${tag} ligada corretamente`,
          `Lendo ${formatValue(ev.ch1.value, 0.01)} ${ev.ch1.unit}. No CAPPO use a curva Pt100 IEC (mesma α).`,
          '',
        ),
      );
  }

  /* ── Sensor padrão (Probe 1/2/3) ── */
  for (const d of devs('refProbe')) {
    const kind = d.props.kind;
    const pt = kind === 'Pt100';
    const a = pt ? `${d.id}:A1` : `${d.id}:+`;
    const b = pt ? `${d.id}:B1` : `${d.id}:-`;
    const A = cap(a);
    const Bs = cap(b);
    const tag = pt ? 'Sensor padrão Pt100' : `Sensor padrão termopar ${kind.slice(3)}`;
    const refs = pt ? [`${d.id}:A1`, `${d.id}:A2`, `${d.id}:B1`, `${d.id}:B2`] : [a, b];
    const envol = [...refs, ...[...A, ...Bs].map(C)];
    const certo = pt ? [C('in1'), C('in2'), C('in3'), C('in4')] : [C('in2'), C('in3')];
    const como = pt
      ? 'Probe Pt100 é sempre a 4 fios: vermelhos (lado A) nos bornes 1 e 2; brancos (lado B) nos bornes 3 e 4 da ENTRADA.'
      : '+ (preto, ANSI R/S) no borne 2 e − (vermelho) no borne 3 da ENTRADA.';
    if (!A.length && !Bs.length) continue;
    if (N(a) === N(b)) {
      out.push(
        mk(
          `${d.id}-short`,
          'erro',
          `${tag} em curto`,
          'Os dois lados do sensor estão no mesmo nó.',
          como,
          certo,
          envol,
        ),
      );
      continue;
    }
    if (outs(A).length || outs(Bs).length) {
      out.push(
        mk(
          `${d.id}-out`,
          'erro',
          'Sensor padrão ligado na SAÍDA',
          'O sensor padrão (Probe 1/2/3) é lido pelos bornes da ENTRADA.',
          como,
          certo,
          envol,
        ),
      );
      continue;
    }
    if (pt) {
      const ok4 =
        (has(A, 'in1') && has(A, 'in2') && has(Bs, 'in3') && has(Bs, 'in4')) ||
        (has(Bs, 'in1') && has(Bs, 'in2') && has(A, 'in3') && has(A, 'in4'));
      if (!ok4) {
        const onlyIn = (x: Side, ok: string[]) => x.every((y) => ok.includes(y));
        const partialOk =
          hasFree(d.id) &&
          ((onlyIn(A, ['in1', 'in2']) && onlyIn(Bs, ['in3', 'in4'])) ||
            (onlyIn(A, ['in3', 'in4']) && onlyIn(Bs, ['in1', 'in2'])));
        out.push(
          mk(
            `${d.id}-4w`,
            A.length && Bs.length && !partialOk ? 'erro' : 'info',
            A.length && Bs.length ? 'Probe Pt100 fora da ligação a 4 fios' : `${tag}: faltam fios`,
            'Manual, item 7.8: “a ligação do Probe Pt100 é feita sempre a 4 fios”.',
            como,
            certo,
            envol,
          ),
        );
        continue;
      }
    } else {
      if (has(A, 'in3') && has(Bs, 'in2')) {
        out.push(
          mk(
            `${d.id}-inv`,
            'erro',
            'Termopar padrão invertido',
            'O + está no borne 3 e o − no borne 2.',
            como,
            certo,
            envol,
          ),
        );
        continue;
      }
      if (!(has(A, 'in2') && has(Bs, 'in3'))) {
        out.push(
          mk(
            `${d.id}-bad`,
            A.length && Bs.length ? 'erro' : 'info',
            A.length && Bs.length ? 'Termopar padrão no borne errado' : `${tag}: falta um fio`,
            'O termopar do Probe é lido entre os bornes 2 (+) e 3 (−) da ENTRADA.',
            como,
            certo,
            envol,
          ),
        );
        continue;
      }
    }
    if (!on) continue;
    const idxOf = (k: ProbeKind) => s.config.probes.findIndex((p) => p.type === k) + 1;
    if (inp.fn !== 'probe') {
      const n = idxOf(kind) || 1;
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Entrada não está em Probe',
          `O ${tag} está ligado, mas a Entrada está em "${inp.fn ?? 'sem função'}".`,
          `Toque em Entrada › Probe › PROBE ${n}${idxOf(kind) ? '' : ` e, em Config › Probe › PROBE ${n}, escolha o tipo ${kind === 'Pt100' ? 'Pt 100 IEC' : kind}`}.`,
          [],
          envol,
        ),
      );
      continue;
    }
    const cfg = s.config.probes[inp.probe - 1];
    if (cfg.type !== kind) {
      const n = idxOf(kind);
      out.push(
        mk(
          `${d.id}-type`,
          'erro',
          `PROBE ${inp.probe} configurado como ${cfg.type === 'Pt100' ? 'Pt 100 IEC' : cfg.type}`,
          `O sensor ligado é ${kind === 'Pt100' ? 'Pt 100 IEC' : kind}. A leitura sai errada.`,
          n
            ? `Entrada › Probe › PROBE ${n} (já configurado como ${kind}).`
            : `Config › Probe › PROBE ${inp.probe} › TIPO › ${kind === 'Pt100' ? 'Pt 100 IEC' : kind}.`,
          [],
          envol,
        ),
      );
      continue;
    }
    const cert = d.props.coefs;
    const typed = { A: cfg.A, B: cfg.B, C: cfg.C, R0: cfg.R0 };
    if (!sameCoefs(cert, typed, kind)) {
      const T = ev.sensorTemp(d.id);
      const err = Number.isFinite(ev.ch1.base) ? ev.ch1.base - T : NaN;
      out.push(
        mk(
          `${d.id}-coef`,
          'aviso',
          `Coeficientes do PROBE ${inp.probe} ≠ certificado`,
          `O CAPPO calcula a temperatura com os coeficientes digitados; os do certificado do sensor (${d.props.tag}) são outros.${Number.isFinite(err) ? ` Erro de ${formatValue(err, 0.001)} °C neste ponto.` : ''}`,
          `Config › Probe › PROBE ${inp.probe} › COEF: A = ${cert.A.toExponential(4)}, B = ${cert.B.toExponential(4)}, C = ${cert.C.toExponential(4)}${pt ? `, R0 = ${cert.R0.toFixed(3)} Ω` : ''}.`,
          [],
          envol,
        ),
      );
      continue;
    }
    if (!pt && cfg.rj === 'EXT') {
      const diff = s.config.rjExt.ch1 - bench.ambient;
      if (Math.abs(diff) > 0.5) {
        out.push(
          mk(
            `${d.id}-rj`,
            'aviso',
            'RJ EXTERNA com termopar nos bornes',
            `A junta fria está nos bornes do CAPPO, a ${bench.ambient.toFixed(1)} °C, mas a RJ Externa vale ${s.config.rjExt.ch1.toFixed(1)} °C.`,
            `Config › Probe › PROBE ${inp.probe} › TIPO › ${kind} › RJ INTERNA.`,
          ),
        );
        continue;
      }
    }
    if (ev.ch1.status === 'ok')
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          `${tag} ligado corretamente (PROBE ${inp.probe})`,
          `Lendo ${formatValue(ev.ch1.value, ev.ch1.res)} ${unit} com os coeficientes do certificado ${d.props.tag}.`,
          '',
        ),
      );
  }

  /* ── Loops 4–20 mA (transmissores) na ENTRADA ── */
  const loopDevs = [...devs('txTemp'), ...devs('txPress')];
  for (const d of loopDevs) {
    const p = `${d.id}:+`;
    const n = `${d.id}:-`;
    const P = cap(p);
    const M = cap(n);
    const tag = d.type === 'txTemp' ? 'Transmissor de temperatura' : 'Transmissor de pressão';
    const envol = [p, n, ...[...P, ...M].map(C)];
    const tr = ev.tx[d.id];
    if (P.length || M.length) {
      if (outs(P).length || outs(M).length) {
        out.push(
          mk(
            `${d.id}-out`,
            'erro',
            'Loop do transmissor ligado na SAÍDA',
            'O sinal 4–20 mA do transmissor se mede na ENTRADA.',
            'Passivo: Tx+ no borne 1 e Tx− no borne 2 da ENTRADA.',
            [C('in1'), C('in2')],
            envol,
          ),
        );
        continue;
      }
      if (has(P, 'in2') && has(M, 'in1')) {
        out.push(
          mk(
            `${d.id}-inv`,
            'erro',
            'Loop 4–20 mA invertido',
            'Tx+ está no borne 2 e Tx− no borne 1. O transmissor bloqueia a corrente.',
            'Tx+ no borne 1 e Tx− no borne 2 da ENTRADA.',
            [C('in1'), C('in2')],
            envol,
          ),
        );
        continue;
      }
      if (has(M, 'in3', 'in4')) {
        out.push(
          mk(
            `${d.id}-neg`,
            'erro',
            '− do transmissor no borne errado',
            `Tx− está no ${B(M.find((x) => x === 'in3' || x === 'in4')!)}.`,
            'Ligue o Tx− no borne 2 da ENTRADA.',
            [C('in2')],
            envol,
          ),
        );
        continue;
      }
      if (has(P, 'in2', 'in3', 'in4')) {
        out.push(
          mk(
            `${d.id}-pos`,
            'erro',
            '+ do transmissor no borne errado',
            `Tx+ está no ${B(P.find((x) => x !== 'in1')!)}.`,
            'Passivo: Tx+ no borne 1. Ativo: Tx+ no + da fonte externa.',
            [C('in1')],
            envol,
          ),
        );
        continue;
      }
      const passive = has(P, 'in1') && has(M, 'in2');
      const active = devOfNet(p, 'supply24') && has(M, 'in2');
      if (on && passive && (inp.fn === 'ma' || inp.fn === 'escalaX') && inLp === 'ATIVO') {
        out.push(
          mk(
            `${d.id}-modeA`,
            'erro',
            'Loop passivo com a Entrada em ATIVO',
            'Ligado como loop passivo (Tx+ no 1), mas a Entrada não fornece os 24 V em ATIVO.',
            'Entrada › Corrente › PASSIVO.',
            [],
            envol,
          ),
        );
        continue;
      }
      if (active) {
        const supply = devs('supply24').find((sp) => nets.members(`${sp.id}:+`).includes(p));
        const minusOk = supply && has(cap(`${supply.id}:-`), 'in3');
        if (!minusOk) {
          const freeMinus =
            supply && !bench.wires.some((w) => w.a === `${supply.id}:-` || w.b === `${supply.id}:-`);
          out.push(
            mk(
              `${d.id}-act3`,
              freeMinus ? 'info' : 'erro',
              'Loop ativo incompleto',
              'No loop ativo a corrente volta pela fonte: falta o borne 3 na Fonte−.',
              'Ligue o borne 3 da ENTRADA no 0 V (−) da fonte.',
              [C('in3')],
              envol,
            ),
          );
          continue;
        }
        if (on && (inp.fn === 'ma' || inp.fn === 'escalaX') && inLp === 'PASSIVO') {
          out.push(
            mk(
              `${d.id}-modeP`,
              'erro',
              'Loop ativo com a Entrada em PASSIVO',
              'A fonte externa já alimenta a malha; a Entrada deve estar em ATIVO.',
              'Entrada › Corrente › ATIVO.',
              [],
              envol,
            ),
          );
          continue;
        }
      }
      if (on && passive && inp.fn !== 'ma' && inp.fn !== 'escalaX') {
        out.push(
          mk(
            `${d.id}-cfg`,
            'aviso',
            'Entrada não está em Corrente',
            'O loop do transmissor está ligado na ENTRADA.',
            'Entrada › Corrente › PASSIVO.',
            [],
            envol,
          ),
        );
        continue;
      }
      if (on && tr && !tr.powered && (passive || active)) {
        out.push(
          mk(
            `${d.id}-pwr`,
            'aviso',
            `${tag} sem alimentação`,
            'A malha não fornece tensão suficiente ao transmissor.',
            'Loop passivo: Entrada em Corrente PASSIVO. Loop ativo: fonte 24 V ligada.',
            [],
            envol,
          ),
        );
        continue;
      }
    }
    if (tr?.powered && tr.short)
      out.push(
        mk(
          `${d.id}-short`,
          'aviso',
          'Sensor do transmissor em curto',
          'Os lados A e B do Pt100 estão no mesmo ponto: o transmissor vai para 3,6 mA (falha de sensor).',
          'RTD A (vermelho) no borne 3 e RTD B (branco) no borne 1 da SAÍDA.',
          [C('out3'), C('out1')],
          [`${d.id}:i+`, `${d.id}:i-`],
        ),
      );
    if (tr?.powered && tr.burnout)
      out.push(
        mk(
          `${d.id}-burn`,
          'aviso',
          'Transmissor em burnout',
          'Sem sensor na entrada: o transmissor vai para 21 mA (burnout).',
          d.props && d.type === 'txTemp'
            ? d.props.input === 'TC'
              ? 'Simule TC na SAÍDA: entrada + no borne 2 e − no borne 3 da SAÍDA.'
              : 'Simule RTD na SAÍDA: RTD A no borne 3 e RTD B no borne 1 da SAÍDA.'
            : '',
          d.type === 'txTemp'
            ? d.props.input === 'TC'
              ? [C('out2'), C('out3')]
              : [C('out3'), C('out1')]
            : [],
          [`${d.id}:i+`, `${d.id}:i-`],
        ),
      );
    else if (tr?.powered && tr.overRange)
      out.push(
        mk(
          `${d.id}-range`,
          'aviso',
          `${tag} fora da faixa`,
          `O valor medido está fora da faixa ${d.props.lo}–${d.props.hi}; saída saturada.`,
          'Ajuste o valor simulado para dentro da faixa do transmissor.',
        ),
      );
    else if (tr?.powered && (P.length || M.length) && ev.ch1.status === 'ok')
      out.push(mk(`${d.id}-ok`, 'ok', `${tag} alimentado`, `Malha em ${formatValue(tr.mA, 0.001)} mA.`, ''));
  }

  /* ── Pressão acima da faixa do transmissor ── */
  for (const d of devs('txPress')) {
    const pr = ev.pressureAt(`${d.id}:p`);
    if (pr > d.props.hi * 1.5)
      out.push(
        mk(
          `${d.id}-burst`,
          'erro',
          'Sobrepressão no transmissor',
          `${pr.toFixed(2)} bar no transmissor 0–${d.props.hi} bar: risco de dano ao sensor.`,
          'Alivie a bomba (botão Aliviar).',
          [],
          [`${d.id}:p`],
        ),
      );
    else if (pr > d.props.hi * 1.001)
      out.push(
        mk(
          `${d.id}-hi`,
          'aviso',
          'Pressão acima da faixa do transmissor',
          `${pr.toFixed(2)} bar; a faixa vai até ${d.props.hi} bar.`,
          `Mantenha a bomba até ${d.props.hi} bar.`,
          [],
          [`${d.id}:p`],
        ),
      );
  }

  /* ── Entrada de sensor de Tx / indicador ── */
  const sensorDevs = [...devs('txTemp'), ...devs('indicator')];
  for (const d of sensorDevs) {
    const ip = `${d.id}:i+`;
    const im = `${d.id}:i-`;
    const ia = `${d.id}:ia`;
    /* Pt100 a 3 fios: dois fios A (vermelhos; o 3º compensa o cabo) e um B (branco) */
    const three = d.props.input === 'Pt100' && d.props.wires === 3;
    const A1 = cap(ip);
    const A2 = three ? cap(ia) : [];
    const P = [...new Set([...A1, ...A2])];
    const M = cap(im);
    const tag = d.type === 'txTemp' ? 'transmissor' : 'indicador';
    const envol = [ip, im, ...(three ? [ia] : []), ...[...P, ...M].map(C)];
    if (!P.length && !M.length) continue;
    if (ins(P).length || ins(M).length) {
      out.push(
        mk(
          `${d.id}-in`,
          'erro',
          `Entrada do ${tag} na ENTRADA do CAPPO`,
          `Para testar o ${tag} o CAPPO precisa SIMULAR o sensor: isso é a SAÍDA.`,
          d.props.input === 'TC'
            ? 'TC +: borne 2 da SAÍDA; TC −: borne 3 da SAÍDA.'
            : 'RTD A: borne 3 da SAÍDA; RTD B: borne 1 da SAÍDA.',
          d.props.input === 'TC' ? [C('out2'), C('out3')] : [C('out3'), C('out1')],
          envol,
        ),
      );
      continue;
    }
    if (has(P, 'out4') || has(M, 'out4')) {
      out.push(
        mk(
          `${d.id}-o4`,
          'erro',
          'Borne 4 da SAÍDA não é usado',
          'A SAÍDA usa só os bornes 1, 2 e 3.',
          d.props.input === 'TC' ? 'TC: bornes 2(+) e 3(−).' : 'RTD/Ω: bornes 3 e 1.',
          d.props.input === 'TC' ? [C('out2'), C('out3')] : [C('out3'), C('out1')],
          envol,
        ),
      );
      continue;
    }
    if (d.props.input === 'TC') {
      if (has(P, 'out3') && has(M, 'out2')) {
        out.push(
          mk(
            `${d.id}-inv`,
            'erro',
            'Simulação de TC invertida',
            `A entrada + do ${tag} está no borne 3 e a − no borne 2 da SAÍDA.`,
            'TC +: borne 2 da SAÍDA; TC − (vermelho): borne 3.',
            [C('out2'), C('out3')],
            envol,
          ),
        );
        continue;
      }
      if ((!P.length || !M.length) && (has(P, 'out2') || has(M, 'out3'))) {
        out.push(
          mk(
            `${d.id}-half`,
            'info',
            `Simulação de TC: falta um fio no ${tag}`,
            'O fio ligado está no borne certo; falta o outro.',
            'TC +: borne 2 da SAÍDA; TC −: borne 3 da SAÍDA.',
            [C('out2'), C('out3')],
            envol,
          ),
        );
        continue;
      }
      if (!(has(P, 'out2') && has(M, 'out3'))) {
        out.push(
          mk(
            `${d.id}-bad`,
            'erro',
            'Bornes errados para simular TC',
            'A simulação de termopar sai entre os bornes 2(+) e 3(−).',
            'TC +: borne 2 da SAÍDA; TC −: borne 3.',
            [C('out2'), C('out3')],
            envol,
          ),
        );
        continue;
      }
      if (on && o.fn === 'tc' && o.tcType !== d.props.tcType) {
        out.push(
          mk(
            `${d.id}-type`,
            'erro',
            'Tipo simulado diferente do sensor do ' + tag,
            `O ${tag} espera TC ${d.props.tcType} e a Saída simula TC ${o.tcType}.`,
            `Saída › Termopar › ${d.props.tcType}.`,
            [],
            envol,
          ),
        );
        continue;
      }
      if (on && (eo.kind === 'rtd' || eo.kind === 'ohm')) {
        out.push(
          mk(
            `${d.id}-kind`,
            'erro',
            'Saída simula RTD, mas o sensor é TC',
            `O ${tag} tem entrada de termopar.`,
            `Saída › Termopar › ${d.props.tcType}.`,
            [],
            envol,
          ),
        );
        continue;
      }
      if (on && o.fn !== 'tc' && eo.kind !== 'tc' && eo.kind !== 'v') {
        out.push(
          mk(
            `${d.id}-cfg`,
            'aviso',
            'Saída não está simulando Termopar',
            `Ligação certa; falta configurar a Saída.`,
            `Saída › Termopar › ${d.props.tcType}.`,
            [],
            envol,
          ),
        );
        continue;
      }
    } else {
      if (has(P, 'out1') && has(M, 'out3')) {
        out.push(
          mk(
            `${d.id}-exc`,
            'erro',
            'Excitação de RTD invertida',
            'A corrente de excitação deve ENTRAR no borne 3 e sair pelo 1.',
            'RTD A (vermelho) no borne 3 da SAÍDA; RTD B (branco) no borne 1.',
            [C('out3'), C('out1')],
            envol,
          ),
        );
        continue;
      }
      if ((!P.length || !M.length) && (has(P, 'out3') || has(M, 'out1'))) {
        out.push(
          mk(
            `${d.id}-half`,
            'info',
            `Simulação de RTD: falta um fio no ${tag}`,
            'O fio ligado está no borne certo; falta o outro.',
            'RTD A no borne 3; RTD B no borne 1 da SAÍDA.',
            [C('out3'), C('out1')],
            envol,
          ),
        );
        continue;
      }
      if (!(has(P, 'out3') && has(M, 'out1'))) {
        out.push(
          mk(
            `${d.id}-bad`,
            'erro',
            'Bornes errados para simular RTD',
            'A simulação Ω/RTD é a 2 fios entre os bornes 3 e 1 da SAÍDA.',
            'RTD A no borne 3; RTD B no borne 1 da SAÍDA.',
            [C('out3'), C('out1')],
            envol,
          ),
        );
        continue;
      }
      if (three && !(has(A1, 'out3') && has(A2, 'out3'))) {
        const falta = !A1.length || !A2.length;
        out.push(
          mk(
            `${d.id}-3w`,
            falta ? 'info' : 'erro',
            falta ? 'Pt100 a 3 fios: falta o 3º fio' : 'Pt100 a 3 fios: os dois vermelhos vão no borne 3',
            falta
              ? `Sem o 3º fio o ${tag} acusa sensor aberto.`
              : 'A simulação do CAPPO é a 2 fios (bornes 3 e 1); o 3º fio só compensa o cabo e deve ficar junto do outro vermelho.',
            'Os DOIS fios RTD A (vermelhos) no borne 3; o RTD B (branco) no borne 1 da SAÍDA.',
            [C('out3'), C('out1')],
            envol,
          ),
        );
        continue;
      }
      if (on && eo.kind === 'tc') {
        out.push(
          mk(
            `${d.id}-kind`,
            'erro',
            'Saída simula TC, mas o sensor é Pt100',
            `O ${tag} tem entrada Pt100.`,
            'Saída › Termorresistência › Pt100 IEC.',
            [],
            envol,
          ),
        );
        continue;
      }
      if (on && eo.kind === 'rtd' && o.rtdCurve !== 'Pt100 IEC') {
        out.push(
          mk(
            `${d.id}-curve`,
            'erro',
            'Curva simulada diferente do sensor do ' + tag,
            `O ${tag} usa Pt100 α 0,00385 e a Saída simula ${o.rtdCurve}.`,
            'Saída › Termorresistência › Pt100 IEC.',
            [],
            envol,
          ),
        );
        continue;
      }
      if (on && eo.kind !== 'rtd' && eo.kind !== 'ohm') {
        out.push(
          mk(
            `${d.id}-cfg`,
            'aviso',
            'Saída não está simulando RTD',
            'Ligação certa; falta configurar a Saída.',
            'Saída › Termorresistência › Pt100 IEC.',
            [],
            envol,
          ),
        );
        continue;
      }
      if (on && ev.out.excitation && !ev.out.excitation.ok) {
        out.push(
          mk(
            `${d.id}-excr`,
            'aviso',
            'Excitação fora da faixa',
            `Excitação de ${ev.out.excitation.mA} mA. Até 500 Ω: 150 µA a 3 mA; até 4 kΩ: 100 a 400 µA.`,
            'Use um instrumento com excitação compatível.',
            [],
            envol,
          ),
        );
        continue;
      }
    }
    if (on && d.type === 'indicator' && ev.indicator[d.id]?.pv !== null)
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          'Indicador recebendo simulação',
          `Indicador mostra ${formatValue(ev.indicator[d.id].pv!, 0.1)} °C.`,
          '',
        ),
      );
  }

  /* ── Fonte 24 V ── */
  for (const d of devs('supply24')) {
    const p = `${d.id}:+`;
    const n = `${d.id}:-`;
    if (!nets.direct(p).length && !nets.direct(n).length) continue;
    if (N(p) === N(n)) {
      out.push(
        mk(
          `${d.id}-short`,
          'erro',
          'Fonte de 24 V em curto',
          '+24 V e 0 V no mesmo nó. A fonte entra em limitação.',
          'Desfaça o jumper. O + da fonte vai no Tx+.',
          [],
          [p, n],
        ),
      );
      continue;
    }
    if (cap(p).length) {
      out.push(
        mk(
          `${d.id}-direct`,
          'erro',
          'Fonte ligada direto no CAPPO',
          `O +24 V está no ${B(cap(p)[0])} sem carga em série.`,
          'Loop ativo: Fonte+ no Tx+ (ou carga+), Tx− no borne 2 e borne 3 na Fonte−.',
          [],
          [p, ...cap(p).map(C)],
        ),
      );
      continue;
    }
    if (!d.props.on && (nets.direct(p).length || nets.direct(n).length))
      out.push(
        mk(
          `${d.id}-off`,
          'info',
          'Fonte 24 V desligada',
          'A fonte está ligada na malha, mas desligada.',
          'Ligue a fonte no botão dela.',
        ),
      );
  }

  /* ── Válvula (Saída mA) ── */
  for (const d of devs('valve')) {
    const p = `${d.id}:+`;
    const n = `${d.id}:-`;
    const P = cap(p);
    const M = cap(n);
    const envol = [p, n, ...[...P, ...M].map(C)];
    if (!P.length && !M.length) continue;
    if (ins(P).length || ins(M).length) {
      out.push(
        mk(
          `${d.id}-in`,
          'erro',
          'Válvula ligada na ENTRADA',
          'Para comandar a válvula, o CAPPO GERA mA: é a SAÍDA.',
          'Passivo: Válvula+ no borne 1 e Válvula− no borne 2 da SAÍDA.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if (has(P, 'out2') && has(M, 'out1')) {
      out.push(
        mk(
          `${d.id}-inv`,
          'erro',
          'Válvula invertida',
          'Válvula+ no borne 2 e Válvula− no borne 1: o posicionador bloqueia a corrente.',
          'Válvula+ no borne 1 e Válvula− no borne 2 da SAÍDA.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if (has(M, 'out3', 'out4') || has(P, 'out3', 'out4')) {
      out.push(
        mk(
          `${d.id}-bad`,
          'erro',
          'Válvula no borne errado',
          'A corrente da SAÍDA usa os bornes 1(+) e 2(−) no loop passivo.',
          'Válvula+ no borne 1 e Válvula− no borne 2 da SAÍDA.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    const passive = has(P, 'out1') && has(M, 'out2');
    const active = devOfNet(p, 'supply24') && has(M, 'out2');
    if (!on) continue;
    if (eo.kind !== 'ma') {
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Saída não está em Corrente',
          'A válvula precisa de 4–20 mA.',
          'Saída › Corrente › PASSIVO e digite 4 a 20 mA.',
          [],
          envol,
        ),
      );
      continue;
    }
    if (passive && oLp === 'ATIVO' && o.fn === 'ma') {
      out.push(
        mk(
          `${d.id}-modeA`,
          'erro',
          'Válvula em loop passivo com a Saída em ATIVO',
          'Em ATIVO o CAPPO espera fonte externa na malha.',
          'Saída › Corrente › PASSIVO.',
          [],
          envol,
        ),
      );
      continue;
    }
    if (active && oLp === 'PASSIVO' && o.fn === 'ma') {
      out.push(
        mk(
          `${d.id}-modeP`,
          'erro',
          'Loop ativo com a Saída em PASSIVO',
          'Há fonte externa na malha: a Saída deve estar em ATIVO.',
          'Saída › Corrente › ATIVO.',
          [],
          envol,
        ),
      );
      continue;
    }
    const v = ev.valve[d.id];
    if (v && v.mA > 3.6)
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          'Válvula comandada',
          `${formatValue(v.mA, 0.01)} mA → ${Math.round(v.pos * 100)} % de abertura.`,
          '',
        ),
      );
  }
  if (on && ev.out.loop && !ev.out.loop.closed && eo.kind === 'ma') {
    const cargas = bench.devices.filter(
      (d) =>
        d.type !== 'cappo' &&
        d.type !== 'supply24' &&
        [...nets.terminals.values()].some(
          (t) => t.deviceId === d.id && t.kind === 'eletrico' && cap(t.ref).some((b) => b.startsWith('out')),
        ),
    );
    const pronta = cargas.length > 0 && cargas.every((d) => !hasFree(d.id));
    const refs = [C('out1'), C('out2'), C('out3')];
    if (!(pronta && out.some((x) => x.nivel === 'erro' && refs.some((r) => x.bornesEnvolvidos.includes(r)))))
      out.push(
        mk(
          'outloop',
          pronta ? 'erro' : 'info',
          'Malha da SAÍDA aberta',
          pronta
            ? 'A carga está ligada, mas a corrente não circula: algum fio está no borne errado.'
            : 'A Saída em Corrente não tem carga ligada.',
          oLp === 'ATIVO'
            ? 'Loop ATIVO: − da carga no borne 2, borne 3 no − da fonte e + da fonte no + da carga.'
            : 'Loop PASSIVO: + da carga no borne 1 e − da carga no borne 2 da SAÍDA.',
          [C('out1'), C('out2')],
          pronta ? refs : [],
        ),
      );
  }

  /* ── Turbina ── */
  for (const d of devs('turbine')) {
    const P = cap(`${d.id}:+`);
    const M = cap(`${d.id}:-`);
    const envol = [`${d.id}:+`, `${d.id}:-`, ...[...P, ...M].map(C)];
    if (!P.length && !M.length) continue;
    if (outs(P).length || outs(M).length) {
      out.push(
        mk(
          `${d.id}-out`,
          'erro',
          'Turbina ligada na SAÍDA',
          'A frequência da turbina se mede na ENTRADA.',
          'Pulso+ no borne 2 e Pulso− no borne 3 da ENTRADA.',
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (has(P, 'in3') && has(M, 'in2')) {
      out.push(
        mk(
          `${d.id}-inv`,
          'erro',
          'Turbina invertida',
          'Pulso+ no borne 3 e Pulso− no borne 2: o CAPPO não dispara.',
          'Pulso+ no borne 2 e Pulso− no borne 3 da ENTRADA.',
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if ((!P.length || !M.length) && (has(P, 'in2') || has(M, 'in3'))) {
      out.push(
        mk(
          `${d.id}-half`,
          'info',
          'Turbina: falta um fio',
          'O fio ligado está no borne certo; falta o outro.',
          'Pulso+ no borne 2 e Pulso− no borne 3 da ENTRADA.',
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (!(has(P, 'in2') && has(M, 'in3'))) {
      out.push(
        mk(
          `${d.id}-bad`,
          'erro',
          'Turbina no borne errado',
          'Frequência e pulso usam os bornes 2(+) e 3(−).',
          'Pulso+ no borne 2 e Pulso− no borne 3 da ENTRADA.',
          [C('in2'), C('in3')],
          envol,
        ),
      );
      continue;
    }
    if (on && inp.fn !== 'freq' && inp.fn !== 'pulse')
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Entrada não está em Frequência',
          'Turbina ligada certo; falta configurar.',
          'Entrada › Frequência (pág. 2).',
          [],
          envol,
        ),
      );
    else if (on)
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          'Turbina ligada corretamente',
          `${formatValue(ev.inputHz, 0.1)} Hz na entrada.`,
          '',
        ),
      );
  }

  /* ── Pressostato ── */
  for (const d of devs('pswitch')) {
    const Cc = cap(`${d.id}:C`);
    const NA = cap(`${d.id}:NA`);
    const envol = [`${d.id}:C`, `${d.id}:NA`, ...[...Cc, ...NA].map(C)];
    if (!Cc.length && !NA.length) continue;
    if (ins(Cc).length || ins(NA).length) {
      out.push(
        mk(
          `${d.id}-in`,
          'erro',
          'Contato do pressostato na ENTRADA',
          'No Switch Teste o contato vai na SAÍDA; a ENTRADA fica para a pressão (CP).',
          'C e NA nos bornes 1 e 2 da SAÍDA.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if ((!Cc.length || !NA.length) && (has(Cc, 'out1', 'out2') || has(NA, 'out1', 'out2'))) {
      out.push(
        mk(
          `${d.id}-half`,
          'info',
          'Pressostato: falta um fio',
          'O contato ligado está no borne certo; falta o outro.',
          'C e NA nos bornes 1 e 2 da SAÍDA.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    const pair = (a: string, b: string) =>
      Cc.length === 1 && NA.length === 1 && [Cc[0], NA[0]].sort().join() === [a, b].sort().join();
    if (pair('out2', 'out3')) {
      out.push(
        mk(
          `${d.id}-energ`,
          'erro',
          'Contato seco nos bornes 2 e 3',
          'Os bornes 2 e 3 são para contato energizado (com tensão até 24 Vdc). O contato do pressostato é seco: o CAPPO não percebe ele abrir e fechar ali.',
          'C e NA nos bornes 1 e 2 da SAÍDA (manual 8.10).',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if (!pair('out1', 'out2')) {
      out.push(
        mk(
          `${d.id}-bad`,
          'erro',
          'Contato no borne errado',
          'No Switch Teste, contato seco vai entre os bornes 1 e 2 da SAÍDA.',
          'C e NA nos bornes 1 e 2 da SAÍDA.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if (on && o.fn !== 'switch')
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Saída não está em Switch Teste',
          'Contato ligado; falta configurar.',
          'Saída › Switch Teste (pág. 2).',
          [],
          envol,
        ),
      );
  }

  /* ── Manômetro sob teste ── */
  const pneuHas = (ref: TerminalRef, type: Device['type']) =>
    bench.devices.some(
      (x) =>
        x.type === type &&
        [...nets.terminals.values()].some(
          (t) => t.deviceId === x.id && t.kind === 'pneumatico' && nets.pneu(t.ref) === nets.pneu(ref),
        ),
    );
  for (const d of devs('gauge')) {
    const ref = `${d.id}:p`;
    const hosed = bench.wires.some((w) => w.a === ref || w.b === ref);
    const g = ev.gauge[d.id];
    if (!hosed) continue;
    if (!pneuHas(ref, 'pump') && !pneuHas(ref, 'ipConv')) {
      out.push(
        mk(
          `${d.id}-src`,
          'info',
          'Manômetro sem fonte de pressão',
          'A mangueira do manômetro não chega a uma bomba.',
          'Ligue a tomada do manômetro numa saída da bomba de comparação.',
          [],
          [ref],
        ),
      );
      continue;
    }
    if (g.over)
      out.push(
        mk(
          `${d.id}-over`,
          'erro',
          'Pressão acima do fundo de escala do manômetro',
          `${g.bar.toFixed(2)} bar num manômetro de ${d.props.fs} bar: pode danificar o tubo de Bourdon.`,
          'Alivie a bomba e teste só até o fundo de escala.',
          [],
          [ref],
        ),
      );
    const cpm = devs('cpModule').find((m) => nets.pneu(`${m.id}:p`) === nets.pneu(ref));
    if (!cpm) {
      out.push(
        mk(
          `${d.id}-nostd`,
          'aviso',
          'Falta o padrão (módulo CP)',
          'Sem o módulo de pressão na mesma linha, não há com o que comparar o manômetro.',
          'Ligue o módulo CP na outra saída da bomba e o plugue dele no CP1 do CAPPO.',
          [C('cp1')],
          [ref],
        ),
      );
      continue;
    }
    if (on && ev.cp[cpm.id].slot && !g.over && (inp.fn === 'pressure' || o.fn === 'pressure'))
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          'Manômetro × padrão na mesma linha',
          `Padrão ${formatValue(g.bar, 0.001)} bar; manômetro indica ${formatValue(g.reading, d.props.res)} bar (erro ${formatValue(g.reading - g.bar, 0.001)} bar).`,
          '',
        ),
      );
  }

  /* ── Multímetro sob teste ── */
  for (const d of devs('dmm')) {
    const isV = d.props.mode === 'V';
    const p = `${d.id}:${isV ? 'v' : 'ma'}`;
    const n = `${d.id}:com`;
    const P = cap(p);
    const M = cap(n);
    const envol = [p, n, ...[...P, ...M].map(C)];
    const r = ev.dmm[d.id];
    const lp0 = r.loop;
    if (!isV && (lp0?.limited || (r.real !== null && Math.abs(r.real) > 60))) {
      out.push(
        mk(
          `${d.id}-short`,
          'erro',
          'Multímetro em mA ligado em paralelo com a fonte',
          'Na escala de corrente o multímetro é quase um curto: em paralelo com a fonte, queima o fusível.',
          'Corrente se mede EM SÉRIE: Saída mA PASSIVO → mA (vermelho) no borne 1 e COM (preto) no borne 2 da SAÍDA.',
          [C('out1'), C('out2')],
          [p, n],
        ),
      );
      continue;
    }
    if (!P.length && !M.length) continue;
    if (isV) {
      if (ins(P).length || ins(M).length) {
        out.push(
          mk(
            `${d.id}-in`,
            'aviso',
            'Multímetro na ENTRADA do CAPPO',
            'Para aferir o multímetro, o CAPPO GERA o padrão pela SAÍDA.',
            'V (vermelho) no borne 2 e COM (preto) no borne 3 da SAÍDA; Saída › Tensão.',
            [C('out2'), C('out3')],
            envol,
          ),
        );
        continue;
      }
      if (has(P, 'out3') && has(M, 'out2')) {
        out.push(
          mk(
            `${d.id}-inv`,
            'aviso',
            'Multímetro com polaridade invertida',
            'O V está no borne 3 (−) e o COM no borne 2 (+): a leitura fica negativa.',
            'V (vermelho) no borne 2 e COM (preto) no borne 3 da SAÍDA.',
            [C('out2'), C('out3')],
            envol,
          ),
        );
        continue;
      }
      if (!(has(P, 'out2') && has(M, 'out3'))) {
        out.push(
          mk(
            `${d.id}-bad`,
            P.length && M.length ? 'erro' : 'info',
            'Multímetro: confira os bornes',
            'A tensão da SAÍDA sai entre os bornes 2 (+) e 3 (−).',
            'V (vermelho) no borne 2 e COM (preto) no borne 3 da SAÍDA.',
            [C('out2'), C('out3')],
            envol,
          ),
        );
        continue;
      }
      if (!on) continue;
      if (eo.kind !== 'v' && eo.kind !== 'tc') {
        out.push(
          mk(
            `${d.id}-cfg`,
            'aviso',
            'Saída não está em Tensão',
            'O multímetro (modo V) está na SAÍDA, mas ela não gera tensão agora.',
            'Saída › Tensão e digite o valor do ponto de teste.',
            [],
            envol,
          ),
        );
        continue;
      }
      if (r.real !== null)
        out.push(
          mk(
            `${d.id}-ok`,
            'ok',
            'Multímetro (V) ligado corretamente',
            `Padrão ${formatValue(r.real, 0.0001)} V; multímetro indica ${formatValue(r.reading!, 0.001)} V.`,
            '',
          ),
        );
      continue;
    }
    // modo mA: em série
    const lp = r.loop;
    if (lp?.blockedBy) {
      out.push(
        mk(
          `${d.id}-inv`,
          'erro',
          'Multímetro (mA) invertido',
          'A corrente entra pelo COM: a fonte do CAPPO só regula no sentido certo.',
          'mA (vermelho) no borne 1 e COM (preto) no borne 2 da SAÍDA (Saída › Corrente › PASSIVO).',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if (!on) continue;
    if (eo.kind !== 'ma') {
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Saída não está em Corrente',
          'O multímetro (mA) está ligado, mas a SAÍDA não gera corrente.',
          'Saída › Corrente › PASSIVO e digite o valor (ex.: 4, 12, 20 mA).',
          [],
          envol,
        ),
      );
      continue;
    }
    if (r.real !== null && r.real > 0.1)
      out.push(
        mk(
          `${d.id}-ok`,
          'ok',
          'Multímetro (mA) em série com a Saída',
          `Padrão ${formatValue(r.real, 0.001)} mA; multímetro indica ${formatValue(r.reading!, 0.01)} mA.`,
          '',
        ),
      );
  }

  /* ── Conversor I/P ── */
  for (const d of devs('ipConv')) {
    const p = `${d.id}:+`;
    const n = `${d.id}:-`;
    const P = cap(p);
    const M = cap(n);
    const envol = [p, n, ...[...P, ...M].map(C)];
    const ip = ev.ipConv[d.id];
    if (!P.length && !M.length) continue;
    if (ip.loop.blockedBy) {
      out.push(
        mk(
          `${d.id}-inv`,
          'erro',
          'Conversor I/P invertido',
          'A corrente precisa entrar pelo + do conversor.',
          'Saída › Corrente › PASSIVO: + do I/P no borne 1 e − no borne 2 da SAÍDA.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if (ins(P).length || ins(M).length) {
      out.push(
        mk(
          `${d.id}-in`,
          'aviso',
          'Conversor I/P na ENTRADA',
          'O I/P recebe corrente: quem gera os 4–20 mA é a SAÍDA do CAPPO.',
          '+ do I/P no borne 1 e − no borne 2 da SAÍDA; Saída › Corrente › PASSIVO.',
          [C('out1'), C('out2')],
          envol,
        ),
      );
      continue;
    }
    if (!on) continue;
    if (eo.kind !== 'ma') {
      out.push(
        mk(
          `${d.id}-cfg`,
          'aviso',
          'Saída não está em Corrente',
          'O conversor I/P precisa de 4–20 mA.',
          'Saída › Corrente › PASSIVO.',
          [],
          envol,
        ),
      );
      continue;
    }
    if (ip.mA > 3.8) {
      const hosed = bench.wires.some((w) => w.a === `${d.id}:p` || w.b === `${d.id}:p`);
      out.push(
        mk(
          `${d.id}-ok`,
          hosed ? 'ok' : 'info',
          hosed ? 'Conversor I/P recebendo sinal' : 'I/P sem mangueira na saída',
          `${formatValue(ip.mA, 0.001)} mA → ${formatValue(ip.bar, 0.001)} bar (${formatValue(ip.bar * 14.5038, 0.01)} psi).`,
          hosed ? '' : 'Ligue a saída de ar do I/P no módulo CP (2 bar) para medir a pressão gerada.',
          [],
          hosed ? [] : [`${d.id}:p`],
        ),
      );
    }
  }

  /* ── Módulos CP ── */
  for (const d of devs('cpModule')) {
    const c = ev.cp[d.id];
    if (c.over)
      out.push(
        mk(
          `${d.id}-over`,
          'erro',
          `Sobrepressão no módulo ${pressModule(d.props.fs, d.props.abs).label}`,
          `${c.bar.toFixed(2)} bar passa de 110% do fundo de escala: o CAPPO mostra OVER.`,
          'Alivie a bomba ou escolha no módulo uma faixa maior (o manual lista 13 faixas, até 1000 bar).',
          [],
          [`${d.id}:p`],
        ),
      );
    const hosed = bench.wires.some((w) => w.a === `${d.id}:p` || w.b === `${d.id}:p`);
    if (hosed && !c.slot)
      out.push(
        mk(
          `${d.id}-plug`,
          'info',
          'Módulo CP sem plugue',
          'A mangueira está ligada, mas o cabo do módulo não está no CAPPO.',
          'Ligue o plugue do módulo no CP1 (ou CP2), embaixo do CAPPO.',
          [C('cp1'), C('cp2')],
          [`${d.id}:plug`],
        ),
      );
  }
  if (on && (inp.fn === 'pressure' || inp.fn === 'leak') && ev.ch1.status === 'nomodule')
    out.push(
      mk(
        'in-nomod',
        'aviso',
        `Sem módulo em ${inp.cp}`,
        `A Entrada lê ${inp.cp}, mas não há módulo encaixado.`,
        `Ligue o plugue do módulo CP no ${inp.cp}.`,
        [C(inp.cp.toLowerCase())],
      ),
    );
  if (on && o.fn === 'pressure' && ev.ch2?.status === 'nomodule')
    out.push(
      mk(
        'out-nomod',
        'aviso',
        `Sem módulo em ${o.cp}`,
        `A Saída (2ª entrada) lê ${o.cp}, mas não há módulo.`,
        `Ligue o plugue do módulo CP no ${o.cp}.`,
        [C(o.cp.toLowerCase())],
      ),
    );
  if (
    on &&
    (inp.fn === 'probeAux' || o.fn === 'probeAux') &&
    (ev.ch1.note === 'PROBE AUX' || ev.ch2?.note === 'PROBE AUX')
  )
    out.push(
      mk(
        'noprobe',
        'aviso',
        'Smart Probe não conectada (PROBE AUX)',
        'A função PROBE AUX lê a Smart Probe pelo conector do topo do CAPPO.',
        'Ligue o plugue da Smart Probe no topo do CAPPO.',
        [C('sp')],
      ),
    );
  if (on && inp.fn === 'probe' && ev.ch1.status === 'open') {
    const cfg = s.config.probes[inp.probe - 1];
    out.push(
      mk(
        'probe-open',
        'aviso',
        `PROBE ${inp.probe} sem sensor nos bornes`,
        `PROBE ${inp.probe} está configurado como ${cfg.type === 'Pt100' ? 'Pt 100 IEC (sempre 4 fios)' : cfg.type}; o sensor padrão vai nos bornes da ENTRADA.`,
        cfg.type === 'Pt100'
          ? 'Vermelhos nos bornes 1 e 2; brancos nos bornes 3 e 4 da ENTRADA.'
          : '+ (preto) no borne 2 e − (vermelho) no borne 3 da ENTRADA.',
        cfg.type === 'Pt100' ? [C('in1'), C('in2'), C('in3'), C('in4')] : [C('in2'), C('in3')],
      ),
    );
  }

  /* ── Jumpers entre ENTRADA e SAÍDA ── */
  for (const w of bench.wires) {
    const [da, ta] = splitRef(w.a);
    const [db, tb] = splitRef(w.b);
    if (da !== CAPPO_ID || db !== CAPPO_ID) continue;
    const pair = [ta, tb].sort().join('-');
    const isIn = (t: string) => t.startsWith('in');
    if (isIn(ta) === isIn(tb)) {
      if (pair === 'in2-in3')
        out.push(
          mk(
            `${w.id}-sh`,
            'aviso',
            'Entrada em curto (2-3)',
            'Jumper entre os bornes 2 e 3 zera a medição.',
            'Remova o jumper.',
            [],
            [w.a, w.b],
          ),
        );
      continue;
    }
    const valid = new Set(['in2-out2', 'in3-out3']);
    const rtdLoop = (inp.fn === 'rtd' || inp.fn === 'ohm') && (eo.kind === 'rtd' || eo.kind === 'ohm');
    if (rtdLoop) ['in1-out3', 'in2-out3', 'in3-out1', 'in4-out1'].forEach((x) => valid.add(x));
    const maLoop = inp.fn === 'ma' && eo.kind === 'ma';
    if (maLoop && inLp === 'PASSIVO' && oLp === 'ATIVO')
      ['in1-out2', 'in2-out3'].forEach((x) => valid.add(x));
    if (maLoop && inLp === 'ATIVO' && oLp === 'PASSIVO')
      ['in2-out1', 'in3-out2'].forEach((x) => valid.add(x));
    if (pair === 'in2-out3' && !maLoop && !rtdLoop) {
      out.push(
        mk(
          `${w.id}-inv`,
          'erro',
          'Loopback invertido',
          'Saída 3 (−) está indo na Entrada 2 (+).',
          'Saída 2 → Entrada 2 e Saída 3 → Entrada 3.',
          [C('in2'), C('out2'), C('in3'), C('out3')],
          [w.a, w.b],
        ),
      );
      continue;
    }
    if (pair === 'in3-out2' && !(maLoop && inLp === 'ATIVO')) {
      out.push(
        mk(
          `${w.id}-inv`,
          'erro',
          'Loopback invertido',
          'Saída 2 (+) está indo na Entrada 3 (−).',
          'Saída 2 → Entrada 2 e Saída 3 → Entrada 3.',
          [C('in2'), C('out2'), C('in3'), C('out3')],
          [w.a, w.b],
        ),
      );
      continue;
    }
    if (!valid.has(pair))
      out.push(
        mk(
          `${w.id}-jmp`,
          'aviso',
          'Jumper entre ENTRADA e SAÍDA',
          `${B(ta)} ↔ ${B(tb)} não é um loopback válido para as funções atuais.`,
          'Loopback de V/TC/frequência: Saída 2 → Entrada 2 e Saída 3 → Entrada 3.',
          [C('in2'), C('out2'), C('in3'), C('out3')],
          [w.a, w.b],
        ),
      );
  }
  const lb2 = N(C('in2')) === N(C('out2'));
  const lb3 = N(C('in3')) === N(C('out3'));
  if (on && lb2 && lb3 && inp.fn && ev.ch1.status === 'ok')
    out.push(
      mk(
        'loopback-ok',
        'ok',
        'Loopback (autoteste) ativo',
        `A Entrada lê a própria Saída: ${formatValue(ev.ch1.value, ev.ch1.res)} ${ev.ch1.unit}.`,
        '',
      ),
    );

  /* ── Saída: excitação ── */
  if (on && ev.out.simReversed && !out.some((d) => d.id.endsWith('-exc')))
    out.push(
      mk(
        'simrev',
        'erro',
        'Excitação de RTD invertida',
        'A corrente de excitação deve ENTRAR no borne 3 da SAÍDA e sair pelo 1.',
        'Inverta os dois fios na SAÍDA: lado que excita no borne 3.',
        [C('out3'), C('out1')],
        [C('out1'), C('out3')],
      ),
    );

  /* ── Verificações gerais de posição dos fios (manual 5.1 e 5.2) ── */
  const lado = (b: string) => (b.startsWith('in') ? 'ENTRADA' : 'SAÍDA');
  const num = (b: string) => b.replace(/\D/g, '');
  const jaTemErro = (refs: string[]) =>
    out.some((x) => x.nivel === 'erro' && refs.some((r) => x.bornesEnvolvidos.includes(r)));
  // a) dois fios de polaridades diferentes do mesmo equipamento no mesmo borne do CAPPO = curto
  const baseLabel = (l: string) => l.replace(/\s*\d+$/, '').trim();
  for (const d of bench.devices) {
    if (d.type === 'cappo') continue;
    const porBorne = new Map<string, Terminal[]>();
    for (const t of nets.terminals.values()) {
      if (t.deviceId !== d.id || t.kind !== 'eletrico') continue;
      if (!bench.wires.some((w) => w.a === t.ref || w.b === t.ref)) continue;
      for (const b of cap(t.ref)) porBorne.set(b, [...(porBorne.get(b) ?? []), t]);
    }
    for (const [b, ts] of porBorne) {
      const labels = [...new Set(ts.map((t) => baseLabel(t.label)))];
      if (labels.length < 2 || !/^(in|out)\d$/.test(b)) continue;
      const refs = ts.map((t) => t.ref);
      if (jaTemErro(refs)) continue;
      out.push(
        mk(
          `${d.id}-mesmo-${b}`,
          'erro',
          'Dois fios no mesmo borne',
          `${ts.map((t) => `“${t.label}”`).join(' e ')} do ${specOf(d.type).short} estão juntos no borne ${num(b)} da ${lado(b)}: o equipamento fica em curto.`,
          'Cada fio vai num borne diferente; confira o esquema de ligação do cenário ou do manual.',
          [C(b)],
          [...refs, C(b)],
        ),
      );
    }
  }
  /** equipamentos (fora o CAPPO) ligados a algum borne deste canal, com todos os fios já ligados */
  const ligadosNo = (canal: 'in' | 'out') =>
    bench.devices.filter(
      (d) =>
        d.type !== 'cappo' &&
        d.type !== 'supply24' &&
        [...nets.terminals.values()].some(
          (t) => t.deviceId === d.id && t.kind === 'eletrico' && cap(t.ref).some((b) => b.startsWith(canal)),
        ),
    );
  const prontos = (ds: Device[]) => ds.length > 0 && ds.every((d) => !hasFree(d.id));
  const vazio = (b: string) => !bench.wires.some((w) => w.a === C(b) || w.b === C(b));
  // b) ENTRADA lendo ABERTO com a ligação terminada: qual borne falta para a função escolhida
  if (on && ev.ch1.status === 'open' && prontos(ligadosNo('in'))) {
    const probePt = inp.fn === 'probe' && s.config.probes[inp.probe - 1].type === 'Pt100';
    const quatro = (inp.fn === 'rtd' || inp.fn === 'ohm') && inp.wires === 4;
    const need =
      probePt || quatro
        ? ['in1', 'in2', 'in3', 'in4']
        : inp.fn === 'rtd' || inp.fn === 'ohm'
          ? ['in1', 'in2', 'in3']
          : ['in2', 'in3'];
    const faltam = need.filter(vazio);
    const esquema =
      probePt || quatro
        ? 'A 4 fios: um lado do sensor nos bornes 1 e 2, o outro lado nos bornes 3 e 4 da ENTRADA.'
        : inp.fn === 'rtd' || inp.fn === 'ohm'
          ? 'A 3 fios: um lado do sensor nos bornes 1 e 2, o outro no borne 3. A 2 fios: jumper 1-2 e sensor entre os bornes 2 e 3.'
          : 'Sinal + no borne 2 e − no borne 3 da ENTRADA.';
    if (!jaTemErro(need.map(C)))
      out.push(
        mk(
          'in-aberta',
          faltam.length ? 'aviso' : 'erro',
          'ENTRADA lendo ABERTO',
          faltam.length
            ? `Para esta função falta fio no borne ${faltam.map(num).join(' e ')} da ENTRADA.`
            : 'Há fios em todos os bornes, mas o circuito não fecha: algum fio está no borne errado.',
          esquema,
          need.map(C),
          need.map(C),
        ),
      );
  }
  // c) ENTRADA em corrente sem corrente com a ligação terminada
  if (
    on &&
    inp.fn === 'ma' &&
    ev.ch1.status === 'ok' &&
    Math.abs(ev.ch1.base) < 0.5 &&
    prontos(ligadosNo('in')) &&
    !jaTemErro(['in1', 'in2', 'in3'].map(C))
  )
    out.push(
      mk(
        'in-ma-zero',
        'erro',
        'Malha da ENTRADA sem corrente',
        'O CAPPO não vê corrente: a malha não fecha pelos bornes da ENTRADA.',
        inLp === 'PASSIVO'
          ? 'Loop PASSIVO: + do transmissor no borne 1 e − no borne 2 da ENTRADA (o CAPPO alimenta).'
          : 'Loop ATIVO: +24 V da fonte no + do transmissor, − do transmissor no borne 2 e borne 3 no 0 V da fonte.',
        inLp === 'PASSIVO' ? [C('in1'), C('in2')] : [C('in2'), C('in3')],
        inLp === 'PASSIVO' ? [C('in1'), C('in2')] : [C('in2'), C('in3')],
      ),
    );

  /* ── leituras ── */
  if (on && inp.fn === 'v' && ev.ch1.status === 'over')
    out.push(
      mk(
        'vover',
        'aviso',
        'Tensão acima da faixa',
        `Acima de ${V_RANGES[inp.vRange].max} ${V_RANGES[inp.vRange].unit}.`,
        'Escolha uma faixa maior em Entrada › Tensão.',
      ),
    );
  if (on && inp.fn === 'ma' && ev.ch1.status === 'over')
    out.push(
      mk(
        'maover',
        'aviso',
        'Corrente acima da faixa',
        inLp === 'PASSIVO'
          ? 'Loop passivo mede até 21 mA (pode ser curto na malha).'
          : 'Loop ativo mede até 51 mA.',
        'Confira se não há curto entre os bornes 1 e 2.',
      ),
    );

  if (!out.some((d) => d.nivel !== 'ok' && d.nivel !== 'info') && !anyWire)
    out.push(
      mk(
        'empty',
        'info',
        'Bancada sem ligações',
        'Adicione equipamentos e ligue os cabos.',
        'Toque num borne e depois em outro para criar um cabo.',
      ),
    );

  // remove duplicados e ordena
  const seen = new Set<string>();
  return out
    .filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true)))
    .sort((a, b) => ORDER[a.nivel] - ORDER[b.nivel]);
}

/** Diagnóstico que deve abrir o modal ao criar o cabo `w` (erro envolvendo seus bornes). */
export function alertFor(diags: Diagnostic[], refs: TerminalRef[]): Diagnostic | null {
  return diags.find((d) => d.nivel === 'erro' && refs.some((r) => d.bornesEnvolvidos.includes(r))) ?? null;
}
