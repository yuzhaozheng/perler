import { lazy, Suspense, useEffect } from 'react';
import Home from './components/Home';
import Workspace from './components/Workspace';
import Toasts from './components/Toasts';
import { useApp } from './store/app';
import './crochet/styles/crochet.css';

const CrochetApp = lazy(() => import('./crochet/components/CrochetApp'));

export default function App() {
  const screen = useApp((s) => s.screen);
  const restore = useApp((s) => s.restore);

  useEffect(() => {
    restore();
  }, [restore]);

  if (screen === 'crochet') {
    return (
      <Suspense fallback={<div className="cr-loading">正在加载毛线钩织工作台…</div>}>
        <CrochetApp />
      </Suspense>
    );
  }

  return (
    <>
      {screen === 'home' ? <Home /> : <Workspace />}
      <Toasts />
    </>
  );
}
