// 登录会话 + 按秘钥隔离的存档（本地缓存 + 服务端 SQLite 同步），与 Web 端保持一致的数据格式。
// 小程序端普通用户秘钥默认 24 小时权限：服务端按秘钥记录首次小程序使用时间并返回到期时间，
// 到期后小程序弹窗提示并回到秘钥输入页。
const { request } = require('./api');
const config = require('../config');

const AUTH_STORAGE_KEY = 'yq.auth.v1';
const SAVE_DEBOUNCE_MS = 250;
const DAY_MS = 24 * 60 * 60 * 1000;
const GATE_URL = '/pages/gate/gate';

function getSession() {
  try {
    const s = wx.getStorageSync(AUTH_STORAGE_KEY);
    return s && typeof s === 'object' && s.key ? s : null;
  } catch (e) {
    return null;
  }
}

function getKey() {
  const s = getSession();
  return s ? s.key : '';
}

function isExpired(session) {
  if (!session) return false;
  return typeof session.expiresAt === 'number' && Date.now() >= session.expiresAt;
}

let expiryPromptOpen = false;
let expiryTimer = null;

function clearExpiryTimer() {
  if (expiryTimer) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
}

/** 在到期时刻自动弹窗（页面停留期间也能及时提示） */
function scheduleExpiry(sess) {
  clearExpiryTimer();
  if (!sess || typeof sess.expiresAt !== 'number') return;
  const ms = sess.expiresAt - Date.now();
  if (ms <= 0) return;
  expiryTimer = setTimeout(() => {
    expiryTimer = null;
    expireOnce();
  }, Math.min(ms, 2147483000));
}

/** 权限到期：清掉本地会话并弹窗提示，确认后回到秘钥输入页（同一时刻只弹一次） */
function expireOnce() {
  clearExpiryTimer();
  clearSession();
  if (expiryPromptOpen) return;
  expiryPromptOpen = true;
  wx.showModal({
    title: '权限已到期',
    content: '小程序每位用户默认享有 24 小时使用权限，当前秘钥已到期。请联系管理员重新获取秘钥。',
    confirmText: '重新输入秘钥',
    showCancel: false,
    confirmColor: '#E0632F',
    success: () => {
      expiryPromptOpen = false;
      wx.reLaunch({ url: GATE_URL });
    },
    fail: () => {
      expiryPromptOpen = false;
    },
  });
}

/**
 * 页面入口守卫：没有会话回到登录页；已到期弹窗提示。
 * 返回当前会话；不可用时返回 null。
 */
function guard() {
  const sess = getSession();
  if (!sess) {
    wx.reLaunch({ url: GATE_URL });
    return null;
  }
  if (isExpired(sess)) {
    expireOnce();
    return null;
  }
  scheduleExpiry(sess);
  return sess;
}

/** 校验秘钥并落盘会话。返回 { ok, session } 或 { ok:false, error, code, offline } */
async function verifyKey(input) {
  const key = String(input || '').trim();
  if (!key) return { ok: false, error: '请输入秘钥' };
  try {
    const data = await request({ path: '/api/auth/verify', method: 'POST', data: { key } });
    if (data && data.ok && data.role && Array.isArray(data.scopes)) {
      // 普通用户：记录小程序到期时间（服务端按秘钥首次小程序使用时间 + 24 小时）
      const expiresAt =
        data.role === 'user'
          ? typeof data.mpExpiresAt === 'number'
            ? data.mpExpiresAt
            : Date.now() + DAY_MS
          : null;
      const session = {
        key,
        role: data.role,
        scopes: data.scopes,
        name: data.name || (data.role === 'admin' ? '管理员' : ''),
        expiresAt,
      };
      try {
        wx.setStorageSync(AUTH_STORAGE_KEY, session);
      } catch (e) {
        // ignore
      }
      return { ok: true, session };
    }
    return { ok: false, error: (data && data.error) || '验证失败，请稍后再试' };
  } catch (e) {
    return { ok: false, error: e.message || '验证失败', offline: !!e.offline, code: e.code };
  }
}

function clearSession() {
  clearExpiryTimer();
  try {
    wx.removeStorageSync(AUTH_STORAGE_KEY);
  } catch (e) {
    // ignore
  }
}

