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

export async function goRemoteIfOnline(timeoutMs = 3500): Promise<boolean> {
  if (!REMOTE_URL || !isBundled()) return false;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${REMOTE_URL}version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: ctl.signal,
    });
    if (!r.ok) return false;
    const v = (await r.json()) as { build?: unknown };
    if (typeof v.build !== 'string') return false;
    location.replace(`${REMOTE_URL}index.html?app=1`);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Texto curto para o "Como usar": qual versão está aberta e de onde veio. */
export function versionLabel(): string {
  if (isBundled()) return `Versão ${BUILD} (cópia do APK, sem internet)`;
  if (isRemoteInApp()) return `Versão ${BUILD} (atualizada pela internet)`;
  return `Versão ${BUILD}`;
}
