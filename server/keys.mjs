// 权限秘钥的 SQLite 持久化与校验（零依赖，使用 Node 内置 node:sqlite）
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.YQ_DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, process.env.YQ_DB_FILE || 'yq.sqlite');

export const SCOPES = ['pindou', 'crochet'];
/** 小程序端普通用户秘钥默认权限时长：24 小时（自首次在小程序使用起算） */
export const MP_ACCESS_MS = 24 * 60 * 60 * 1000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** 默认管理员秘钥；启动时可用环境变量 ADMIN_KEY 覆盖（写入数据库后长期生效） */
const DEFAULT_ADMIN_KEY = 'yuzhaozheng';

export class ApiError extends Error {
  constructor(status, message, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function randomGroup(len) {
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

function generateKey() {
  return `YQ-${randomGroup(4)}-${randomGroup(4)}-${randomGroup(4)}`;
}

export function normalizeKey(raw) {
  return String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

function safeEqual(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

let db = null;
let adminKeyCache = null;
let announced = false;

function openDb() {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const conn = new DatabaseSync(DB_FILE);
  conn.exec('PRAGMA journal_mode = WAL');
  conn.exec('PRAGMA foreign_keys = ON');
  conn.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS access_keys (
      id TEXT PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      scopes TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER,
      disabled INTEGER NOT NULL DEFAULT 0,
      last_used_at INTEGER,
      use_count INTEGER NOT NULL DEFAULT 0,
      mp_first_used_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS storage (
      owner TEXT NOT NULL,
      namespace TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (owner, namespace)
    );
  `);
  // 旧库补列：小程序首次使用时间（用于 24 小时默认权限）
  const keyCols = conn.prepare('PRAGMA table_info(access_keys)').all().map((c) => c.name);
  if (!keyCols.includes('mp_first_used_at')) conn.exec('ALTER TABLE access_keys ADD COLUMN mp_first_used_at INTEGER');
  db = conn;
  initAdminKey(conn);
  return conn;
}

function initAdminKey(conn) {
  const envAdmin = String(process.env.ADMIN_KEY ?? '').trim();
  const row = conn.prepare('SELECT value FROM settings WHERE key = ?').get('admin_key');
  if (envAdmin) {
    conn.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('admin_key', envAdmin);
    adminKeyCache = envAdmin;
    return;
  }
  if (row && typeof row.value === 'string' && row.value) {
    adminKeyCache = row.value;
    return;
  }
  conn.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('admin_key', DEFAULT_ADMIN_KEY);
  adminKeyCache = DEFAULT_ADMIN_KEY;
}

export function getAdminKey() {
  openDb();
  return adminKeyCache;
}

function rowToKey(row) {
  if (!row) return null;
  const scopes = JSON.parse(row.scopes);
  const expired = row.expires_at != null && row.expires_at <= Date.now();
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    note: row.note || '',
    scopes,
    createdAt: row.created_at,
    expiresAt: row.expires_at ?? null,
    disabled: !!row.disabled,
    lastUsedAt: row.last_used_at ?? null,
    useCount: row.use_count ?? 0,
    status: row.disabled ? 'disabled' : expired ? 'expired' : 'active',
  };
}

function cleanScopes(input) {
  const list = Array.isArray(input) ? input : [];
  const scopes = [...new Set(list.filter((s) => SCOPES.includes(s)))];
  if (!scopes.length) throw new ApiError(400, '至少选择一项工作台权限');
  return scopes;
}

function cleanExpiresAt(input) {
  if (input === null || input === undefined || input === '' || input === 0) return null;
  const n = typeof input === 'number' ? input : Date.parse(String(input));
  if (!Number.isFinite(n)) throw new ApiError(400, '有效期格式不正确');
  if (n <= Date.now()) throw new ApiError(400, '有效期必须晚于当前时间');
  return Math.round(n);
}

function cleanName(input) {
  const name = String(input ?? '').trim().slice(0, 40);
  return name || '未命名秘钥';
}

function cleanNote(input) {
  return String(input ?? '').trim().slice(0, 120);
}

function findByKey(key) {
  return openDb().prepare('SELECT * FROM access_keys WHERE key = ?').get(key);
}

function requireRecord(id) {
  const row = openDb().prepare('SELECT * FROM access_keys WHERE id = ?').get(id);
  if (!row) throw new ApiError(404, '秘钥不存在或已被删除');
  return row;
}

function uniqueKey() {
  for (let i = 0; i < 50; i++) {
    const key = generateKey();
    if (!findByKey(key)) return key;
  }
  throw new ApiError(500, '生成秘钥失败，请重试');
}

/** 校验入口秘钥：返回角色与可用工作台；track=false 时不计入使用次数（用于存档同步等后台请求） */
export function verifyKey(raw, opts = {}) {
  openDb();
  const key = normalizeKey(raw);
  if (!key) throw new ApiError(400, '请输入权限秘钥', 'EMPTY');
  const now = typeof opts.now === 'number' ? opts.now : Date.now();
  // 秘钥比对不区分大小写，管理员秘钥即使配置成小写，输入 YUZHAOZHENG 也能进入
  if (safeEqual(key, normalizeKey(adminKeyCache))) {
    return { role: 'admin', scopes: ['admin'], name: '管理员', keyId: 'admin' };
  }
  const row = findByKey(key);
  if (!row) throw new ApiError(401, '秘钥无效，请检查后重新输入', 'INVALID');
  if (row.disabled) throw new ApiError(403, '该秘钥已被管理员停用', 'DISABLED');
  if (row.expires_at != null && row.expires_at <= now) {
    throw new ApiError(403, '该秘钥已过期，请联系管理员续期', 'EXPIRED');
  }
  // 小程序端：每位普通用户秘钥默认 24 小时权限，自首次在小程序使用起算（Web 端不受此限制）
  let mpExpiresAt = null;
  if (opts.mp) {
    let first = row.mp_first_used_at;
    if (first == null) {
      first = now;
      db.prepare('UPDATE access_keys SET mp_first_used_at = ? WHERE id = ?').run(first, row.id);
    }
    mpExpiresAt = first + MP_ACCESS_MS;
    if (now >= mpExpiresAt) {
      throw new ApiError(403, '小程序权限已到期（每位用户默认 24 小时），请联系管理员重新获取秘钥', 'MP_EXPIRED');
    }
  }
  if (opts.track !== false) {
    db.prepare('UPDATE access_keys SET last_used_at = ?, use_count = use_count + 1 WHERE id = ?').run(now, row.id);
  }
  const result = { role: 'user', scopes: JSON.parse(row.scopes), name: row.name, keyId: row.id };
  if (mpExpiresAt != null) result.mpExpiresAt = mpExpiresAt;
  return result;
}

// ---------- 工作台存档（按秘钥归属隔离） ----------
export function getArchive(owner, namespace) {
  const row = openDb().prepare('SELECT value, updated_at FROM storage WHERE owner = ? AND namespace = ?').get(owner, namespace);
  if (!row) return null;
  try {
    return { data: JSON.parse(row.value), updatedAt: row.updated_at };
  } catch {
    return null;
  }
}

export function putArchive(owner, namespace, data) {
  const now = Date.now();
  openDb()
    .prepare(
      'INSERT INTO storage (owner, namespace, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(owner, namespace) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    )
    .run(owner, namespace, JSON.stringify(data), now);
  return { updatedAt: now };
}

export function listKeys() {
  return openDb()
    .prepare('SELECT * FROM access_keys ORDER BY created_at DESC, rowid DESC')
    .all()
    .map(rowToKey);
}

export function createKey({ name, scopes, expiresAt, note } = {}) {
  const conn = openDb();
  const rec = {
    id: `k_${randomBytes(6).toString('hex')}`,
    key: uniqueKey(),
    name: cleanName(name),
    note: cleanNote(note),
    scopes: cleanScopes(scopes),
    createdAt: Date.now(),
    expiresAt: cleanExpiresAt(expiresAt),
  };
  conn
    .prepare(
      'INSERT INTO access_keys (id, key, name, note, scopes, created_at, expires_at, disabled, last_used_at, use_count) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, 0)',
    )
    .run(rec.id, rec.key, rec.name, rec.note, JSON.stringify(rec.scopes), rec.createdAt, rec.expiresAt);
  return rowToKey(conn.prepare('SELECT * FROM access_keys WHERE id = ?').get(rec.id));
}

export function updateKey(id, patch = {}) {
  const conn = openDb();
  const row = requireRecord(id);
  const next = {
    name: patch.name !== undefined ? cleanName(patch.name) : row.name,
    note: patch.note !== undefined ? cleanNote(patch.note) : row.note,
    scopes: patch.scopes !== undefined ? cleanScopes(patch.scopes) : JSON.parse(row.scopes),
    expiresAt: patch.expiresAt !== undefined ? cleanExpiresAt(patch.expiresAt) : row.expires_at,
    disabled: patch.disabled !== undefined ? (patch.disabled ? 1 : 0) : row.disabled,
  };
  conn
    .prepare('UPDATE access_keys SET name = ?, note = ?, scopes = ?, expires_at = ?, disabled = ? WHERE id = ?')
    .run(next.name, next.note, JSON.stringify(next.scopes), next.expiresAt, next.disabled, id);
  return rowToKey(conn.prepare('SELECT * FROM access_keys WHERE id = ?').get(id));
}

export function regenerateKey(id) {
  const conn = openDb();
  requireRecord(id);
  conn.prepare('UPDATE access_keys SET key = ?, last_used_at = NULL, use_count = 0, mp_first_used_at = NULL WHERE id = ?').run(uniqueKey(), id);
  return rowToKey(conn.prepare('SELECT * FROM access_keys WHERE id = ?').get(id));
}

export function deleteKey(id) {
  const conn = openDb();
  const res = conn.prepare('DELETE FROM access_keys WHERE id = ?').run(id);
  if (!res.changes) throw new ApiError(404, '秘钥不存在或已被删除');
  return { ok: true };
}

// 启动时在控制台提示一次管理员秘钥
export function announceAdminKey(log = console.log) {
  const key = getAdminKey();
  if (announced) return key;
  announced = true;
  log(`[权限] 管理员秘钥：${key}`);
  return key;
}
