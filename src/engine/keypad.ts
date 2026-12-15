/** Efeito de uma tecla no texto do teclado numérico (cursor no fim). Usado também pelo modo guiado. */
export function kpApply(t: string, k: string): string {
  switch (k) {
    case 'C':
      return '';
    case '±':
      // depois de EXP o ± troca o sinal do expoente (ex.: 5.8e-7)
      if (t.includes('e')) return t.includes('e-') ? t.replace('e-', 'e') : t.replace('e', 'e-');
      return t.startsWith('-') ? t.slice(1) : '-' + t;
    case 'EXP':
      return t.includes('e') || !t ? t : t + 'e';
    case '.':
      return t.includes('.') || t.includes('e') ? t : t === '' || t === '-' ? t + '0.' : t + '.';
    default:
      if (!/^\d$/.test(k) || t.length >= 14) return t;
      return /e-?$/.test(t) && k === '0' ? t : t + k;
  }
}

/** Teclas para digitar `v` num teclado vazio (sem a tecla E). */
export function kpKeys(v: number, decimals: number, exp = false): string[] {
  const a = Math.abs(v);
  let mant: string;
  let ex = '';
  if (exp && a !== 0 && (a < 1e-3 || a >= 1e7)) {
    const [m, e] = a.toExponential().split('e');
    mant = m;
    ex = e;
  } else mant = exp ? String(a) : String(+a.toFixed(decimals));
  const keys = mant.split('');
  if (v < 0) keys.push('±');
  if (ex) {
    keys.push('EXP');
    if (ex.startsWith('-')) keys.push('±');
    keys.push(...ex.replace(/^[-+]/, '').split(''));
  }
  return keys;
}

/** Próxima tecla para chegar de `txt` ao valor `v` ('E' quando já está certo; 'C' para recomeçar). */
export function kpNext(txt: string, v: number, decimals: number, exp = false): string {
  const keys = kpKeys(v, decimals, exp);
  let t = '';
  for (let i = 0; i <= keys.length; i++) {
    if (t === txt) return i === keys.length ? 'E' : keys[i];
    if (i < keys.length) t = kpApply(t, keys[i]);
  }
  if (txt && Math.abs(Number(txt) - v) <= Math.abs(v) * 1e-9 + 10 ** -(decimals + 1)) return 'E';
  return 'C';
}
