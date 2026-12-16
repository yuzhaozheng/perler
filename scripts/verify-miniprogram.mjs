// 小程序静态检查：JS 语法、JSON、页面文件完整性、WXML 标签闭合与事件处理函数是否存在
// 用法：node scripts/verify-miniprogram.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'miniprogram');
const problems = [];
const rel = (p) => path.relative(root, p).replace(/\\/g, '/');

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(root).filter((p) => !rel(p).startsWith('lib/'));

// 1) JS 语法检查（按 CommonJS 脚本解析）
for (const f of files.filter((p) => p.endsWith('.js'))) {
  try {
    // eslint-disable-next-line no-new-func
    new Function(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    problems.push(`JS 语法错误 ${rel(f)}: ${e.message}`);
  }
}

// 2) JSON 校验
for (const f of files.filter((p) => p.endsWith('.json'))) {
  try {
    JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    problems.push(`JSON 解析失败 ${rel(f)}: ${e.message}`);
  }
}

// 3) app.json 页面文件齐全
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
for (const page of appJson.pages) {
  for (const ext of ['.js', '.json', '.wxml', '.wxss']) {
    const f = path.join(root, page + ext);
    if (!fs.existsSync(f)) problems.push(`缺少页面文件: ${page + ext}`);
  }
}

// 4) WXML：标签闭合 + 事件处理函数存在 + {{ }} 配对
const VOID_OK = new Set(['input', 'image', 'switch', 'slider', 'progress', 'icon']);
const EVENT_ATTRS = ['bindtap', 'catchtap', 'bindinput', 'bindchange', 'bindconfirm', 'bindtouchstart', 'catchtouchmove', 'bindtouchend', 'bindtouchcancel'];
for (const f of files.filter((p) => p.endsWith('.wxml'))) {
  const src = fs.readFileSync(f, 'utf8');
  const jsPath = f.replace(/\.wxml$/, '.js');
  const js = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, 'utf8') : '';
  // 去掉注释
  const clean = src.replace(/<!--[\s\S]*?-->/g, '');
  // {{ }} 配对
  const opens = (clean.match(/\{\{/g) || []).length;
  const closes = (clean.match(/\}\}/g) || []).length;
  if (opens !== closes) problems.push(`WXML 插值括号不配对 ${rel(f)}: {{=${opens}, }}=${closes}`);
  // 标签栈
  const stack = [];
  const tagRe = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m;
  let lastIndex = 0;
  while ((m = tagRe.exec(clean))) {
    const [full, closing, tag, attrs] = m;
    if (closing) {
      const top = stack.pop();
      if (top !== tag) {
        problems.push(`WXML 标签不匹配 ${rel(f)}: 期望 </${top}>，实际 </${tag}>`);
        break;
      }
    } else {
      const selfClose = /\/\s*$/.test(attrs) || VOID_OK.has(tag);
      if (!selfClose) stack.push(tag);
      // 事件处理函数
      const attrRe = /(bindtap|catchtap|bindinput|bindchange|bindconfirm|bindtouchstart|catchtouchmove|bindtouchend|bindtouchcancel)="([^"]+)"/g;
      let am;
      while ((am = attrRe.exec(attrs))) {
        const handler = am[2];
        if (handler.includes('{{')) continue;
        const found = new RegExp(`(^|[\\s,{])${handler}\\s*[(:]`, 'm').test(js);
        if (!found) problems.push(`WXML 事件处理函数缺失 ${rel(f)}: ${am[1]}="${handler}"`);
      }
    }
    lastIndex = tagRe.lastIndex;
  }
  if (stack.length) problems.push(`WXML 未闭合标签 ${rel(f)}: ${stack.join(' > ')}`);
}

// 5) 页面/组件事件属性拼写检查
for (const f of files.filter((p) => p.endsWith('.wxml'))) {
  const src = fs.readFileSync(f, 'utf8');
  const bad = src.match(/\b(bindtap|catchtap)\s*=\s*"(?!\w)/g);
  if (bad) problems.push(`WXML 事件属性为空 ${rel(f)}`);
}

if (problems.length) {
  console.error(`✗ 发现 ${problems.length} 个问题：`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log(`✓ 小程序静态检查通过（${files.length} 个文件）`);
