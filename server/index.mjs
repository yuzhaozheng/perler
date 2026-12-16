// 生产服务：托管 dist/ 静态文件 + 权限 API
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { announceAdminKey, handleApi } from './api.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

function serveStatic(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    res.statusCode = 400;
    res.end('Bad Request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  let filePath = path.resolve(DIST, `.${pathname}`);
  if (!filePath.startsWith(DIST + path.sep) && filePath !== DIST) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }
  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    // 找不到文件时回退到单页入口（静态资源缺失仍返回 404）
    if (path.extname(filePath)) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    filePath = path.join(DIST, 'index.html');
    try {
      stat = fs.statSync(filePath);
    } catch {
      res.statusCode = 404;
      res.end('尚未构建，请先运行 npm run build');
      return;
    }
  }
  if (stat.isDirectory()) {
    filePath = path.join(filePath, 'index.html');
    try {
      stat = fs.statSync(filePath);
    } catch {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Content-Length', stat.size);
  const isAsset = pathname.startsWith('/assets/');
  res.setHeader('Cache-Control', isAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  handleApi(req, res)
    .then((handled) => {
      if (!handled) serveStatic(req, res);
    })
    .catch((e) => {
      console.error('[server] 请求处理失败：', e);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('Internal Server Error');
      }
    });
});

server.listen(PORT, HOST, () => {
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : PORT;
  console.log(`\n玉琦工作台已启动：http://${HOST}:${port}`);
  console.log(`管理后台入口：http://${HOST}:${port}/  (用下方管理员秘钥登录)`);
  announceAdminKey();
  console.log('');
});
