import { describe, expect, it } from 'vitest';
import { normalize, searchDevices, searchScenarios } from './search';

const ids = (q: string) => searchScenarios(q).map((h) => h.item.id);

describe('busca "o que você quer fazer?"', () => {
  it('normaliza acentos, "3 fios", "4 a 20" e I/P', () => {
    expect(normalize('Calibração do Transmissor Pt100 a 3 fios, 4 a 20 mA, I/P')).toBe(
      'calibracao do transmissor pt100 a 3fios 4-20 ma ip',
    );
  });
  it('acha o cenário certo em linguagem livre', () => {
    expect(ids('calibrar transmissor pt100 3 fios')[0]).toBe('s23');
    expect(ids('como calibrar um manômetro')).toEqual(['s13']);
    expect(ids('pressostato')).toEqual(['s8']);
    expect(ids('válvula 4 a 20')).toEqual(['s7']);
    expect(ids('multímetro corrente')).toEqual(['s15']);
    expect(ids('i/p')).toEqual(['s16']);
    expect(ids('pt100 2 fios')[0]).toBe('s19');
    expect(ids('quero testar um indicador').slice(0, 2)).toEqual(['s6', 's22']);
  });
  it('sinônimos: RTD = Pt100, aferir = calibrar', () => {
    expect(ids('aferir transmissor rtd 3 fios')[0]).toBe('s23');
  });
  it('equipamentos: ignora verbos e acha o aparelho', () => {
    expect(searchDevices('calibrar manômetro').map((h) => h.item)).toEqual(['gauge']);
    expect(searchDevices('quero testar um indicador')[0].item).toBe('indicator');
  });
  it('nada encontrado', () => {
    expect(ids('xyz abc')).toEqual([]);
    expect(searchDevices('xyz abc')).toEqual([]);
  });
});
