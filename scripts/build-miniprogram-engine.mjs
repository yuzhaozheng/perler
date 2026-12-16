// 把 Web 端共享引擎（src/engine + src/crochet/engine）打包成微信小程序可直接 require 的
// CommonJS 模块：miniprogram/lib/engine.js。
// 用法：npm run build:mp（修改引擎代码后需要重新执行）
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: {
    lib: {
      entry: path.join(root, 'src/mp/engine.ts'),
      formats: ['cjs'],
      fileName: () => 'engine.js',
    },
    outDir: path.join(root, 'miniprogram/lib'),
    emptyOutDir: false,
    minify: false,
    target: 'es2019',
    sourcemap: false,
    rollupOptions: {
      output: { exports: 'named' },
    },
  },
});

console.log('✓ 已生成 miniprogram/lib/engine.js');
