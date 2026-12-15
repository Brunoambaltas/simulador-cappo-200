import { useSyncExternalStore } from 'react';

/** Cenários marcados como favoritos (guardados no aparelho). */
const KEY = 'simulador-cappo-200:favoritos';
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
let cache = read();

export function toggleFavorite(id: string) {
  cache = cache.includes(id) ? cache.filter((x) => x !== id) : [...cache, id];
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* modo privado: vale só nesta sessão */
  }
  listeners.forEach((f) => f());
}

export function useFavorites(): string[] {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    () => cache,
  );
}
