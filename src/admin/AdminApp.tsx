import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SCOPE_INFO, useAuth, type WorkbenchScope } from '../auth/store';
import { resetWorkbenches } from '../auth/AccountControls';
import { Icon } from '../components/Icon';
import { ApiRequestError, adminRequest, copyText, type AccessKey, type KeyStatus } from './api';

const SCOPES: WorkbenchScope[] = ['pindou', 'crochet'];
const STATUS_LABEL: Record<KeyStatus, string> = { active: '有效', disabled: '已停用', expired: '已过期' };

type ExpiryChoice = 'never' | '7' | '30' | '90' | 'custom';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function fmtDate(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fmtDateTime(ts: number) {
  const d = new Date(ts);
  return `${fmtDate(ts)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function AdminApp() {
  const session = useAuth((s) => s.session);
  const logout = useAuth((s) => s.logout);
  const setActiveApp = useAuth((s) => s.setActiveApp);
  const adminKey = session?.key ?? '';

  const [keys, setKeys] = useState<AccessKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [scopes, setScopes] = useState<Record<WorkbenchScope, boolean>>({ pindou: true, crochet: false });
  const [expiry, setExpiry] = useState<ExpiryChoice>('never');
  const [customDate, setCustomDate] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [freshKey, setFreshKey] = useState<AccessKey | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; action: 'delete' | 'regenerate' } | null>(null);

  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'warn' } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((text: string, kind: 'ok' | 'warn' = 'ok') => {
    setToast({ text, kind });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const handleLogout = () => {
    resetWorkbenches();
    logout();
  };

  const enterWorkbench = (app: WorkbenchScope) => {
    resetWorkbenches();
    setActiveApp(app);
  };

  const handleError = useCallback(
    (e: unknown, fallback?: string) => {
      if (e instanceof ApiRequestError) {
        if (e.status === 401) {
          resetWorkbenches();
          logout();
          return;
        }
        if (fallback) setLoadError(e.message);
        else notify(e.message, 'warn');
        return;
      }
      if (fallback) setLoadError(fallback);
      else notify('操作失败，请稍后再试', 'warn');
    },
    [logout, notify],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const r = await adminRequest<{ ok: boolean; keys: AccessKey[] }>(adminKey, '/api/admin/keys');
      setKeys(r.keys);
    } catch (e) {
      handleError(e, '加载失败');
    } finally {
      setLoading(false);
    }
  }, [adminKey, handleError]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const base = { total: keys.length, active: 0, disabled: 0, expired: 0 };
    for (const k of keys) base[k.status] += 1;
    return base;
  }, [keys]);

  const toggleScopeDraft = (scope: WorkbenchScope) => {
    setFormError('');
    setScopes((prev) => ({ ...prev, [scope]: !prev[scope] }));
  };

  const create = async () => {
    if (creating) return;
    const list = SCOPES.filter((s) => scopes[s]);
    if (!list.length) {
      setFormError('至少选择一个可打开的工作台');
      return;
    }
    let expiresAt: number | null = null;
    if (expiry === 'custom') {
      if (!customDate) {
        setFormError('请选择到期日期');
        return;
      }
      const ts = new Date(`${customDate}T23:59:59`).getTime();
      if (!Number.isFinite(ts) || ts <= Date.now()) {
        setFormError('到期日期必须晚于今天');
        return;
      }
      expiresAt = ts;
    } else if (expiry !== 'never') {
      expiresAt = Date.now() + Number(expiry) * 24 * 60 * 60 * 1000;
    }
    setFormError('');
    setCreating(true);
    try {
      const r = await adminRequest<{ ok: boolean; key: AccessKey }>(adminKey, '/api/admin/keys', {
        method: 'POST',
        body: { name: name.trim() || '未命名秘钥', note: note.trim(), scopes: list, expiresAt },
      });
      setKeys((prev) => [r.key, ...prev]);
      setFreshKey(r.key);
      setName('');
      setNote('');
      setExpiry('never');
      setCustomDate('');
      notify('新秘钥已生成，可以复制下发了');
    } catch (e) {
      handleError(e);
    } finally {
      setCreating(false);
    }
  };

  const patchKey = async (k: AccessKey, patch: Record<string, unknown>, okText?: string) => {
    setBusyId(k.id);
    try {
      const r = await adminRequest<{ ok: boolean; key: AccessKey }>(adminKey, `/api/admin/keys/${k.id}`, {
        method: 'PATCH',
        body: patch,
      });
      setKeys((prev) => prev.map((item) => (item.id === k.id ? r.key : item)));
      setFreshKey((prev) => (prev && prev.id === k.id ? r.key : prev));
      if (okText) notify(okText);
    } catch (e) {
      handleError(e);
    } finally {
      setBusyId(null);
    }
  };

  const toggleScope = (k: AccessKey, scope: WorkbenchScope) => {
    const on = k.scopes.includes(scope);
    if (on && k.scopes.length === 1) {
      notify('至少保留一个工作台权限，可以直接删除或停用这把秘钥', 'warn');
      return;
    }
    const next = on ? k.scopes.filter((s) => s !== scope) : [...k.scopes, scope];
    void patchKey(k, { scopes: next }, on ? `已移除「${SCOPE_INFO[scope].label}」权限` : `已添加「${SCOPE_INFO[scope].label}」权限`);
  };

  const toggleDisabled = (k: AccessKey) => {
    void patchKey(k, { disabled: !k.disabled }, k.disabled ? '秘钥已重新启用' : '秘钥已停用');
  };

  const regenerate = async (k: AccessKey) => {
    setConfirm(null);
    setBusyId(k.id);
    try {
      const r = await adminRequest<{ ok: boolean; key: AccessKey }>(adminKey, `/api/admin/keys/${k.id}/regenerate`, {
        method: 'POST',
      });
      setKeys((prev) => prev.map((item) => (item.id === k.id ? r.key : item)));
      setFreshKey(r.key);
      notify('已重新生成，旧秘钥立即失效');
    } catch (e) {
      handleError(e);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (k: AccessKey) => {
    setConfirm(null);
    setBusyId(k.id);
    try {
      await adminRequest<{ ok: boolean }>(adminKey, `/api/admin/keys/${k.id}`, { method: 'DELETE' });
      setKeys((prev) => prev.filter((item) => item.id !== k.id));
      setFreshKey((prev) => (prev && prev.id === k.id ? null : prev));
      notify('秘钥已删除');
    } catch (e) {
      handleError(e);
    } finally {
      setBusyId(null);
    }
  };

  const copy = async (text: string, okText = '已复制到剪贴板') => {
    const ok = await copyText(text);
    notify(ok ? okText : '复制失败，请手动选中复制', ok ? 'ok' : 'warn');
  };

  return (
    <div className="adm-page">
      <header className="adm-top">
        <div className="adm-top-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <i style={{ background: '#E0632F' }} />
              <i style={{ background: '#F3B23C' }} />
              <i style={{ background: '#E86A8E' }} />
              <i style={{ background: '#4FA96B' }} />
            </span>
            <span className="brand-name">玉琦</span>
            <span className="brand-sub">权限管理后台</span>
          </div>
          <div className="adm-top-right">
            <span className="adm-admin-chip">
              <Icon name="shield" size={15} /> 管理员 · {session?.name || '管理员'}
            </span>
            <button className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => enterWorkbench('pindou')}>
              <Icon name="grid" size={14} /> 拼豆工作台
            </button>
            <button className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => enterWorkbench('crochet')}>
              <Icon name="sparkle" size={14} /> 钩织工作台
            </button>
            <button className="adm-btn adm-btn-ghost adm-btn-sm" onClick={handleLogout}>
              <Icon name="logout" size={14} /> 退出登录
            </button>
          </div>
        </div>
      </header>

      <main className="adm-main">
        <section className="adm-hero">
          <div>
            <h1>权限秘钥管理</h1>
            <p>给每位使用者下发一把秘钥，秘钥里写明了能打开哪个工作台。使用者输入秘钥后直接进入对应工作台，不需要再看到入口选择。右上角可以直接进入两个工作台预览，进入后在工作台右上角可以返回管理后台。</p>
          </div>
          <div className="adm-stats">
            <div className="adm-stat">
              <strong>{stats.total}</strong>
              <span>已下发</span>
            </div>
            <div className="adm-stat is-active">
              <strong>{stats.active}</strong>
              <span>有效</span>
            </div>
            <div className="adm-stat is-disabled">
              <strong>{stats.disabled}</strong>
              <span>已停用</span>
            </div>
            <div className="adm-stat is-expired">
              <strong>{stats.expired}</strong>
              <span>已过期</span>
            </div>
          </div>
        </section>

        {freshKey && (
          <section className="adm-fresh" aria-live="polite">
            <div className="adm-fresh-body">
              <span className="adm-fresh-label">
                <Icon name="check" size={14} /> 秘钥已生成{freshKey.name ? ` · ${freshKey.name}` : ''}
              </span>
              <code className="adm-fresh-key">{freshKey.key}</code>
              <span className="adm-fresh-meta">
                权限：{freshKey.scopes.map((s) => SCOPE_INFO[s].label).join(' + ')} ·{' '}
                {freshKey.expiresAt ? `有效期至 ${fmtDate(freshKey.expiresAt)}` : '永久有效'} ·
                把秘钥发给使用者，输入后即可进入对应工作台
              </span>
            </div>
            <div className="adm-fresh-actions">
              <button className="adm-btn adm-btn-primary" onClick={() => void copy(freshKey.key, '秘钥已复制')}>
                <Icon name="copy" size={15} /> 复制秘钥
              </button>
              <button className="adm-icon-btn" onClick={() => setFreshKey(null)} title="关闭提示" aria-label="关闭提示">
                <Icon name="close" size={16} />
              </button>
            </div>
          </section>
        )}

        <section className="adm-card adm-create">
          <div className="adm-card-head">
            <h2>
              <span className="adm-card-icon">
                <Icon name="plus" size={17} />
              </span>
              下发新秘钥
            </h2>
            <p>选择权限范围后生成，每个工作台权限独立生效，也可以两个都给。</p>
          </div>

          <div className="adm-form-row">
            <label className="adm-field">
              <span>使用者 / 备注名</span>
              <input
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：小王 / 客户 A"
              />
            </label>
            <label className="adm-field">
              <span>有效期</span>
              <div className="adm-expiry">
                <select value={expiry} onChange={(e) => setExpiry(e.target.value as ExpiryChoice)}>
                  <option value="never">永久有效</option>
                  <option value="7">7 天</option>
                  <option value="30">30 天</option>
                  <option value="90">90 天</option>
                  <option value="custom">自定义日期</option>
                </select>
                {expiry === 'custom' && (
                  <input
                    type="date"
                    value={customDate}
                    min={todayStr()}
                    onChange={(e) => setCustomDate(e.target.value)}
                    aria-label="到期日期"
                  />
                )}
              </div>
            </label>
          </div>

          <div className="adm-field">
            <span>
              可打开的工作台 <em>至少选一项</em>
            </span>
            <div className="adm-scope-options">
              {SCOPES.map((scope) => (
                <label key={scope} className={`adm-scope-opt scope-${scope} ${scopes[scope] ? 'is-on' : ''}`}>
                  <input type="checkbox" checked={scopes[scope]} onChange={() => toggleScopeDraft(scope)} />
                  <span className="adm-scope-check">
                    <Icon name="check" size={13} />
                  </span>
                  <span className="adm-scope-text">
                    <strong>{SCOPE_INFO[scope].label}</strong>
                    <small>{SCOPE_INFO[scope].desc}</small>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <label className="adm-field">
            <span>补充说明（可选）</span>
            <input
              value={note}
              maxLength={120}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：客户订单号、发放渠道，仅自己备忘用"
            />
          </label>

          {formError && (
            <p className="adm-form-error" role="alert">
              <Icon name="info" size={14} /> {formError}
            </p>
          )}

          <div className="adm-create-actions">
            <button className="adm-btn adm-btn-primary adm-btn-lg" onClick={() => void create()} disabled={creating}>
              <Icon name="key" size={16} /> {creating ? '正在生成…' : '生成秘钥'}
            </button>
          </div>
        </section>

        <section className="adm-card adm-list">
          <div className="adm-card-head">
            <h2>
              <span className="adm-card-icon">
                <Icon name="users" size={17} />
              </span>
              已下发的秘钥
              <span className="adm-count">{keys.length}</span>
            </h2>
            <p>秘钥权限标签可以直接点击增减；停用、重新生成或删除后，对应秘钥立即失效。</p>
          </div>

          {loading ? (
            <p className="adm-empty">正在加载秘钥列表…</p>
          ) : loadError ? (
            <div className="adm-load-error">
              <p>{loadError}</p>
              <button className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => void load()}>
                <Icon name="refresh" size={14} /> 重试
              </button>
            </div>
          ) : keys.length === 0 ? (
            <div className="adm-empty">
              <span className="adm-empty-icon">
                <Icon name="key" size={24} />
              </span>
              <p>还没有下发任何秘钥</p>
              <small>在上面填写使用者名称、选择工作台权限，点击「生成秘钥」就能得到第一把秘钥。</small>
            </div>
          ) : (
            <ul className="adm-key-list">
              {keys.map((k) => (
                <li key={k.id} className={`adm-key-row is-${k.status}`}>
                  <div className="adm-key-main">
                    <div className="adm-key-code-line">
                      <code className="adm-key-code">{k.key}</code>
                      <button
                        className="adm-icon-btn"
                        onClick={() => void copy(k.key, '秘钥已复制')}
                        title="复制秘钥"
                        aria-label="复制秘钥"
                      >
                        <Icon name="copy" size={15} />
                      </button>
                      <span className={`adm-status adm-status-${k.status}`}>{STATUS_LABEL[k.status]}</span>
                    </div>
                    <div className="adm-key-sub">
                      <strong className="adm-key-name">{k.name}</strong>
                      {k.note && <span className="adm-key-note">{k.note}</span>}
                    </div>
                    <div className="adm-key-meta">
                      <span>创建于 {fmtDate(k.createdAt)}</span>
                      <span>{k.expiresAt ? `有效期至 ${fmtDate(k.expiresAt)}` : '永久有效'}</span>
                      <span>
                        {k.lastUsedAt ? `最近使用 ${fmtDateTime(k.lastUsedAt)} · 共 ${k.useCount} 次` : '尚未使用'}
                      </span>
                    </div>
                  </div>

                  <div className="adm-key-side">
                    <div className="adm-key-scopes" title="点击切换该秘钥的工作台权限">
                      {SCOPES.map((scope) => {
                        const on = k.scopes.includes(scope);
                        return (
                          <button
                            key={scope}
                            className={`adm-scope-tag ${on ? 'is-on' : ''}`}
                            onClick={() => toggleScope(k, scope)}
                            disabled={busyId === k.id}
                            title={on ? `移除「${SCOPE_INFO[scope].label}」权限` : `添加「${SCOPE_INFO[scope].label}」权限`}
                          >
                            <Icon name={on ? 'check' : 'plus'} size={12} /> {SCOPE_INFO[scope].short}
                          </button>
                        );
                      })}
                    </div>

                    <div className="adm-key-actions">
                      {confirm?.id === k.id && confirm.action === 'delete' ? (
                        <>
                          <span className="adm-confirm-text">确认删除？删除后无法恢复</span>
                          <button
                            className="adm-btn adm-btn-danger adm-btn-sm"
                            onClick={() => void remove(k)}
                            disabled={busyId === k.id}
                          >
                            确认删除
                          </button>
                          <button className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setConfirm(null)}>
                            取消
                          </button>
                        </>
                      ) : confirm?.id === k.id && confirm.action === 'regenerate' ? (
                        <>
                          <span className="adm-confirm-text">旧秘钥将立即失效</span>
                          <button
                            className="adm-btn adm-btn-warn adm-btn-sm"
                            onClick={() => void regenerate(k)}
                            disabled={busyId === k.id}
                          >
                            确认重新生成
                          </button>
                          <button className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setConfirm(null)}>
                            取消
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            className="adm-btn adm-btn-ghost adm-btn-sm"
                            onClick={() => toggleDisabled(k)}
                            disabled={busyId === k.id}
                          >
                            <Icon name={k.disabled ? 'check' : 'close'} size={13} /> {k.disabled ? '启用' : '停用'}
                          </button>
                          <button
                            className="adm-btn adm-btn-ghost adm-btn-sm"
                            onClick={() => setConfirm({ id: k.id, action: 'regenerate' })}
                            disabled={busyId === k.id}
                          >
                            <Icon name="refresh" size={13} /> 重新生成
                          </button>
                          <button
                            className="adm-btn adm-btn-ghost adm-btn-sm adm-btn-danger-text"
                            onClick={() => setConfirm({ id: k.id, action: 'delete' })}
                            disabled={busyId === k.id}
                          >
                            <Icon name="trash" size={13} /> 删除
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {toast && (
        <div className={`adm-toast ${toast.kind}`} role="status">
          <Icon name={toast.kind === 'ok' ? 'check' : 'info'} size={15} /> {toast.text}
        </div>
      )}
    </div>
  );
}
