import { lazy, Suspense, useEffect } from 'react';
import Home from './components/Home';
import Workspace from './components/Workspace';
import Toasts from './components/Toasts';
import Gate from './auth/Gate';
import Chooser from './auth/Chooser';
import AdminApp from './admin/AdminApp';
import { sessionWorkbenches, useAuth } from './auth/store';
import { useApp } from './store/app';
import { useCrochet } from './crochet/store/crochet';
import './crochet/styles/crochet.css';

const CrochetApp = lazy(() => import('./crochet/components/CrochetApp'));

export default function App() {
  const screen = useApp((s) => s.screen);
  const restore = useApp((s) => s.restore);
  const authStatus = useAuth((s) => s.status);
  const session = useAuth((s) => s.session);
  const activeApp = useAuth((s) => s.activeApp);
  const restoreAuth = useAuth((s) => s.restore);

  const authed = authStatus === 'authed' && !!session;
  const apps = authed && session ? sessionWorkbenches(session) : [];
  const isAdmin = authed && session?.role === 'admin';
  // 管理员默认停在管理后台；从后台点进工作台后 target 变成具体工作台
  const target = apps.length === 1 ? apps[0] : activeApp;

  useEffect(() => {
    restore();
  }, [restore]);

  useEffect(() => {
    void restoreAuth();
  }, [restoreAuth]);

  // 进入工作台时从 SQLite 拉取当前秘钥的存档（本地缓存为空或较旧时应用）
  useEffect(() => {
    if (!authed) return;
    if (target === 'pindou') void useApp.getState().hydrateFromServer();
    else if (target === 'crochet') void useCrochet.getState().hydrateFromServer();
  }, [authed, session, target]);

  if (authStatus === 'checking') {
    return (
      <div className="auth-boot">
        <span className="auth-boot-dot" aria-hidden="true" />
        正在验证秘钥…
      </div>
    );
  }

  if (authStatus !== 'authed' || !session) return <Gate />;
  if (!isAdmin && !apps.length) return <Gate />;

  if (!target) return isAdmin ? <AdminApp /> : <Chooser />;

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
