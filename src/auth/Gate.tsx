import { useState, type FormEvent } from 'react';
import { useAuth } from './store';
import { Icon } from '../components/Icon';

/** 秘钥入口页：输入管理员下发的秘钥，按权限进入对应工作台或管理后台 */
export default function Gate() {
  const login = useAuth((s) => s.login);
  const error = useAuth((s) => s.error);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    await login(code);
    setSubmitting(false);
  };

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
          <span className="brand-sub">工作台</span>
        </div>
        <span className="auth-top-chip">
          <Icon name="shield" size={14} /> 凭秘钥进入 · 权限由管理员下发
        </span>
      </header>

      <main className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <span className="auth-card-icon" aria-hidden="true">
            <Icon name="key" size={26} />
          </span>
          <h1 className="auth-title">请输入权限秘钥</h1>
          <p className="auth-sub">
            拼豆图纸和毛线钩织是两个独立工作台，你的秘钥决定能打开哪一个。
          </p>

          <label className="auth-field">
            <span className="auth-label">权限秘钥</span>
            <div className={`auth-input-wrap ${error ? 'has-error' : ''}`}>
              <Icon name="key" size={17} />
              <input
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                placeholder="YQ-XXXX-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                aria-label="权限秘钥"
                aria-invalid={!!error}
              />
            </div>
          </label>

          {error && (
            <p className="auth-error" role="alert">
              <Icon name="info" size={15} /> {error}
            </p>
          )}

          <button className="auth-submit" type="submit" disabled={submitting || !code.trim()}>
            {submitting ? '正在验证…' : '进入工作台'}
            {!submitting && <Icon name="chevronRight" size={18} />}
          </button>

          <p className="auth-hint">
            没有秘钥或秘钥失效？请联系管理员获取新的秘钥。管理员输入管理员秘钥后会进入权限管理后台。
          </p>
        </form>

        <div className="auth-scopes" aria-hidden="true">
          <span className="auth-scope-pill">
            <i style={{ background: '#E0632F' }} /> 拼豆图纸工作台
          </span>
          <span className="auth-scope-sep" />
          <span className="auth-scope-pill">
            <i style={{ background: '#F3B23C' }} /> 毛线钩织工作台
          </span>
        </div>
      </main>

      <footer className="auth-foot">玉琦 · 权限由管理员统一管理，秘钥保存在本地服务中</footer>
    </div>
  );
}
