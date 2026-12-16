import { lazy, Suspense, useEffect } from 'react';
import Home from './components/Home';
import Workspace from './components/Workspace';
import Toasts from './components/Toasts';
import Gate from './auth/Gate';
import Chooser from './auth/Chooser';
import AdminApp from './admin/AdminApp';
import { sessionWorkbenches, useAuth } from './auth/store';
import { useApp } from './store/app';
import './crochet/styles/crochet.css';

const CrochetApp = lazy(() => import('./crochet/components/CrochetApp'));

export default function App() {
  const screen = useApp((s) => s.screen);
  const restore = useApp((s) => s.restore);
  const authStatus = useAuth((s) => s.status);
  const session = useAuth((s) => s.session);
  const activeApp = useAuth((s) => s.activeApp);
  const restoreAuth = useAuth((s) => s.restore);

  useEffect(() => {
    restore();
  }, [restore]);

  useEffect(() => {
    void restoreAuth();
  }, [restoreAuth]);

  if (authStatus === 'checking') {
    return (
      <div className="auth-boot">
        <span className="auth-boot-dot" aria-hidden="true" />
        正在验证秘钥…
      </div>
    );
  }

  if (authStatus !== 'authed' || !session) return <Gate />;

  if (session.role === 'admin') return <AdminApp />;

  const apps = sessionWorkbenches(session);
  if (!apps.length) return <Gate />;

  const target = apps.length === 1 ? apps[0] : activeApp;
  if (!target) return <Chooser />;

  if (target === 'crochet') {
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
