import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { announceAdminKey, handleApi } from './server/api.mjs';

// 开发模式直接挂载权限 API，与生产服务端（server/index.mjs）共用同一套逻辑
function authApiPlugin(): Plugin {
  return {
    name: 'yq-auth-api',
    configureServer(server) {
      announceAdminKey((line) => console.log(`  ${line}`));
      server.middlewares.use((req, res, next) => {
        const url = (req as { url?: string }).url;
        if (!url?.startsWith('/api/')) return next();
        void handleApi(req, res).catch((e) => {
          console.error('[auth] API 错误：', e);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.end('Internal Server Error');
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), authApiPlugin()],
  server: { port: 5173 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.mjs'],
  },
});
