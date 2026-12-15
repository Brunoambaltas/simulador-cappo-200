import { useEffect } from 'react';
import { useApp } from './store/store';
import { AlertModal } from './ui/AlertModal';
import { UpdatePrompt } from './ui/UpdatePrompt';
import { GuidePanel } from './ui/GuidePanel';
import { Assistant } from './ui/Assistant';
import { Bench } from './ui/Bench';
import { SidePanel } from './ui/SidePanel';
import { TopBar } from './ui/TopBar';

export function App() {
  const tick = useApp((s) => s.tick);
  const drawer = useApp((s) => s.drawer);
  const setDrawer = useApp((s) => s.setDrawer);
  const sideHidden = useApp((s) => s.sideHidden);
  useEffect(() => {
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      tick(dt);
    }, 100);
    return () => clearInterval(t);
  }, [tick]);
  return (
    <div className="app">
      <TopBar />
      <div className={'main' + (sideHidden ? ' side-hidden' : '')}>
        <SidePanel />
        <div
          style={{ position: 'relative', minHeight: 0, display: 'grid' }}
          onPointerDown={() => drawer && setDrawer(false)}
        >
          <Bench />
          <Assistant />
          <GuidePanel />
        </div>
      </div>
      <AlertModal />
      <UpdatePrompt />
    </div>
  );
}
