import { create } from 'zustand';

export type WorkbenchScope = 'pindou' | 'crochet';
export type AuthRole = 'admin' | 'user';
export type AuthStatus = 'checking' | 'locked' | 'authed';

export interface AuthSession {
  key: string;
  role: AuthRole;
  scopes: string[];
  name: string;
}

const STORAGE_KEY = 'yq.auth.v1';

export const SCOPE_INFO: Record<WorkbenchScope, { label: string; short: string; desc: string }> = {
  pindou: { label: '拼豆图纸工作台', short: '拼豆', desc: '图片转拼豆图纸 · 画布编辑 · 导出' },
  crochet: { label: '毛线钩织工作台', short: '钩织', desc: '文字图解 · 3D 预览 · 零基础跟练' },
};

export function isWorkbenchScope(s: string): s is WorkbenchScope {
  return s === 'pindou' || s === 'crochet';
}

export function sessionWorkbenches(session: AuthSession | null): WorkbenchScope[] {
  if (!session || session.role !== 'user') return [];
  return session.scopes.filter(isWorkbenchScope);
}

function readStoredKey(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key?: unknown };
    return typeof parsed.key === 'string' && parsed.key ? parsed.key : null;
  } catch {
    return null;
  }
}

function storeKey(key: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ key }));
  } catch {
    // 隐私模式等无法写入时忽略，仅本次会话有效
  }
}

function clearStoredKey() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

type VerifyResult =
  | { ok: true; role: AuthRole; scopes: string[]; name: string }
  | { ok: false; error: string; offline?: boolean };

async function verifyWithServer(key: string): Promise<VerifyResult> {
  let res: Response;
  try {
    res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
  } catch {
    return { ok: false, error: '无法连接权限服务，请确认服务已启动后重试', offline: true };
  }
  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; role?: AuthRole; scopes?: string[]; name?: string; error?: string }
    | null;
  if (res.ok && data?.ok && data.role && Array.isArray(data.scopes)) {
    return {
      ok: true,
      role: data.role,
      scopes: data.scopes,
      name: data.name || (data.role === 'admin' ? '管理员' : ''),
    };
  }
  return { ok: false, error: data?.error || '验证失败，请稍后再试' };
}

function defaultActiveApp(session: AuthSession): WorkbenchScope | null {
  const list = sessionWorkbenches(session);
  return list.length === 1 ? list[0] : null;
}

interface AuthState {
  status: AuthStatus;
  session: AuthSession | null;
  /** 同时拥有两个工作台权限时，用户当前选择的工作台；null 表示还没选 */
  activeApp: WorkbenchScope | null;
  error: string;
  restore: () => Promise<void>;
  login: (key: string) => Promise<boolean>;
  logout: () => void;
  setActiveApp: (app: WorkbenchScope) => void;
  clearActiveApp: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  status: 'checking',
  session: null,
  activeApp: null,
  error: '',

  restore: async () => {
    const key = readStoredKey();
    if (!key) {
      set({ status: 'locked', session: null, activeApp: null });
      return;
    }
    const r = await verifyWithServer(key);
    if (r.ok) {
      const session: AuthSession = { key, role: r.role, scopes: r.scopes, name: r.name };
      set({ status: 'authed', session, activeApp: defaultActiveApp(session), error: '' });
      // 服务端可能把秘钥规范化过，写回最新值
      storeKey(key);
    } else {
      clearStoredKey();
      set({ status: 'locked', session: null, activeApp: null, error: '' });
    }
  },

  login: async (rawKey) => {
    const key = rawKey.trim();
    if (!key) {
      set({ error: '请输入权限秘钥' });
      return false;
    }
    set({ error: '' });
    const r = await verifyWithServer(key);
    if (!r.ok) {
      set({ error: r.error });
      return false;
    }
    const session: AuthSession = { key, role: r.role, scopes: r.scopes, name: r.name };
    storeKey(key);
    set({ status: 'authed', session, activeApp: defaultActiveApp(session), error: '' });
    return true;
  },

  logout: () => {
    clearStoredKey();
    set({ status: 'locked', session: null, activeApp: null, error: '' });
  },

  setActiveApp: (app) => set({ activeApp: app }),
  clearActiveApp: () => set({ activeApp: null }),
}));
