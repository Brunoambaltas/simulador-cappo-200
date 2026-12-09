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
/** APK novo: a cópia embutida sabe registrar a versão aceita (?aceita=), então o site volta por ela. */
const canHop = () => isBundled() || new URLSearchParams(location.search).has('hop');
const siteUrl = (build: string) => {
  const q = isBundled() || isRemoteInApp() ? `app=1&${canHop() ? 'hop=1&' : ''}` : '';
  return `${REMOTE_URL || './'}index.html?${q}v=${encodeURIComponent(build)}`;
};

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

const isNewerThan = (a: string, b: string) => buildDate(a).getTime() > buildDate(b).getTime();
const isNewer = (b: string) => isNewerThan(b, BUILD);

/* ── aviso "Nova versão disponível" (Atualizar agora / Mais tarde) ── */
export interface PendingUpdate {
  build: string;
  when: string;
  /** HTML baixado: não se atualiza sozinho, "Atualizar agora" abre o site */
  file: boolean;
}
let pending: PendingUpdate | null = null;
const listeners = new Set<() => void>();
export const subscribeUpdate = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const getPendingUpdate = () => pending;
function setPending(p: PendingUpdate | null) {
  pending = p;
  listeners.forEach((f) => f());
}

/** Última versão do site que o usuário aceitou abrir no APK (guardada no próprio APK). */
const SEEN_KEY = 'simulador-cappo-200:versao-aceita';
const LATER_KEY = 'simulador-cappo-200:mais-tarde';
const store = {
  get: (s: Storage, k: string) => {
    try {
      return s.getItem(k);
    } catch {
      return null;
    }
  },
  set: (s: Storage, k: string, v: string) => {
    try {
      s.setItem(k, v);
    } catch {
      /* ignora */
    }
  },
};

/**
 * Na abertura do APK. Abre o site direto quando a versão publicada é a mesma que o usuário já
 * aceitou (ou na primeira vez). Se há versão nova, fica na cópia do APK e mostra o aviso.
 */
export async function goRemoteIfOnline(): Promise<boolean> {
  if (!REMOTE_URL || !isBundled()) return false;
  // voltou do site depois de "Atualizar agora": registra a versão aceita
  const accepted = new URLSearchParams(location.search).get('aceita');
  if (accepted) store.set(localStorage, SEEN_KEY, accepted);
  const r = await fetchPublished();
  if ('error' in r) {
    lastCheck = r.error;
    return false;
  }
  lastCheck = '';
  const seen = store.get(localStorage, SEEN_KEY);
  if (!seen || seen === r.build || !isNewerThan(r.build, seen)) {
    store.set(localStorage, SEEN_KEY, r.build);
    // ?v= muda a cada versão: o WebView não reaproveita um index.html antigo do cache
    location.replace(siteUrl(r.build));
    return true;
  }
  setPending({ build: r.build, when: brasilia(r.build), file: false });
  return false;
}

/** "Atualizar agora" */
export function applyUpdate() {
  const p = pending;
  if (!p) return;
  if (p.file) {
    window.open(REMOTE_URL || './', '_blank');
    setPending(null);
    return;
  }
  if (isBundled()) {
    store.set(localStorage, SEEN_KEY, p.build);
    location.replace(siteUrl(p.build));
  } else if (isRemoteInApp() && canHop()) {
    // passa pela cópia do APK para ela registrar a versão aceita e abrir o site novo
    location.replace(`https://localhost/?aceita=${encodeURIComponent(p.build)}`);
  } else location.replace(siteUrl(p.build));
}

/** "Mais tarde": não pergunta de novo nesta sessão para esta versão. */
export function postponeUpdate() {
  if (pending) store.set(sessionStorage, LATER_KEY, pending.build);
  setPending(null);
}

let lastAuto = 0;
/** Verificação silenciosa: na abertura, ao voltar para o app e a cada 30 min. */
async function autoCheck() {
  if (pending || Date.now() - lastAuto < 60_000) return;
  lastAuto = Date.now();
  const r = await fetchPublished();
  if ('error' in r || !isNewer(r.build)) return;
  if (store.get(sessionStorage, LATER_KEY) === r.build) return;
  setPending({ build: r.build, when: brasilia(r.build), file: isFile() && !isBundled() });
}

let watching = false;
export function watchForUpdates() {
  if (watching || !REMOTE_URL) return;
  watching = true;
  // na cópia do APK a abertura já verificou (goRemoteIfOnline)
  if (!isBundled()) void autoCheck();
  else lastAuto = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void autoCheck();
  });
  setInterval(() => void autoCheck(), 30 * 60_000);
}

export type UpdateResult =
  { kind: 'latest'; msg: string } | { kind: 'newer'; msg: string } | { kind: 'error'; msg: string };

/** Botão "Verificar atualização". */
export async function checkForUpdate(): Promise<UpdateResult> {
  const here = brasilia(BUILD);
  const r = await fetchPublished();
  if ('error' in r)
    return {
      kind: 'error',
      msg: `Não foi possível verificar (${r.error}). Versão aberta: ${here}.`,
    };
  if (!isNewer(r.build))
    return {
      kind: 'latest',
      msg: `Você já está na versão mais recente. Última atualização: ${here}.`,
    };
  const when = brasilia(r.build);
  setPending({ build: r.build, when, file: isFile() && !isBundled() });
  return { kind: 'newer', msg: `Há uma versão nova, de ${when}.` };
}

/** Texto curto para o "Como usar": qual versão está aberta e de onde veio. */
export function versionLabel(): string {
  const v = `Versão de ${brasilia(BUILD)}`;
  if (isBundled()) return `${v} — cópia do APK${lastCheck ? ` (${lastCheck})` : ''}`;
  if (isRemoteInApp()) return `${v} — atualizada pela internet`;
  return v;
}

/* ── manual em PDF ── */
const MANUAL = 'Manual_CAPPO_200.pdf';
/**
 * Link do manual. No app (Android) aponta para o arquivo no GitHub: o Android abre fora do app,
 * no navegador, que baixa o PDF (o app não exibe PDF). Fora do app, o PDF publicado no site.
 */
export function manualUrl(): string {
  if (manualInApp())
    return `https://raw.githubusercontent.com/Brunoambaltas/simulador-cappo-200/main/manual/${MANUAL}`;
  return `${REMOTE_URL || './'}${MANUAL}`;
}
/** Dentro do app Android (cópia do APK ou site aberto pelo app). */
export const manualInApp = () => isNative() || isRemoteInApp();