/** 会话实际可用的工作台列表；管理员默认拥有两个 */
function sessionWorkbenches(session) {
  if (!session) return [];
  if (session.role === 'admin') return ['pindou', 'crochet'];
  return (session.scopes || []).filter((s) => s === 'pindou' || s === 'crochet');
}

/** 小程序端实际展示的工作台列表：当前默认只开放拼豆工作台（config.ENABLE_CROCHET 可恢复钩织） */
function mpWorkbenches(session) {
  const list = sessionWorkbenches(session);
  if (config.ENABLE_CROCHET) return list;
  return list.filter((s) => s === 'pindou');
}

/** 32 位 FNV-1a 哈希：避免把秘钥原文写进存档键名 */
function hashKey(raw) {
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function keyNamespace(key) {
  const raw = String(key != null ? key : getKey()).trim().toUpperCase();
  if (!raw) return 'anon';
  return hashKey(raw);
}

function scopedStorageKey(base) {
  return `${base}::${keyNamespace()}`;
}

// ---------- 本地缓存 ----------
function readLocalCache(base) {
  try {
    const raw = wx.getStorageSync(scopedStorageKey(base));
    return raw || null;
  } catch (e) {
    return null;
  }
}

function writeLocalCache(base, data) {
  try {
    wx.setStorageSync(scopedStorageKey(base), data);
  } catch (e) {
    // 存储空间不足等情况：静默忽略
  }
}

// ---------- 服务端 SQLite 同步 ----------
const pending = new Map();

function sendArchive(key, base, data) {
  return request({
    path: `/api/storage/${encodeURIComponent(base)}`,
    method: 'PUT',
    key,
    data: { data },
  }).catch((e) => {
    if (e && e.code === 'MP_EXPIRED') expireOnce();
    return null;
  });
}

function flushPending() {
  const keys = Array.from(pending.keys());
  for (const base of keys) {
    const item = pending.get(base);
    pending.delete(base);
    clearTimeout(item.timer);
    const key = getKey();
    if (key) void sendArchive(key, base, item.data);
  }
}

/** 保存存档：先写本地缓存，再防抖写入服务端 SQLite */
function saveArchive(base, data) {
  writeLocalCache(base, data);
  const key = getKey();
  if (!key) return;
  const prev = pending.get(base);
  if (prev) clearTimeout(prev.timer);
  const timer = setTimeout(() => {
    pending.delete(base);
    const k = getKey();
    if (k) void sendArchive(k, base, data);
  }, SAVE_DEBOUNCE_MS);
  pending.set(base, { timer, data });
}

function pushArchiveNow(base, data) {
  writeLocalCache(base, data);
  const key = getKey();
  if (key) void sendArchive(key, base, data);
}

async function loadServerArchive(base) {
  const key = getKey();
  if (!key) return null;
  try {
    const json = await request({ path: `/api/storage/${encodeURIComponent(base)}`, method: 'GET', key, timeout: 5000 });
    return json && json.ok && json.data != null ? json.data : null;
  } catch (e) {
    if (e && e.code === 'MP_EXPIRED') expireOnce();
    return null;
  }
}

/** 进入页面时做一次同步检查：本地为空或服务端较新则返回服务端存档，本地较新则补推 */
async function syncArchive(base) {
  const local = readLocalCache(base);
  const server = await loadServerArchive(base);
  const localAt = Number(local && local.savedAt) || 0;
  const serverAt = Number(server && server.savedAt) || 0;
  if (server && serverAt > localAt) {
    writeLocalCache(base, server);
    return { data: server, source: 'server' };
  }
  if (local && localAt > serverAt) pushArchiveNow(base, local);
  return { data: local, source: 'local' };
}

module.exports = {
  AUTH_STORAGE_KEY,
  DAY_MS,
  getSession,
  getKey,
  isExpired,
  expireOnce,
  guard,
  verifyKey,
  clearSession,
  sessionWorkbenches,
  mpWorkbenches,
  hashKey,
  keyNamespace,
  scopedStorageKey,
  readLocalCache,
  writeLocalCache,
  saveArchive,
  pushArchiveNow,
  loadServerArchive,
  syncArchive,
  flushPending,
};
