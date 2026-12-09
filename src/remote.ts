/**
 * Atualização automática.
 *
 * O APK traz uma cópia do simulador (funciona sem internet). Ao abrir, se houver internet e o
 * site publicado (GitHub Pages) responder, o app passa a mostrar o site — sempre a versão mais
 * nova, sem baixar outro APK. Sem internet, continua na cópia embutida.
 * O botão "Verificar atualização" (Como usar) compara a versão aberta com a publicada.
 */
export const REMOTE_URL = __REMOTE_URL__;
/** Momento da geração desta versão (ISO, UTC). */
export const BUILD = __BUILD__;

const isNative = () => 'Capacitor' in window;
/** Página embutida no APK (Capacitor serve em https://localhost). */
const isBundled = () => isNative() && location.hostname === 'localhost';
/** Rodando dentro do APK a partir do site publicado. */
export const isRemoteInApp = () => new URLSearchParams(location.search).has('app');
/** HTML único aberto do disco (não dá para trocar o arquivo sozinho). */
const isFile = () => __SINGLE__ || location.protocol === 'file:';

/** Converte o carimbo de versão em data (aceita o formato antigo "AAAA-MM-DD HH:MM", em UTC). */
export function buildDate(b: string): Date {
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(b) ? b : `${b.replace(' ', 'T')}Z`;
  return new Date(iso);
}

/** "09/12/2026 às 22:05 (horário de Brasília)" */
export function brasilia(b: string): string {
  const d = buildDate(b);
  if (Number.isNaN(d.getTime())) return b;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute} (horário de Brasília)`;
}

const versionUrl = () => `${REMOTE_URL || './'}version.json?t=${Date.now()}`;
const siteUrl = (build: string) =>
  `${REMOTE_URL || './'}index.html?${isBundled() || isRemoteInApp() ? 'app=1&' : ''}v=${encodeURIComponent(build)}`;

type Fetched = { build: string } | { error: string };

async function fetchOnce(timeoutMs: number): Promise<Fetched> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(versionUrl(), { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) return { error: `o site respondeu ${r.status}` };
    const v = (await r.json()) as { build?: unknown };
    if (typeof v.build !== 'string') return { error: 'resposta inválida do site' };
    return { build: v.build };
  } catch (e) {
    return {
      error: ctl.signal.aborted ? 'o site demorou a responder' : `sem conexão com o site (${String(e)})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Busca a versão publicada; tenta duas vezes. */
async function fetchPublished(timeoutMs = 8000): Promise<Fetched> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { error: 'sem internet' };
  const first = await fetchOnce(timeoutMs);
  return 'build' in first ? first : fetchOnce(timeoutMs);
}

/** Por que a última verificação na abertura não abriu o site (aparece no "Como usar"). */
export let lastCheck = '';

/** Na abertura do APK: abre o site publicado se ele responder. */
export async function goRemoteIfOnline(): Promise<boolean> {
  if (!REMOTE_URL || !isBundled()) return false;
  const r = await fetchPublished();
  if ('error' in r) {
    lastCheck = r.error;
    return false;
  }
  lastCheck = '';
  // ?v= muda a cada versão: o WebView não reaproveita um index.html antigo do cache
  location.replace(siteUrl(r.build));
  return true;
}

export type UpdateResult =
  | { kind: 'latest'; msg: string }
  | { kind: 'updating'; msg: string }
  | { kind: 'download'; msg: string; url: string }
  | { kind: 'error'; msg: string };

/** Botão "Verificar atualização". */
export async function checkForUpdate(): Promise<UpdateResult> {
  const here = brasilia(BUILD);
  const r = await fetchPublished();
  if ('error' in r)
    return {
      kind: 'error',
      msg: `Não foi possível verificar (${r.error}). Versão aberta: ${here}.`,
    };
  const newer = buildDate(r.build).getTime() > buildDate(BUILD).getTime();
  if (!newer)
    return {
      kind: 'latest',
      msg: `Você já está na versão mais recente. Última atualização: ${here}.`,
    };
  const when = brasilia(r.build);
  if (isFile() && !isBundled())
    return {
      kind: 'download',
      msg: `Há uma versão nova, de ${when}. Este arquivo não se atualiza sozinho: abra o link ou baixe de novo.`,
      url: REMOTE_URL || './',
    };
  setTimeout(() => location.replace(siteUrl(r.build)), 600);
  return { kind: 'updating', msg: `Nova versão encontrada, de ${when}. Atualizando…` };
}

/** Texto curto para o "Como usar": qual versão está aberta e de onde veio. */
export function versionLabel(): string {
  const v = `Versão de ${brasilia(BUILD)}`;
  if (isBundled()) return `${v} — cópia do APK${lastCheck ? ` (${lastCheck})` : ''}`;
  if (isRemoteInApp()) return `${v} — atualizada pela internet`;
  return v;
}
