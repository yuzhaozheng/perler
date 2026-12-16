import type { CSSProperties } from 'react';
import { useAuth, SCOPE_INFO, sessionWorkbenches, type WorkbenchScope } from './store';
import { Icon, type IconName } from '../components/Icon';

const CARDS: Record<WorkbenchScope, { icon: IconName; badge: string; title: string; text: string; tint: string }> = {
  pindou: {
    icon: 'grid',
    badge: '拼豆',
    title: '拼豆图纸工作台',
    text: '上传图片一键生成拼豆图纸，7 套真实色卡，画布直接改，导出就能拼。',
    tint: '#E0632F',
  },
  crochet: {
    icon: 'sparkle',
    badge: '钩织',
    title: '毛线钩织工作台',
    text: '写一段文字图解，实时长出 3D 毛线模型；切到跟练模式，一针一针带着零基础的人钩完。',
    tint: '#D9A13A',
  },
};

/** 秘钥同时拥有两个工作台权限时的选择页 */
export default function Chooser() {
  const session = useAuth((s) => s.session);
  const setActiveApp = useAuth((s) => s.setActiveApp);
  const logout = useAuth((s) => s.logout);
  const apps = sessionWorkbenches(session);

  return (
    <div className="auth-page">
      <div className="auth-glow auth-glow-a" aria-hidden="true" />
      <div className="auth-glow auth-glow-b" aria-hidden="true" />

      <header className="auth-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i style={{ background: '#E0632F' }} />
            <i style={{ background: '#F3B23C' }} />
            <i style={{ background: '#E86A8E' }} />
            <i style={{ background: '#4FA96B' }} />
          </span>
          <span className="brand-name">玉琦</span>
        </div>
        <div className="auth-top-actions">
          {session?.name && <span className="auth-user-chip">{session.name}</span>}
          <button className="auth-text-btn" onClick={logout}>
            <Icon name="logout" size={15} /> 退出秘钥
          </button>
        </div>
      </header>

      <main className="auth-main">
        <div className="chooser-head">
          <h1 className="auth-title">选择要打开的工作台</h1>
          <p className="auth-sub">这把秘钥同时拥有两个工作台的权限，选一个进入。</p>
        </div>
        <div className="chooser-grid">
          {apps.map((app) => {
            const c = CARDS[app];
            return (
              <button
                key={app}
                className="chooser-card"
                style={{ '--tint': c.tint } as CSSProperties}
                onClick={() => setActiveApp(app)}
              >
                <span className="chooser-card-icon">
                  <Icon name={c.icon} size={24} />
                </span>
                <span className="chooser-card-badge">{c.badge}</span>
                <strong className="chooser-card-title">{c.title}</strong>
                <span className="chooser-card-text">{c.text}</span>
                <span className="chooser-card-go">
                  打开工作台 <Icon name="chevronRight" size={16} />
                </span>
              </button>
            );
          })}
        </div>
        <p className="auth-hint chooser-hint">
          已拥有：{apps.map((a) => SCOPE_INFO[a].label).join(' · ')}。进入后可在页面右上角切换工作台或退出秘钥。
        </p>
      </main>
    </div>
  );
}
