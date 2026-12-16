// 权限 API：/api/auth/verify 与 /api/admin/*（被独立服务端与 Vite 开发服务器共用）
import {
  ApiError,
  announceAdminKey,
  createKey,
  deleteKey,
  getAdminKey,
  listKeys,
  regenerateKey,
  updateKey,
  verifyKey,
} from './keys.mjs';

export { getAdminKey, announceAdminKey };

const MAX_BODY = 16 * 1024;
const FAIL_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILS = 20;

/** @type {Map<string, { count: number, resetAt: number }>} */
const fails = new Map();

function clientIp(req) {
  return req.socket?.remoteAddress || 'unknown';
}

function checkThrottle(req) {
  const entry = fails.get(clientIp(req));
  if (!entry) return;
  if (Date.now() > entry.resetAt) {
    fails.delete(clientIp(req));
    return;
  }
  if (entry.count >= MAX_FAILS) {
    throw new ApiError(429, '尝试次数过多，请 5 分钟后再试', 'THROTTLED');
  }
}

function noteFail(req) {
  const ip = clientIp(req);
  const entry = fails.get(ip);
  const now = Date.now();
  if (!entry || now > entry.resetAt) fails.set(ip, { count: 1, resetAt: now + FAIL_WINDOW_MS });
  else entry.count += 1;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    /** @type {Buffer[]} */
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new ApiError(413, '请求内容过大'));
        req.destroy();
      } else {
        chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      }
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new ApiError(400, '请求格式错误'));
      }
    });
    req.on('error', reject);
  });
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

function requireAdmin(req) {
  const header = String(req.headers?.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  try {
    const who = verifyKey(token);
    if (who.role === 'admin') return;
  } catch {
    // 落到下面统一报错
  }
  throw new ApiError(401, '管理员身份已失效，请重新登录', 'UNAUTHORIZED');
}

/**
 * 处理 /api/* 请求。返回 true 表示已处理并写回响应。
 */
export async function handleApi(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;
  if (!pathname.startsWith('/api/')) return false;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (pathname === '/api/health' && method === 'GET') {
      send(res, 200, { ok: true });
      return true;
    }

    if (pathname === '/api/auth/verify' && method === 'POST') {
      checkThrottle(req);
      const body = await readJson(req);
      try {
        const result = verifyKey(body.key);
        fails.delete(clientIp(req));
        send(res, 200, { ok: true, ...result });
      } catch (e) {
        if (e instanceof ApiError && e.code === 'INVALID') noteFail(req);
        throw e;
      }
      return true;
    }

    if (pathname === '/api/admin/keys') {
      requireAdmin(req);
      if (method === 'GET') {
        send(res, 200, { ok: true, keys: listKeys() });
        return true;
      }
      if (method === 'POST') {
        const body = await readJson(req);
        send(res, 201, { ok: true, key: createKey(body) });
        return true;
      }
    }

    const match = pathname.match(/^\/api\/admin\/keys\/([A-Za-z0-9_-]+)(\/regenerate)?$/);
    if (match) {
      requireAdmin(req);
      const id = match[1];
      if (match[2] && method === 'POST') {
        send(res, 200, { ok: true, key: regenerateKey(id) });
        return true;
      }
      if (!match[2] && method === 'PATCH') {
        const body = await readJson(req);
        send(res, 200, { ok: true, key: updateKey(id, body) });
        return true;
      }
      if (!match[2] && method === 'DELETE') {
        send(res, 200, deleteKey(id));
        return true;
      }
    }

    send(res, 404, { error: '接口不存在', code: 'NOT_FOUND' });
  } catch (e) {
    if (e instanceof ApiError) {
      send(res, e.status, { error: e.message, code: e.code });
    } else {
      console.error('[auth] API 错误：', e);
      send(res, 500, { error: '服务器内部错误', code: 'INTERNAL' });
    }
  }
  return true;
}
