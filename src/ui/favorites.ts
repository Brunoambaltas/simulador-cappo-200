import { useSyncExternalStore } from 'react';

/** Favoritos guardados no aparelho: cenários e equipamentos (listas separadas). */
type Kind = 'scen' | 'equip';
const KEYS: Record<Kind, string> = {
  scen: 'simulador-cappo-200:favoritos',
  equip: 'simulador-cappo-200:favoritos-equip',
};
const listeners = new Set<() => void>();

function read(k: Kind): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEYS[k]) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
const cache: Record<Kind, string[]> = { scen: read('scen'), equip: read('equip') };

export function toggleFavorite(id: string, kind: Kind = 'scen') {
  const cur = cache[kind];
  cache[kind] = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  try {
    localStorage.setItem(KEYS[kind], JSON.stringify(cache[kind]));
  } catch {
    /* modo privado: vale só nesta sessão */
  }
  listeners.forEach((f) => f());
}

export function useFavorites(kind: Kind = 'scen'): string[] {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    () => cache[kind],
  );
}
