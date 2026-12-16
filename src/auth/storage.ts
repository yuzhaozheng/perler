// 工作台存档：按当前登录秘钥隔离，本地缓存 + SQLite 服务端持久化（同一秘钥换浏览器也能恢复）
const AUTH_STORAGE_KEY = 'yq.auth.v1';
const SAVE_DEBOUNCE_MS = 250;

function currentAuthKey(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key?: unknown };
    return typeof parsed.key === 'string' && parsed.key ? parsed.key : null;
  } catch {
    return null;
  }
}

/** 32 位 FNV-1a 哈希：避免把秘钥原文写进存档键名 */
function hashKey(raw: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function keyNamespace(key?: string | null): string {
  const raw = (key ?? currentAuthKey() ?? '').trim().toUpperCase();
  if (!raw) return 'anon';
  return hashKey(raw);
}

/** 生成当前秘钥专属的 localStorage 键名 */
export function scopedStorageKey(base: string): string {
  return `${base}::${keyNamespace()}`;
}

// ---------- 本地缓存（同步读写，保证首屏立即恢复） ----------
export function readLocalCache(base: string): unknown | null {
  try {
    const raw = localStorage.getItem(scopedStorageKey(base));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeLocalCache(base: string, data: unknown): void {
  try {
    localStorage.setItem(scopedStorageKey(base), JSON.stringify(data));
  } catch {
    // 存储空间不足等情况：静默忽略，不打断使用
  }
}

// ---------- 服务端 SQLite 同步 ----------
const pending = new Map<string, { timer: number; data: unknown }>();
let pagehideBound = false;

async function sendArchive(key: string, base: string, data: unknown, keepalive: boolean): Promise<void> {
  try {
    const body = JSON.stringify({ data });
    await fetch(`/api/storage/${encodeURIComponent(base)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body,
      // keepalive 请求体上限约 64KB，超出时退回普通请求
      keepalive: keepalive && body.length < 60_000,
    });
  } catch {
    // 网络失败时本地缓存仍在，下一次保存会自动重试写入 SQLite
  }
}

function flushPending(): void {
  for (const [base, item] of pending) {
    window.clearTimeout(item.timer);
    pending.delete(base);
    const key = currentAuthKey();
    if (key) void sendArchive(key, base, item.data, true);
  }
}

function bindPagehide(): void {
  if (pagehideBound || typeof window === 'undefined') return;
  pagehideBound = true;
  window.addEventListener('pagehide', flushPending);
}

/** 保存存档：先写本地缓存，再防抖写入服务端 SQLite */
export function saveArchive(base: string, data: unknown): void {
  writeLocalCache(base, data);
  const key = currentAuthKey();
  if (!key || typeof fetch !== 'function') return;
  bindPagehide();
  const prev = pending.get(base);
  if (prev) window.clearTimeout(prev.timer);
  const timer = window.setTimeout(() => {
    pending.delete(base);
    void sendArchive(key, base, data, false);
  }, SAVE_DEBOUNCE_MS);
  pending.set(base, { timer, data });
}

/** 立即把一份存档写入本地缓存并推送 SQLite（用于把本地旧存档同步到服务端） */
export function pushArchiveNow(base: string, data: unknown): void {
  writeLocalCache(base, data);
  const key = currentAuthKey();
  if (!key || typeof fetch !== 'function') return;
  void sendArchive(key, base, data, false);
}

/** 从服务端读取当前秘钥的存档；没有或读取失败时返回 null */
export async function loadServerArchive(base: string): Promise<unknown | null> {
  const key = currentAuthKey();
  if (!key || typeof fetch !== 'function') return null;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`/api/storage/${encodeURIComponent(base)}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; data?: unknown };
    return json?.ok && json.data != null ? json.data : null;
  } catch {
    return null;
  }
}
