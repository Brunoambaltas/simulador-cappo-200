import { useRef } from 'react';

/** Toque curto → onClick; manter 3 s → onLong (ajuda embutida do CAPPO, manual 5.4). */
export function useLongPress(onClick: () => void, onLong?: () => void, ms = 3000) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: () => {
      fired.current = false;
      if (!onLong) return;
      clear();
      timer.current = setTimeout(() => {
        fired.current = true;
        onLong();
      }, ms);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => {
      clear();
      if (fired.current) {
        fired.current = false;
        return;
      }
      onClick();
    },
  };
}
