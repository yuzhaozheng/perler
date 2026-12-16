import type { WorkbenchScope } from '../auth/store';

export type KeyStatus = 'active' | 'disabled' | 'expired';

export interface AccessKey {
  id: string;
  key: string;
  name: string;
  note: string;
  scopes: WorkbenchScope[];
  createdAt: number;
  expiresAt: number | null;
  disabled: boolean;
  lastUsedAt: number | null;
  useCount: number;
  status: KeyStatus;
}

export class ApiRequestError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
}

export async function adminRequest<T>(adminKey: string, path: string, opts: RequestOptions = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method || 'GET',
      headers: {
        Authorization: `Bearer ${adminKey}`,
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, '无法连接服务器，请确认服务已启动');
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!res.ok) {
    throw new ApiRequestError(res.status, data?.error || '请求失败，请稍后再试', data?.code || 'ERROR');
  }
  return data as T;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 非安全上下文或权限被拒时退回旧方案
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
