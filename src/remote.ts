/**
 * Atualização automática do APK.
 *
 * O APK traz uma cópia do simulador (funciona sem internet). Ao abrir, se houver internet e o
 * site publicado (GitHub Pages) responder, o app passa a mostrar o site — sempre a versão mais
 * nova, sem baixar outro APK. Sem internet, continua na cópia embutida.
 */
export const REMOTE_URL = __REMOTE_URL__;
export const BUILD = __BUILD__;

const isNative = () => 'Capacitor' in window;
/** Página embutida no APK (Capacitor serve em https://localhost). */
const isBundled = () => isNative() && location.hostname === 'localhost';
/** Rodando dentro do APK a partir do site publicado. */
export const isRemoteInApp = () => new URLSearchParams(location.search).has('app');

/** Por que a última verificação não abriu o site (aparece no "Como usar"). */
export let lastCheck = '';

async function tryOnce(timeoutMs: number): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${REMOTE_URL}version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: ctl.signal,
    });
    if (!r.ok) return `o site respondeu ${r.status}`;
    const v = (await r.json()) as { build?: unknown };
    if (typeof v.build !== 'string') return 'resposta inválida do site';
    return null;
  } catch (e) {
    return ctl.signal.aborted ? 'o site demorou a responder' : `sem conexão com o site (${String(e)})`;
  } finally {
    clearTimeout(timer);
  }
}

/** Abre o site publicado se ele responder; tenta duas vezes antes de ficar na cópia do APK. */
export async function goRemoteIfOnline(timeoutMs = 8000): Promise<boolean> {
  if (!REMOTE_URL || !isBundled()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    lastCheck = 'celular sem internet';
    return false;
  }
  let why = await tryOnce(timeoutMs);
  if (why) why = await tryOnce(timeoutMs);
  if (why) {
    lastCheck = why;
    return false;
  }
  lastCheck = '';
  location.replace(`${REMOTE_URL}index.html?app=1`);
  return true;
}

export const canCheckUpdate = () => !!REMOTE_URL && isBundled();

/** Texto curto para o "Como usar": qual versão está aberta e de onde veio. */
export function versionLabel(): string {
  if (isBundled()) return `Versão ${BUILD} (cópia do APK${lastCheck ? `: ${lastCheck}` : ''})`;
  if (isRemoteInApp()) return `Versão ${BUILD} (atualizada pela internet)`;
  return `Versão ${BUILD}`;
}
