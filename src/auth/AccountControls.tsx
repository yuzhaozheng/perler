import { useAuth, sessionWorkbenches, SCOPE_INFO } from './store';
import { useApp } from '../store/app';
import { useCrochet } from '../crochet/store/crochet';
import { Icon } from '../components/Icon';

/** 退出前把两个工作台都回到首页，避免下一把秘钥进来还停在旧画布里 */
export function resetWorkbenches() {
  useApp.setState({ screen: 'home' });
  useCrochet.setState({ screen: 'home' });
}

/** 工作台顶部的账号区：双权限时可切换工作台，管理员可返回后台，并可退出当前秘钥 */
export default function AccountControls({ variant }: { variant: 'pindou' | 'crochet' }) {
  const session = useAuth((s) => s.session);
  const setActiveApp = useAuth((s) => s.setActiveApp);
  const clearActiveApp = useAuth((s) => s.clearActiveApp);
  const logout = useAuth((s) => s.logout);
  const apps = sessionWorkbenches(session);
  const isAdmin = session?.role === 'admin';
  const canSwitch = apps.length > 1;
  const other = apps.find((a) => (variant === 'crochet' ? a !== 'crochet' : a !== 'pindou'));

  const switchWorkbench = () => {
    if (!other) return;
    resetWorkbenches();
    setActiveApp(other);
  };

  const backToAdmin = () => {
    resetWorkbenches();
    clearActiveApp();
  };

  const doLogout = () => {
    resetWorkbenches();
    logout();
  };

  return (
    <div className={`auth-account auth-account-${variant}`}>
      {session?.name && (
        <span className="auth-account-name" title={`当前秘钥：${session.name}`}>
          {session.name}
        </span>
      )}
      {isAdmin && (
        <button className="auth-account-btn" onClick={backToAdmin} title="返回权限管理后台">
          <Icon name="shield" size={14} /> 管理后台
        </button>
      )}
      {canSwitch && other && !isAdmin && (
        <button className="auth-account-btn" onClick={switchWorkbench} title={`切换到${SCOPE_INFO[other].label}`}>
          <Icon name="refresh" size={14} /> 切换工作台
        </button>
      )}
      {isAdmin && other && (
        <button className="auth-account-btn" onClick={switchWorkbench} title={`切换到${SCOPE_INFO[other].label}`}>
          <Icon name="refresh" size={14} /> {SCOPE_INFO[other].short}工作台
        </button>
      )}
      <button className="auth-account-btn" onClick={doLogout} title="退出当前秘钥">
        <Icon name="logout" size={14} /> 退出
      </button>
    </div>
  );
}
