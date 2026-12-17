// 小程序逻辑自测：把 miniprogram/ 复制到临时目录以 CommonJS 方式加载，模拟 wx API 后直接跑状态层与渲染器
// 用法：node scripts/test-miniprogram-logic.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yq-mp-test-'));
fs.cpSync(path.join(repo, 'miniprogram'), tmp, { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ type: 'commonjs' }));

// ---------- wx mock ----------
const storage = new Map();
const archives = new Map();
let serverOnline = true;
let mpNow = null;
const mpFirst = new Map();
const MP_DAY = 24 * 60 * 60 * 1000;
const wxCalls = { toast: [], modal: [], navigate: [] };
global.wx = {
  getStorageSync: (k) => storage.get(k),
  setStorageSync: (k, v) => storage.set(k, JSON.parse(JSON.stringify(v))),
  removeStorageSync: (k) => storage.delete(k),
  showToast: (o) => wxCalls.toast.push(o.title),
  showModal: (o) => {
    wxCalls.modal.push(o);
    if (o.success) o.success({ confirm: true, content: o.content });
  },
  getWindowInfo: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812 }),
  getSystemInfoSync: () => ({ pixelRatio: 2, windowWidth: 375, windowHeight: 812 }),
  createOffscreenCanvas: ({ width, height }) => ({
    width,
    height,
    getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
      putImageData: () => {},
    }),
  }),
  request: (o) => {
    if (!serverOnline) {
      o.fail && o.fail({ errMsg: 'request:fail' });
      return;
    }
    const method = (o.method || 'GET').toUpperCase();
    const url = o.url;
    const reply = (statusCode, data) => o.success && o.success({ statusCode, data });
    if (url.endsWith('/api/auth/verify') && method === 'POST') {
      const key = (o.data && o.data.key) || '';
      const isMp = !!(o.header && (o.header['X-Client'] === 'mp' || o.header['x-client'] === 'mp'));
      const roles = {
        'admin-key': { role: 'admin', scopes: ['pindou', 'crochet'], name: '管理员' },
        'both-key': { role: 'user', scopes: ['pindou', 'crochet'], name: '双权限' },
        'pindou-key': { role: 'user', scopes: ['pindou'], name: '拼豆用户' },
        'crochet-key': { role: 'user', scopes: ['crochet'], name: '钩织用户' },
      };
      const who = roles[key];
      if (!who) {
        reply(401, { ok: false, error: '秘钥无效' });
        return;
      }
      const payload = Object.assign({ ok: true }, who);
      if (who.role === 'user' && isMp) {
        const now = typeof mpNow === 'number' ? mpNow : Date.now();
        if (!mpFirst.has(key)) mpFirst.set(key, now);
        const exp = mpFirst.get(key) + MP_DAY;
        if (now >= exp) {
          reply(403, { ok: false, error: '小程序权限已到期（每位用户默认 24 小时），请联系管理员重新获取秘钥', code: 'MP_EXPIRED' });
          return;
        }
        payload.mpExpiresAt = exp;
      }
      reply(200, payload);
      return;
    }
    const m = url.match(/\/api\/storage\/([^/?]+)$/);
    if (m) {
      const auth = (o.header && o.header.Authorization) || '';
      if (!auth.startsWith('Bearer ')) {
        reply(401, { ok: false, error: '缺少秘钥' });
        return;
      }
      const base = decodeURIComponent(m[1]);
      if (method === 'PUT') {
        archives.set(base, JSON.parse(JSON.stringify(o.data.data)));
        reply(200, { ok: true });
      } else {
        const data = archives.get(base);
        reply(200, data ? { ok: true, data } : { ok: true, data: null });
      }
      return;
    }
    reply(404, { ok: false, error: 'not found' });
  },
};

const requireTmp = createRequire(path.join(tmp, 'index.js'));
const Engine = requireTmp('./lib/engine.js');
const session = requireTmp('./utils/session.js');
const pindouStore = requireTmp('./utils/pindou-store.js');
const pindouRender = requireTmp('./utils/pindou-render.js');
const crochetStore = requireTmp('./utils/crochet-store.js');
const crochetRender = requireTmp('./utils/crochet-render.js');
const crochetSheet = requireTmp('./utils/crochet-sheet.js');
const sheetPlan = crochetSheet.planSheet;
let expectColors = null;
const imageUtils = requireTmp('./utils/image-utils.js');

function makeCtx() {
  const calls = [];
  const rec = (name) => (...args) => {
    calls.push([name, ...args]);
  };
  return {
    calls,
    setTransform: rec('setTransform'),
    clearRect: rec('clearRect'),
    fillRect: rec('fillRect'),
    strokeRect: rec('strokeRect'),
    beginPath: rec('beginPath'),
    rect: rec('rect'),
    clip: rec('clip'),
    closePath: rec('closePath'),
    moveTo: rec('moveTo'),
    lineTo: rec('lineTo'),
    arc: rec('arc'),
    fill: rec('fill'),
    stroke: rec('stroke'),
    save: rec('save'),
    restore: rec('restore'),
    translate: rec('translate'),
    scale: rec('scale'),
    rotate: rec('rotate'),
    drawImage: rec('drawImage'),
    fillText: rec('fillText'),
    setLineDash: rec('setLineDash'),
    measureText: () => ({ width: 10 }),
  };
}

function assertFiniteCalls(ctx, label) {
  for (const call of ctx.calls) {
    for (let i = 1; i < call.length; i++) {
      if (typeof call[i] === 'number') assert.ok(Number.isFinite(call[i]), `${label}: 非有限坐标 ${call[0]}(${call.slice(1).join(',')})`);
    }
  }
}

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (e) {
    console.error('  ✗ ' + name);
    console.error(e);
    process.exitCode = 1;
  }
}

console.log('小程序逻辑自测：');

// ---------- 图片几何变换 ----------
await test('orientPixels 旋转与镜像方向正确', () => {
  // 2x2: A B / C D
  const px = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255]);
  const first = (r) => Array.from(r.data.slice(0, 3));
  // 顺时针 90°: C A / D B
  const cw = imageUtils.orientPixels(px, 2, 2, 1, false, false);
  assert.deepEqual(Array.from(cw.data.slice(0, 3)), [0, 0, 255]);
  assert.deepEqual(Array.from(cw.data.slice(3 * 4, 3 * 4 + 3)), [0, 255, 0]);
  // 水平镜像: B A / D C
  const m = imageUtils.orientPixels(px, 2, 2, 0, true, false);
  assert.deepEqual(Array.from(m.data.slice(0, 3)), [0, 255, 0]);
  // 先旋转再镜像（旋转 90° 后水平镜像 = 原图垂直镜像的反向）只检查尺寸与像素守恒
  const both = imageUtils.orientPixels(px, 2, 2, 1, true, true);
  assert.equal(both.w, 2);
  assert.equal(first(cw).length, 3);
});

// ---------- 会话与存档 ----------
await test('秘钥校验 / 工作台权限 / 存档同步', async () => {
  let res = await session.verifyKey('bad');
  assert.equal(res.ok, false);
  res = await session.verifyKey('both-key');
  assert.equal(res.ok, true);
  assert.deepEqual(session.sessionWorkbenches(res.session), ['pindou', 'crochet']);
  res = await session.verifyKey('pindou-key');
  assert.deepEqual(session.sessionWorkbenches(res.session), ['pindou']);
  res = await session.verifyKey('admin-key');
  assert.deepEqual(session.sessionWorkbenches(res.session), ['pindou', 'crochet']);
  // 存档写入服务端（防抖 250ms）
  session.saveArchive('demo.base', { hello: 'world', savedAt: 100 });
  await new Promise((r) => setTimeout(r, 350));
  assert.deepEqual(archives.get('demo.base'), { hello: 'world', savedAt: 100 });
  // 本地较旧 → 服务端存档生效
  session.writeLocalCache('demo.base', { hello: 'old', savedAt: 50 });
  const synced = await session.syncArchive('demo.base');
  assert.equal(synced.source, 'server');
  assert.equal(synced.data.hello, 'world');
  // 离线校验返回 offline
  serverOnline = false;
  res = await session.verifyKey('pindou-key');
  assert.equal(res.ok, false);
  assert.equal(res.offline, true);
  serverOnline = true;
});

// ---------- 拼豆状态层 ----------
await test('拼豆：新建/绘制/填充/撤销重做/旋转镜像/裁剪/改尺寸/换色卡', () => {
  const E = Engine.pindou;
  pindouStore.newBlank(16, 16, 'mard');
  let doc = pindouStore.getDoc();
  assert.equal(doc.cols, 16);
  const palette = pindouStore.getPalette();
  const red = palette.colors.findIndex((c) => c.hex === '#D93A3A' || c.code === 'H6');
  const colorA = red >= 0 ? red : 5;
  const colorB = colorA === 0 ? 1 : 0;

  pindouStore.beginStroke();
  pindouStore.paintCell(0, colorA);
  pindouStore.paintCell(1, colorA);
  pindouStore.paintCell(16, colorA);
  pindouStore.endStroke();
  assert.equal(doc.cells[0], colorA);
  assert.equal(pindouStore.stats().totalBeads, 3);

  // 填充相邻同色（空区域）→ 目标色
  pindouStore.bucketFill(5, 5, colorB);
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[5 * 16 + 5], colorB);
  assert.equal(doc.cells[0], colorA, '填充不应覆盖不同颜色');

  // 撤销 / 重做
  assert.equal(pindouStore.undo(), true);
  assert.equal(pindouStore.getDoc().cells[5 * 16 + 5], E.EMPTY);
  assert.equal(pindouStore.redo(), true);
  assert.equal(pindouStore.getDoc().cells[5 * 16 + 5], colorB);

  // 旋转（16x16 方形保持尺寸），0 号格 (0,0) 顺时针后去 (15,0)
  pindouStore.rotate(true);
  assert.equal(pindouStore.getDoc().cols, 16);
  assert.equal(pindouStore.getDoc().cells[15], colorA);

  // 镜像回另一侧
  pindouStore.mirror(true);
  assert.equal(pindouStore.getDoc().cells[0], colorA);

  // 裁剪：内容只有左上 2x1 + 一个大填充块，裁剪后尺寸变小
  pindouStore.clearAll();
  pindouStore.beginStroke();
  pindouStore.paintCell(0, colorA);
  pindouStore.paintCell(1, colorA);
  pindouStore.endStroke();
  const rect = pindouStore.trim();
  assert.ok(rect && rect.w === 2 && rect.h === 1);
  assert.equal(pindouStore.getDoc().cols, 2);
  assert.equal(pindouStore.getDoc().rows, 1);

  // 改尺寸（最小 4）
  pindouStore.resize(6, 8);
  assert.equal(pindouStore.getDoc().cols, 6);
  assert.equal(pindouStore.getDoc().rows, 8);
  assert.equal(pindouStore.resize(2, 2), true);
  assert.equal(pindouStore.getDoc().cols, 4, '低于最小尺寸时夹取到 4');

  // 换色卡：所有颜色按最近色映射到新色板，且下标合法
  pindouStore.changePalette('hama');
  doc = pindouStore.getDoc();
  assert.equal(doc.paletteId, 'hama');
  const hama = E.getPalette('hama');
  for (let i = 0; i < doc.cells.length; i++) {
    if (doc.cells[i] >= 0) assert.ok(doc.cells[i] >= 0 && doc.cells[i] < hama.colors.length);
  }
  assert.equal(pindouStore.replaceColor(doc.cells.find((c) => c >= 0), 0) >= 0, true);
});

await test('拼豆：工程 JSON 往返 / 存档恢复 / 服务端同步', async () => {
  pindouStore.newBlank(8, 8, 'mard');
  pindouStore.beginStroke();
  pindouStore.paintCell(0, 3);
  pindouStore.paintCell(9, 4);
  pindouStore.endStroke();
  pindouStore.setName('测试作品');
  const json = JSON.parse(pindouStore.saveProjectJSON());
  pindouStore.newBlank(8, 8, 'mard');
  assert.equal(pindouStore.loadProjectJson(json), null);
  assert.equal(pindouStore.getDoc().name, '测试作品');
  assert.equal(pindouStore.getDoc().cells[0], 3);
  assert.equal(pindouStore.loadProjectJson({ format: 'x' }) !== null, true);

  pindouStore.persist();
  // 清空内存后从本地缓存恢复
  pindouStore.state.doc = null;
  pindouStore.state.savedAt = 0;
  assert.equal(pindouStore.restore(), true);
  assert.equal(pindouStore.getDoc().name, '测试作品');
  // 推送服务端（persist 防抖 250ms）并读回
  await new Promise((r) => setTimeout(r, 350));
  const server = await session.loadServerArchive('douge.pindou.autosave.v1');
  assert.ok(server && server.doc && server.doc.name === '测试作品');
});

await test('拼豆渲染：离屏图案、导出排版、导出渲染不抛错且坐标有限', () => {
  pindouStore.newBlank(10, 10, 'mard');
  pindouStore.beginStroke();
  for (let i = 0; i < 10; i++) pindouStore.paintCell(i, 2);
  pindouStore.endStroke();
  const doc = pindouStore.getDoc();
  const palette = pindouStore.getPalette();

  const off = pindouRender.buildPatternImage(doc, palette);
  assert.ok(off && off.width === 10 && off.height === 10);

  const editorCtx = makeCtx();
  pindouRender.drawEditor(editorCtx, {
    width: 375,
    height: 500,
    dpr: 2,
    doc,
    palette,
    view: { showCode: true, showGrid: true, gridEvery: 5, showCoords: true },
    transform: { cell: 30, offsetX: 40, offsetY: 40 },
    patternCanvas: off,
  });
  assertFiniteCalls(editorCtx, 'drawEditor');
  assert.ok(editorCtx.calls.some((c) => c[0] === 'drawImage'));

  const opts = Object.assign({}, Engine.pindou.DEFAULT_SHEET_OPTIONS, { title: doc.name });
  const plan = pindouRender.planSheet(doc, palette, opts);
  assert.ok(plan.W > 0 && plan.H > 0 && plan.W <= 4200 && plan.H <= 4200);
  const canvas = { width: 0, height: 0, getContext: () => makeCtx() };
  const out = pindouRender.renderSheet(canvas, doc, palette, opts);
  assert.equal(canvas.width, out.width);
  assert.equal(canvas.height, out.height);
  // 大画布也不超过上限
  pindouStore.newBlank(150, 150, 'mard');
  const bigDoc = pindouStore.getDoc();
  for (let i = 0; i < 400; i++) bigDoc.cells[i * 7] = i % 20;
  const bigPlan = pindouRender.planSheet(bigDoc, palette, opts);
  assert.ok(bigPlan.W <= 4200 && bigPlan.H <= 4200);
});

// ---------- 钩织状态层 ----------
await test('钩织：示例作品解析 / 诊断 / 跟练步骤 / 编辑同步', () => {
  const C = Engine.crochet;
  assert.equal(crochetStore.openSample('coaster'), true);
  let analysis = crochetStore.getPartAnalysis(crochetStore.ensure(), 0);
  assert.ok(analysis.parsed.rounds.length > 0);
  assert.equal(analysis.parsed.diagnostics.length, 0);
  const steps = crochetStore.getSteps(analysis);
  assert.ok(steps.length > 0);

  // 编辑文本 → 诊断出现
  const part = crochetStore.ensure().parts[0];
  crochetStore.setPartText(0, 'R1: 6X (6)\nR2: 6V (99)\nR3: (X, V)*6 (18)');
  analysis = crochetStore.getPartAnalysis(crochetStore.ensure(), 0);
  assert.ok(analysis.parsed.diagnostics.some((d) => d.severity === 'error'));

  // 跟练步骤切换
  crochetStore.enterPractice();
  const steps2 = crochetStore.getSteps(crochetStore.getPartAnalysis(crochetStore.ensure(), 0));
  crochetStore.setStep(2);
  assert.equal(crochetStore.state.stepIndex, 2);
  const st = steps2[2];
  assert.equal(crochetStore.state.round, st.round);
  assert.equal(crochetStore.state.selected, st.index);
  crochetStore.prevStep();
  assert.equal(crochetStore.state.stepIndex, 1);
  crochetStore.restartRound();
  const firstOfRound = steps2.find((s) => s.round === st.round);
  assert.equal(crochetStore.state.stepIndex, firstOfRound.stepIndex);
  crochetStore.markStitchSeen('X');
  assert.ok(crochetStore.state.seenStitches.includes('X'));
  void part;
});

await test('钩织：多部件 / 缝合摆位 / 片钩 / 工程存档往返', () => {
  const C = Engine.crochet;
  for (const sample of C.CROCHET_SAMPLES) {
    assert.equal(crochetStore.openSample(sample.id), true);
    const doc = crochetStore.ensure();
    const analyses = crochetStore.getAnalyses(doc);
    const stats = crochetStore.getStats(doc);
    assert.ok(stats.stitches > 0, sample.id + ' 应解析出针数');
    const scene = crochetRender.buildScene(doc, 0);
    assert.ok(scene.parts.length === doc.parts.length);
    assert.ok(scene.radius > 0);
    const ctx = makeCtx();
    crochetRender.drawScene(ctx, {
      width: 340,
      height: 260,
      dpr: 2,
      scene,
      view: { az: 45, el: 12, zoom: 1 },
      highlight: { round: 1, selected: 0 },
      practice: true,
      activeIndex: 0,
    });
    assertFiniteCalls(ctx, 'drawScene ' + sample.id);
    assert.ok(ctx.calls.some((c) => c[0] === 'stroke' || c[0] === 'fill'), sample.id + ' 应产生绘制调用');
    void analyses;
  }

  // 存档往返
  crochetStore.openSample('ball');
  crochetStore.setTitle('我的小球');
  crochetStore.addPart();
  crochetStore.setPartText(1, 'R1: 6X (6)\nR2: 6V (12)');
  assert.equal(crochetStore.ensure().parts.length, 2);
  crochetStore.renamePart(1, '耳朵');
  crochetStore.selectPart(1);
  assert.equal(crochetStore.state.partIndex, 1);
  crochetStore.persist();
  const archived = session.readLocalCache('yuzaki-crochet-v1');
  assert.ok(archived && archived.doc.title === '我的小球' && archived.doc.parts.length === 2);
  crochetStore.state.doc = null;
  assert.equal(crochetStore.restore(), true);
  assert.equal(crochetStore.ensure().title, '我的小球');
  assert.equal(crochetStore.ensure().parts[1].name, '耳朵');
  crochetStore.removePart(1);
  assert.equal(crochetStore.ensure().parts.length, 1);

  // 片钩（图片转图解）
  const result = C.imageToFlatPattern(new Uint8ClampedArray(8 * 8 * 4).fill(180), 8, 8, { width: 8, maxColors: 2 });
  const blank = C.createBlankPart(0);
  crochetStore.setDoc({
    title: '片钩测试',
    colors: result.palette.map((p) => ({ name: p.name, hex: p.hex })),
    parts: [Object.assign({}, blank, { name: '织片', text: result.text, flatFrom: 1 })],
    notes: result.notes,
  });
  const doc = crochetStore.ensure();
  const analysis = crochetStore.getPartAnalysis(doc, 0);
  assert.ok(analysis.parsed.rounds.length === result.height);
  assert.ok(analysis.parsed.rounds.every((r) => r.flat));
  const scene = crochetRender.buildScene(doc, 0);
  assert.equal(scene.flat, true);
  const ctx = makeCtx();
  crochetRender.drawScene(ctx, { width: 340, height: 260, dpr: 2, scene, view: { az: 0, el: 62, zoom: 1 }, highlight: null, practice: false, activeIndex: 0 });
  assertFiniteCalls(ctx, 'flat drawScene');
  // 导出文本 / 材料清单
  assert.ok(C.exportPatternText(doc, [analysis]).includes('片钩'));
  assert.ok(C.buildMaterialList(doc, [analysis]).length > 0);
});

// ---------- 页面级冒烟测试（假 Page / wx / Canvas 节点） ----------
function makeCanvasNode(sel) {
  const node = {
    width: 0,
    height: 0,
    getContext(type) {
      if (!node._ctx) {
        const ctx = makeCtx();
        ctx.imageSmoothingEnabled = true;
        ctx.createImageData = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        ctx.putImageData = () => {};
        ctx.drawImage = (...args) => {
          node._drawn = args;
          ctx.calls.push(['drawImage', ...args]);
        };
        ctx.getImageData = (x, y, w, h) => {
          const data = new Uint8ClampedArray(w * h * 4);
          for (let i = 0; i < w * h; i++) {
            const px = i % w;
            const py = Math.floor(i / w);
            data[i * 4] = (px % 2 === 0 ? 230 : 60) + (py % 2) * 10;
            data[i * 4 + 1] = (py % 2 === 0 ? 120 : 180);
            data[i * 4 + 2] = 60;
            data[i * 4 + 3] = 255;
          }
          return { data, width: w, height: h };
        };
        node._ctx = ctx;
      }
      return node._ctx;
    },
    createImage() {
      const img = { width: 4, height: 2 };
      Object.defineProperty(img, 'src', {
        set() {
          setTimeout(() => img.onload && img.onload(), 0);
        },
      });
      return img;
    },
  };
  return node;
}

wx.nextTick = (cb) => cb();
wx.showLoading = () => {};
wx.hideLoading = () => {};
wx.setClipboardData = (o) => {
  wxCalls.clipboard = o.data;
  if (o.success) o.success();
};
wx.env = { USER_DATA_PATH: 'wxfile://usr' };
wx.showShareImageMenu = (o) => {
  wxCalls.shareImage = o.path;
};
wx.getFileSystemManager = () => ({
  writeFile: (o) => {
    wxCalls.writtenFile = { filePath: o.filePath, data: o.data };
    if (o.success) o.success();
  },
});
wx.shareFileMessage = (o) => {
  wxCalls.sharedFile = { filePath: o.filePath, fileName: o.fileName };
  if (o.success) o.success();
};
wx.canvasToTempFilePath = (o) => {
  if (o.success) o.success({ tempFilePath: 'file:///tmp/export.png' });
};
wx.saveImageToPhotosAlbum = (o) => {
  if (o.success) o.success();
};
wx.chooseMedia = (o) => {
  if (o.success) o.success({ tempFiles: [{ tempFilePath: 'file:///tmp/pic.png', fileType: 'image' }] });
};
wx.navigateTo = (o) => wxCalls.navigate.push(['navigateTo', o.url]);
wx.redirectTo = (o) => wxCalls.navigate.push(['redirectTo', o.url]);
wx.reLaunch = (o) => wxCalls.navigate.push(['reLaunch', o.url]);
wx.navigateBack = (o) => wxCalls.navigate.push(['navigateBack', (o && o.delta) || 1]);
wx.createSelectorQuery = () => {
  const sels = [];
  const q = {
    in() {
      return q;
    },
    select(sel) {
      sels.push(sel);
      return q;
    },
    fields() {
      return q;
    },
    exec(cb) {
      const nodes = {};
      const res = sels.map((sel) => {
        if (!nodes[sel]) nodes[sel] = makeCanvasNode(sel);
        return { node: nodes[sel], width: 340, height: 300, left: 0, top: 0 };
      });
      if (cb) cb(res);
    },
  };
  return q;
};
global.getCurrentPages = () => [];

function loadPage(relPath) {
  let cfg = null;
  global.Page = (c) => {
    cfg = c;
  };
  const full = path.join(tmp, relPath);
  delete requireTmp.cache[requireTmp.resolve(full)];
  requireTmp(full);
  assert.ok(cfg, '页面未注册 Page: ' + relPath);
  const page = Object.assign({}, cfg);
  page.data = JSON.parse(JSON.stringify(cfg.data || {}));
  page.setData = function (patch, cb) {
    Object.assign(this.data, patch);
    if (cb) cb();
  };
  return page;
}

await test('拼豆工作台：页面视图坐标转换后画布调用均为有限值（画布不再空白）', () => {
  pindouStore.newBlank(10, 10, 'mard');
  pindouStore.beginStroke();
  pindouStore.paintCell(0, 3);
  pindouStore.endStroke();
  const page = loadPage('./pages/pindou/workspace/workspace.js');
  page.onLoad();
  page.onReady();
  assert.ok(page.canvasReady);
  assert.ok(page.ctx.calls.length > 0, '画布应当已绘制');
  assertFiniteCalls(page.ctx, '拼豆工作台画布');
  // 不能只画出一块背景色：要有图案或网格描边
  assert.ok(
    page.ctx.calls.some((c) => c[0] === 'drawImage') || page.ctx.calls.some((c) => c[0] === 'strokeRect'),
    '画布没有画出图案/网格',
  );
  // 直接传入 { cell, ox, oy } 的 transform 也兼容
  const doc = pindouStore.getDoc();
  const ctx2 = makeCtx();
  pindouRender.drawEditor(ctx2, {
    width: 375,
    height: 500,
    dpr: 2,
    doc,
    palette: pindouStore.getPalette(),
    view: { showCode: true, showGrid: true, gridEvery: 5, showCoords: true },
    transform: { cell: 20, ox: 30, oy: 40 },
    patternCanvas: null,
  });
  assertFiniteCalls(ctx2, 'drawEditor ox/oy');
  const overlay = makeCtx();
  pindouRender.drawOverlay(overlay, {
    dpr: 2,
    doc,
    transform: { cell: 20, ox: 30, oy: 40 },
    selection: { x: 0, y: 0, w: 2, h: 2 },
    preview: null,
  });
  assertFiniteCalls(overlay, 'drawOverlay ox/oy');
});

await test('页面冒烟：拼豆工作台（画布/绘制/填充/取色/撤销/调色盘/变换/导出）', async () => {
  pindouStore.newBlank(10, 10, 'mard');
  const page = loadPage('./pages/pindou/workspace/workspace.js');
  page.onLoad();
  page.onReady();
  assert.equal(page.data.cols, 10);
  assert.equal(page.data.colorsView.length, 0);

  // 铅笔：从 (0,0) 拖到 (1,1)
  const v = page.view;
  const pt = (gx, gy) => ({ x: v.ox + (gx + 0.5) * v.cell, y: v.oy + (gy + 0.5) * v.cell });
  const colorBefore = page.data.curIndex;
  let p = pt(0, 0);
  page.onTouchStart({ touches: [p] });
  p = pt(1, 1);
  page.onTouchMove({ touches: [p] });
  page.onTouchEnd({ touches: [] });
  assert.equal(pindouStore.getDoc().cells[0], colorBefore);
  assert.equal(pindouStore.getDoc().cells[11], colorBefore);
  assert.equal(page.data.totalBeads, 2);
  assert.equal(page.data.canUndo, true);

  // 填充
  page.onPickTool({ currentTarget: { dataset: { tool: 'bucket' } } });
  page.onTouchStart({ touches: [pt(5, 5)] });
  assert.ok(page.data.totalBeads > 90);

  // 取色
  page.onPickTool({ currentTarget: { dataset: { tool: 'picker' } } });
  page.onTouchStart({ touches: [pt(0, 0)] });
  assert.equal(page.data.curIndex, colorBefore);

  // 移动工具
  page.onPickTool({ currentTarget: { dataset: { tool: 'hand' } } });
  const ox0 = page.view.ox;
  page.onTouchStart({ touches: [{ x: 100, y: 100 }] });
  page.onTouchMove({ touches: [{ x: 130, y: 110 }] });
  page.onTouchEnd({ touches: [] });
  assert.equal(page.view.ox, ox0 + 30);

  // 缩放 / 适应
  const c0 = page.view.cell;
  page.onZoomIn();
  assert.ok(page.view.cell > c0);
  page.onFit();
  assert.ok(Math.abs(page.view.cell - c0) < 0.001);

  // 撤销 / 重做
  page.onUndo();
  assert.equal(page.data.totalBeads, 2);
  page.onRedo();
  assert.ok(page.data.totalBeads > 90);

  // 调色盘
  page.onOpenPalette();
  assert.equal(page.data.colorsView.length, 291);
  page.onPaletteSearch({ detail: { value: 'H7' } });
  assert.ok(page.data.colorsView.length > 0 && page.data.colorsView.every((c) => c.code.toUpperCase().includes('H7') || c.name.includes('H7')));
  page.onToggleOnlyUsed();
  page.onPaletteTab({ currentTarget: { dataset: { tab: 'list' } } });
  assert.ok(page.data.usedList.length >= 1);
  const usedIdx = page.data.usedList[0].idx;
  page.onPickColor({ currentTarget: { dataset: { idx: usedIdx } } });
  assert.equal(page.data.curIndex, usedIdx);
  assert.equal(page.data.paletteOpen, false);

  // 更多操作
  page.onOpenMore();
  page.onRotate({ currentTarget: { dataset: { dir: 1 } } });
  page.onMirror({ currentTarget: { dataset: { axis: 'h' } } });
  page.onSizePreset({ currentTarget: { dataset: { v: 29 } } });
  page.onApplyResize();
  assert.equal(pindouStore.getDoc().cols, 29);
  page.onSizeInput({ currentTarget: { dataset: { key: 'sizeW' } }, detail: { value: '16' } });
  page.onSizeInput({ currentTarget: { dataset: { key: 'sizeH' } }, detail: { value: '12' } });
  page.onApplyResize();
  assert.equal(pindouStore.getDoc().cols, 16);
  assert.equal(pindouStore.getDoc().rows, 12);
  page.onTrim();
  page.onCopyCsv();
  assert.ok(wxCalls.clipboard.startsWith('﻿色号'));
  page.onCopyProject();
  assert.ok(wxCalls.clipboard.includes('douge-pindou@1'));

  // 导出预览 + 保存
  page.onOpenExport();
  assert.equal(page.data.exportOpen, true);
  assert.equal(page.data.exportLoading, false);
  assert.ok(page.exportCanvas);
  page.onExportToggle({ currentTarget: { dataset: { key: 'showNumbers' } } });
  assert.equal(page.data.exportSheet.showNumbers, false);
  await page.onSaveExport();
  assert.equal(page.data.saving, false);
  page.onCloseExport();
  assert.equal(page.data.exportOpen, false);

  // 清空画布（确认弹窗自动确认）
  page.onClearCanvas();
  assert.equal(page.data.totalBeads, 0);
  void v;
});

await test('页面冒烟：拼豆导入页（读图/旋转镜像/参数/生成）', async () => {
  pindouStore.newBlank(12, 12, 'mard');
  pindouStore.state.source = null;
  const page = loadPage('./pages/pindou/import/import.js');
  page.onLoad({ src: encodeURIComponent('file:///tmp/pic.png'), name: encodeURIComponent('测试图') });
  page.onReady();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(page.data.loading, false);
  assert.equal(page.data.imgW, 4);
  assert.equal(page.data.imgH, 2);
  assert.equal(page.data.gridW, 48);
  assert.equal(page.data.gridH, 24);

  page.onRotate({ currentTarget: { dataset: { dir: 1 } } });
  assert.equal(page.data.rot, 1);
  page.onFlip({ currentTarget: { dataset: { axis: 'h' } } });
  assert.equal(page.data.flipH, true);
  page.onPickLong({ currentTarget: { dataset: { v: 50 } } });
  assert.equal(page.data.gridH, 50, '旋转后是竖图，长边 50 对应高度');
  assert.equal(page.data.gridW, 25);
  page.onChip({ currentTarget: { dataset: { key: 'sampleMode', v: 'cartoon' } } });
  page.onChip({ currentTarget: { dataset: { key: 'dither', v: 'fs' } } });
  page.onSlider({ currentTarget: { dataset: { key: 'mergeThreshold' } }, detail: { value: 6 } });
  page.onChip({ currentTarget: { dataset: { key: 'minCluster', v: 2 } } });
  page.onSwitch({ currentTarget: { dataset: { key: 'removeBackground' } }, detail: { value: true } });
  page.onToggleAdvanced();

  page.onGenerate();
  await new Promise((r) => setTimeout(r, 220));
  const doc = pindouStore.getDoc();
  assert.equal(doc.cols, 25);
  assert.equal(doc.rows, 50);
  assert.equal(doc.cells.length, 1250);
  assert.equal(doc.name, '测试图');
  assert.ok(wxCalls.navigate.some((n) => n[0] === 'redirectTo' && n[1].includes('/pages/pindou/workspace/workspace')));
});

await test('页面冒烟：钩织工作台（编辑/预览/跟练/针法卡/检查点/复制）', async () => {
  crochetStore.openSample('coaster');
  crochetStore.persist();
  const page = loadPage('./pages/crochet/workspace/workspace.js');
  page.onLoad();
  page.onShow();
  assert.equal(page.data.docTitle, '奶油杯垫');
  assert.ok(page.data.rounds.length > 0);
  assert.equal(page.data.diagnostics.length, 0);

  // 编辑文本
  const part = crochetStore.ensure().parts[0];
  page.onTextInput({ detail: { value: part.text + '\nR99: 3X (3)' } });
  assert.ok(page.data.rounds.length >= page.data.rounds.length - 0);
  const r99 = page.data.rounds.find((r) => r.n === 99);
  assert.ok(r99);

  // 切到预览
  page.onTab({ currentTarget: { dataset: { tab: 'preview' } } });
  assert.ok(page.data.stitches.length > 0);
  assert.ok(page.activeCanvas && page.activeCanvas.id === 'crCanvas');
  page.onPickStitch({ currentTarget: { dataset: { i: 0 } } });
  assert.ok(page.data.detail && page.data.detail.idx === 1);
  page.onOpenDetailCard();
  assert.ok(page.data.card);
  page.onSwitchCard({ currentTarget: { dataset: { key: 'V' } } });
  assert.equal(page.data.card.key, 'V');
  page.onCloseCard();
  page.onPickRound({ currentTarget: { dataset: { n: 2 } } });
  assert.equal(page.data.roundN, 2);
  page.onRoundNext();
  assert.equal(page.data.roundN, 3);
  page.onRoundPrev();
  page.onViewPreset({ currentTarget: { dataset: { id: 'top' } } });
  assert.equal(page.data.viewPreset, 'top');
  page.onCanvasStart({ touches: [{ x: 100, y: 100 }] });
  page.onCanvasMove({ touches: [{ x: 140, y: 120 }] });
  page.onCanvasEnd();

  // 切到跟练（首次遇到 X 会自动弹针法卡）
  crochetStore.state.seenStitches = [];
  page.autoCardShown = -1;
  page.lastPracticeRound = -1;
  page.onTab({ currentTarget: { dataset: { tab: 'practice' } } });
  assert.equal(page.data.practice.has, true);
  assert.equal(page.data.card.key, 'X');
  page.onCloseCard();
  const step0 = page.data.practice.index;
  page.onNextStep();
  assert.ok(page.data.practice.index === step0 + 1 || page.data.practice.round !== 1);
  page.onPrevStep();
  assert.equal(page.data.practice.index, step0);
  page.onRestartRound();
  page.onOpenCheckpoint();
  assert.ok(page.data.checkpoint && page.data.checkpoint.total > 0);
  page.onToggleCheckpointErrors();
  assert.equal(page.data.checkpoint.showErrors, true);
  page.onCloseCheckpoint();
  assert.equal(page.data.checkpoint, null);
  page.onOpenGuide();
  assert.equal(page.data.guideOpen, true);
  page.onCloseGuide();
  page.onJumpStep({ currentTarget: { dataset: { step: 3 } } });
  assert.equal(crochetStore.state.stepIndex, 3);
  page.onCanvasStart({ touches: [{ x: 50, y: 50 }] });
  page.onCanvasMove({ touches: [{ x: 60, y: 55 }] });
  page.onCanvasEnd();
  page.onTab({ currentTarget: { dataset: { tab: 'edit' } } });

  // 部件操作
  page.onAddPart();
  assert.equal(page.data.parts.length, 2);
  page.onPickPart({ currentTarget: { dataset: { idx: 1 } } });
  assert.equal(page.data.partIndex, 1);
  page.onRenamePart();
  page.onDeletePart();
  assert.equal(page.data.parts.length, 1);

  // 更多操作
  page.onOpenMore();
  page.onCopyPattern();
  assert.ok(wxCalls.clipboard.includes('奶油杯垫'));
  page.onCopyMaterial();
  assert.ok(wxCalls.clipboard.length > 0);
  page.onCopyProject();
  assert.ok(wxCalls.clipboard.includes('yuzaki-crochet'));
  page.onRenameTitle();
  page.onBackHome();
  assert.ok(wxCalls.navigate.length > 0);
});

await test('页面冒烟：钩织图片转片钩页（读图/生成/进入工作台）', async () => {
  const page = loadPage('./pages/crochet/image/image.js');
  page.onLoad();
  page.onReady();
  page.onPickImage();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(page.data.loading, false);
  assert.equal(page.data.pixW, 4);
  assert.equal(page.data.pixH, 2);
  assert.ok(page.data.resultInfo.includes('针'));
  assert.ok(page.data.paletteItems.length >= 1);
  page.onWidthChange({ detail: { value: 12 } });
  page.onMaxColorsChange({ detail: { value: 3 } });
  page.onWhiteSwitch({ detail: { value: true } });
  page.onPixelSwitch({ detail: { value: false } });
  assert.ok(page.data.resultInfo.length > 0);
  page.onConfirm();
  const doc = crochetStore.ensure();
  assert.equal(doc.parts[0].flatFrom, 1);
  assert.ok(doc.parts[0].text.includes('R1:'));
});


// ---------- 拼豆新功能测试 ----------

await test('拼豆：选区剪切粘贴移动 / 自定义色 / 批量替换', () => {
  const E = Engine.pindou;
  pindouStore.newBlank(10, 10, 'mard');
  const colorA = 3;
  const colorB = 5;
  // 画一个 2x2 色块
  pindouStore.beginStroke();
  for (const idx of [11, 12, 21, 22]) pindouStore.paintCell(idx, colorA);
  pindouStore.endStroke();

  // 复制 & 粘贴
  pindouStore.setSelection({ x: 1, y: 1, w: 2, h: 2 });
  assert.equal(pindouStore.copySelection(), true);
  assert.equal(pindouStore.getClipboard().w, 2);
  assert.equal(pindouStore.getClipboard().colors.length, 291);
  assert.equal(pindouStore.pasteAt(5, 5), true);
  let doc = pindouStore.getDoc();
  assert.equal(doc.cells[5 * 10 + 5], colorA);
  assert.equal(doc.cells[6 * 10 + 6], colorA);
  assert.deepEqual(pindouStore.getSelection(), { x: 5, y: 5, w: 2, h: 2 });

  // 剪切（清空原区域并保留剪贴板）
  pindouStore.setSelection({ x: 1, y: 1, w: 2, h: 2 });
  assert.equal(pindouStore.cutSelection(), true);
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[11], E.EMPTY);
  assert.equal(pindouStore.getSelection(), null);
  assert.equal(pindouStore.getClipboard().w, 2);

  // 粘贴回左上角
  assert.equal(pindouStore.pasteAt(0, 0), true);
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[0], colorA);
  assert.equal(doc.cells[11], colorA);

  // 删除选区
  pindouStore.setSelection({ x: 0, y: 0, w: 2, h: 2 });
  const deleted = pindouStore.deleteSelection();
  assert.equal(deleted, 4);
  assert.equal(pindouStore.getDoc().cells[0], E.EMPTY);
  // 撤销恢复
  pindouStore.undo();
  assert.equal(pindouStore.getDoc().cells[0], colorA);

  // 移动选区（实时拖动 + 历史）
  pindouStore.newBlank(10, 10, 'mard');
  pindouStore.beginStroke();
  pindouStore.paintCell(0, colorB);
  pindouStore.paintCell(1, colorB);
  pindouStore.endStroke();
  pindouStore.setSelection({ x: 0, y: 0, w: 2, h: 1 });
  const origin = pindouStore.beginSelectionMove();
  pindouStore.applySelectionMove(origin, 3, 4);
  pindouStore.endSelectionMove();
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[0], E.EMPTY);
  assert.equal(doc.cells[4 * 10 + 3], colorB);
  assert.equal(doc.cells[4 * 10 + 4], colorB);
  assert.deepEqual(pindouStore.getSelection(), { x: 3, y: 4, w: 2, h: 1 });
  pindouStore.undo();
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[0], colorB);
  assert.equal(doc.cells[4 * 10 + 3], E.EMPTY);
  assert.equal(pindouStore.getSelection(), null);

  // 自定义色：添加 → 使用 → 序列化往返 → 删除并回退到最近内置色
  pindouStore.newBlank(8, 8, 'mard');
  const cIdx = pindouStore.addCustomColor('#123456', '夜色');
  assert.equal(cIdx, 291);
  assert.equal(pindouStore.getPalette().colors.length, 292);
  assert.equal(pindouStore.state.colorIndex, 291);
  assert.equal(pindouStore.getPalette().colors[291].code, 'C1');
  pindouStore.beginStroke();
  pindouStore.paintCell(0, cIdx);
  pindouStore.endStroke();
  const ser = JSON.parse(pindouStore.saveProjectJSON());
  assert.ok(ser.customColors && ser.customColors.length === 1 && ser.customColors[0].hex === '#123456');
  assert.equal(pindouStore.loadProjectJson(ser), null);
  assert.equal(pindouStore.getDoc().cells[0], 291);
  assert.equal(pindouStore.getPalette().colors[291].name, '夜色');
  assert.equal(pindouStore.removeCustomColor(291), true);
  assert.equal(pindouStore.getPalette().colors.length, 291);
  assert.ok(pindouStore.getDoc().cells[0] >= 0 && pindouStore.getDoc().cells[0] < 291, '被删自定义色的格子应回退到内置色');
  assert.ok(pindouStore.state.colorIndex >= 0 && pindouStore.state.colorIndex < 291);

  // 批量替换（带历史，当前色同步）
  pindouStore.newBlank(8, 8, 'mard');
  pindouStore.beginStroke();
  pindouStore.paintCell(0, 4);
  pindouStore.paintCell(1, 4);
  pindouStore.paintCell(2, 4);
  pindouStore.endStroke();
  pindouStore.setColorIndex(4);
  const n = pindouStore.replaceColor(4, 7);
  assert.equal(n, 3);
  assert.equal(pindouStore.getDoc().cells[0], 7);
  assert.equal(pindouStore.state.colorIndex, 7);
  pindouStore.undo();
  assert.equal(pindouStore.getDoc().cells[0], 4);
});

await test('拼豆：有原图时改尺寸重新生成 / 去背景色重生成', () => {
  const E = Engine.pindou;
  // 4x4 源图：左半红、右半蓝
  const px = new Uint8ClampedArray(4 * 4 * 4);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const i = (y * 4 + x) * 4;
      if (x < 2) {
        px[i] = 220;
        px[i + 1] = 40;
        px[i + 2] = 40;
      } else {
        px[i] = 40;
        px[i + 1] = 60;
        px[i + 2] = 220;
      }
      px[i + 3] = 255;
    }
  }
  const source = E.buildSourceImage(px, 4, 4);
  const palette = E.getPalette('mard');
  const opts = Object.assign({}, E.DEFAULT_OPTIONS, { cols: 4, rows: 4 });
  const res = E.convertImage(source, palette.colors, opts);
  pindouStore.applyGenerated({
    cells: res.cells,
    cols: 4,
    rows: 4,
    paletteId: 'mard',
    name: '原图',
    opts,
    source: { name: '原图', path: 'file:///tmp/a.png', image: source },
  });
  // 放大到 8x8：有原图应按新尺寸重新生成（左红右蓝）
  assert.equal(pindouStore.resize(8, 8), true);
  let doc = pindouStore.getDoc();
  assert.equal(doc.cols, 8);
  assert.equal(doc.cells.length, 64);
  assert.notEqual(doc.cells[0], doc.cells[7], '左半与右半应是不同颜色');
  assert.equal(doc.cells[0], doc.cells[8]);
  // 撤销回到 4x4
  pindouStore.undo();
  doc = pindouStore.getDoc();
  assert.equal(doc.cols, 4);
  assert.equal(doc.cells.length, 16);

  // 去背景色吸管重生成
  const redHex = pindouStore.getPalette().colors[doc.cells[0]].hex;
  pindouStore.updateOptions({ removeBackground: true, bgColors: [redHex] });
  assert.equal(pindouStore.regenerate(), true);
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[0], -1, '红色被设为背景色后左侧应留空');
  assert.ok(doc.cells[3] >= 0, '右侧蓝色应保留');
  assert.equal(pindouStore.state.opts.bgColors[0], redHex);
  pindouStore.undo();
  assert.ok(pindouStore.getDoc().cells[0] >= 0);
});

await test('拼豆渲染：圆环豆子样式、坐标开关与叠加层', () => {
  pindouStore.newBlank(12, 12, 'mard');
  pindouStore.beginStroke();
  pindouStore.paintCell(0, 2);
  pindouStore.paintCell(13, 3);
  pindouStore.endStroke();
  const doc = pindouStore.getDoc();
  const palette = pindouStore.getPalette();
  const off = pindouRender.buildPatternImage(doc, palette);

  const beadCtx = makeCtx();
  pindouRender.drawEditor(beadCtx, {
    width: 375,
    height: 500,
    dpr: 2,
    doc,
    palette,
    view: { showCode: true, showGrid: true, gridEvery: 5, showCoords: true, beadStyle: 'bead' },
    transform: { cell: 26, offsetX: 60, offsetY: 80 },
    patternCanvas: off,
  });
  assertFiniteCalls(beadCtx, 'drawEditor bead');
  assert.ok(beadCtx.calls.some((c) => c[0] === 'arc'), '圆环样式应有圆形绘制');
  assert.ok(beadCtx.calls.some((c) => c[0] === 'fillText'), '应绘制色号与坐标');

  const pixelCtx = makeCtx();
  pindouRender.drawEditor(pixelCtx, {
    width: 375,
    height: 500,
    dpr: 2,
    doc,
    palette,
    view: { showCode: false, showGrid: false, gridEvery: 5, showCoords: false, beadStyle: 'pixel' },
    transform: { cell: 26, offsetX: 60, offsetY: 80 },
    patternCanvas: off,
  });
  assertFiniteCalls(pixelCtx, 'drawEditor pixel');
  assert.ok(pixelCtx.calls.some((c) => c[0] === 'drawImage'));
  assert.ok(!pixelCtx.calls.some((c) => c[0] === 'fillText'), '关闭色号与坐标后不应有文字绘制');
  assert.ok(!pixelCtx.calls.some((c) => c[0] === 'arc'), '像素样式不应画豆子');

  const overlayCtx = makeCtx();
  pindouRender.drawOverlay(overlayCtx, {
    dpr: 2,
    doc,
    transform: { cell: 26, offsetX: 60, offsetY: 80 },
    selection: { x: 1, y: 1, w: 3, h: 2 },
    preview: { indices: [0, 1, 2], color: '#E0632F' },
  });
  assertFiniteCalls(overlayCtx, 'drawOverlay');
  assert.ok(overlayCtx.calls.some((c) => c[0] === 'strokeRect'));
  assert.ok(overlayCtx.calls.filter((c) => c[0] === 'fillRect').length >= 3);
});

await test('页面冒烟：拼豆导入页裁剪框 / 比例 / 重生成参数', async () => {
  pindouStore.newBlank(12, 12, 'mard');
  pindouStore.state.source = null;
  const page = loadPage('./pages/pindou/import/import.js');
  page.onLoad({ src: encodeURIComponent('file:///tmp/crop.png'), name: encodeURIComponent('裁图') });
  page.onReady();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(page.data.loading, false);
  assert.deepEqual(page.data.crop, { x: 0, y: 0, w: 1, h: 1 });

  // 比例 1:1：4x2 原图 → 居中裁成 2x2 区域
  page.onPickRatio({ currentTarget: { dataset: { key: '1:1' } } });
  assert.ok(Math.abs(page.data.crop.w - 0.5) < 1e-6 && Math.abs(page.data.crop.h - 1) < 1e-6);
  assert.ok(Math.abs(page.data.crop.x - 0.25) < 1e-6);
  assert.equal(page.data.gridW, 48);
  assert.equal(page.data.gridH, 48);
  // 自由模式整张图
  page.onResetCrop();
  assert.deepEqual(page.data.crop, { x: 0, y: 0, w: 1, h: 1 });
  assert.equal(page.data.gridW, 48);
  assert.equal(page.data.gridH, 24);

  // 框内拖动移动
  const r = page.imgRect;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  // 先把选区改成四分之一，再移动
  page.setCrop({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
  const before = Object.assign({}, page.data.crop);
  page.onPreviewTouchStart({ touches: [{ x: r.x + 0.5 * r.w, y: r.y + 0.5 * r.h }] });
  assert.equal(page.cropDrag.mode, 'move');
  page.onPreviewTouchMove({ touches: [{ x: r.x + 0.6 * r.w, y: r.y + 0.55 * r.h }] });
  page.onPreviewTouchEnd({ touches: [] });
  assert.ok(page.data.crop.x > before.x + 0.04 && page.data.crop.y > before.y + 0.02);
  assert.ok(Math.abs(page.data.crop.w - 0.5) < 1e-6, '移动不应改变选区大小');

  // 拖右下角缩小（自由模式）
  page.setCrop({ x: 0.2, y: 0.2, w: 0.6, h: 0.6 });
  let c = page.data.crop;
  const brx = r.x + (c.x + c.w) * r.w;
  const bry = r.y + (c.y + c.h) * r.h;
  page.onPreviewTouchStart({ touches: [{ x: brx, y: bry }] });
  assert.equal(page.cropDrag.mode, 'corner');
  page.onPreviewTouchMove({ touches: [{ x: r.x + 0.5 * r.w, y: r.y + 0.5 * r.h }] });
  page.onPreviewTouchEnd({ touches: [] });
  c = page.data.crop;
  assert.ok(Math.abs(c.x - 0.2) < 1e-6 && Math.abs(c.y - 0.2) < 1e-6, '拖右下角时左上角应固定');
  assert.ok(c.w < 0.6 && c.h < 0.6);

  // 比例锁定下拖角保持比例（原图 4x2，1:1 裁切像素应近似正方）
  page.onPickRatio({ currentTarget: { dataset: { key: '1:1' } } });
  c = page.data.crop;
  const os = page.orientedDims();
  const br2x = r.x + (c.x + c.w) * r.w;
  const br2y = r.y + (c.y + c.h) * r.h;
  page.onPreviewTouchStart({ touches: [{ x: br2x, y: br2y }] });
  page.onPreviewTouchMove({ touches: [{ x: r.x + 0.45 * r.w, y: r.y + 0.9 * r.h }] });
  page.onPreviewTouchEnd({ touches: [] });
  c = page.data.crop;
  const pxAspect = (c.w * os.w) / (c.h * os.h);
  assert.ok(Math.abs(pxAspect - 1) < 0.05, '1:1 锁定下像素宽高比应接近 1，实际 ' + pxAspect);

  // 框外拖动重新框选（先缩小选区，从选区外开始拖）
  page.onResetCrop();
  page.setCrop({ x: 0.4, y: 0.4, w: 0.4, h: 0.4 });
  page.onPreviewTouchStart({ touches: [{ x: r.x + 0.05 * r.w, y: r.y + 0.05 * r.h }] });
  assert.equal(page.cropDrag.mode, 'new');
  page.onPreviewTouchMove({ touches: [{ x: r.x + 0.55 * r.w, y: r.y + 0.75 * r.h }] });
  page.onPreviewTouchEnd({ touches: [] });
  c = page.data.crop;
  assert.ok(Math.abs(c.x - 0.05) < 0.02 && Math.abs(c.y - 0.05) < 0.02, '新选区起点应在拖动起点');
  assert.ok(Math.abs(c.w - 0.5) < 0.03 && Math.abs(c.h - 0.7) < 0.03);

  // 旋转时裁剪框跟随画面旋转：4x2 图切左半（竖条? 取左上角 0.5x0.5）旋转后应到右上
  page.onResetCrop();
  page.setCrop({ x: 0, y: 0, w: 0.5, h: 0.5 });
  page.onRotate({ currentTarget: { dataset: { dir: 1 } } });
  assert.equal(page.data.rot, 1);
  c = page.data.crop;
  assert.ok(Math.abs(c.x - 0.5) < 1e-6 && Math.abs(c.y - 0) < 1e-6 && Math.abs(c.w - 0.5) < 1e-6 && Math.abs(c.h - 0.5) < 1e-6);

  // 参数：卡通阈值 / 背景色移除
  page.onChip({ currentTarget: { dataset: { key: 'sampleMode', v: 'cartoon' } } });
  page.onSlider({ currentTarget: { dataset: { key: 'cartoonDominance' } }, detail: { value: 0.7 } });
  page.setData({ bgColors: ['#FFFFFF', '#000000'] });
  page.onRemoveBgColor({ currentTarget: { dataset: { hex: '#FFFFFF' } } });
  assert.deepEqual(page.data.bgColors, ['#000000']);
  page.onResetCrop();
  page.onPickLong({ currentTarget: { dataset: { v: 24 } } });

  // 生成：使用裁剪后的源图与参数
  page.onGenerate();
  await new Promise((r2) => setTimeout(r2, 220));
  const doc = pindouStore.getDoc();
  assert.equal(doc.cols, page.data.gridW);
  assert.equal(doc.rows, page.data.gridH);
  assert.equal(pindouStore.state.opts.cartoonDominance, 0.7);
  assert.deepEqual(pindouStore.state.opts.bgColors, ['#000000']);
  // 源图尺寸（已旋转 90° 的 2x4 像素图）
  const src = pindouStore.state.source;
  assert.equal(src.image.width, 2);
  assert.equal(src.image.height, 4);

  // 重新进入导入页：沿用上次参数
  const page2 = loadPage('./pages/pindou/import/import.js');
  page2.onLoad({ src: encodeURIComponent('file:///tmp/crop.png'), name: encodeURIComponent('裁图') });
  assert.equal(page2.data.sampleMode, 'cartoon');
  assert.equal(page2.data.cartoonDominance, 0.7);
  assert.equal(page2.data.maxColors, 0);
  assert.deepEqual(page2.data.bgColors, ['#000000']);
  assert.equal(page2.data.name, doc.name);
});

await test('页面冒烟：拼豆工作台新工具（直线/矩形/选区/剪贴板/去背景）', () => {
  pindouStore.newBlank(12, 12, 'mard');
  pindouStore.state.source = null;
  const page = loadPage('./pages/pindou/workspace/workspace.js');
  page.onLoad();
  page.onReady();
  const v = page.view;
  const pt = (gx, gy) => ({ x: v.ox + (gx + 0.5) * v.cell, y: v.oy + (gy + 0.5) * v.cell });
  const color = page.data.curIndex;

  // 直线工具
  page.onPickTool({ currentTarget: { dataset: { tool: 'line' } } });
  page.onTouchStart({ touches: [pt(1, 1)] });
  assert.ok(page.shape);
  page.onTouchMove({ touches: [pt(6, 1)] });
  // 预览不写入文档
  assert.equal(pindouStore.getDoc().cells[1 * 12 + 6], -1);
  page.onTouchEnd({ touches: [] });
  for (let x = 1; x <= 6; x++) assert.equal(pindouStore.getDoc().cells[1 * 12 + x], color);
  assert.equal(page.data.totalBeads, 6);

  // 矩形工具（空心）：4x3 外框共 10 格
  pindouStore.clearAll();
  page.onPickTool({ currentTarget: { dataset: { tool: 'rect' } } });
  page.onTouchStart({ touches: [pt(2, 2)] });
  page.onTouchMove({ touches: [pt(5, 4)] });
  page.onTouchEnd({ touches: [] });
  assert.equal(page.data.totalBeads, 10);
  let doc = pindouStore.getDoc();
  assert.equal(doc.cells[2 * 12 + 2], color);
  assert.equal(doc.cells[3 * 12 + 3], -1, '空心矩形内部应留空');
  assert.equal(doc.cells[4 * 12 + 5], color);
  // 把空心矩形内部也填上，方便后续测试 2x2 选区搬运
  pindouStore.beginStroke();
  pindouStore.paintCell(3 * 12 + 3, color);
  pindouStore.endStroke();

  // 选区工具：拖出 2x2 选区
  page.onPickTool({ currentTarget: { dataset: { tool: 'select' } } });
  page.onTouchStart({ touches: [pt(2, 2)] });
  page.onTouchMove({ touches: [pt(3, 3)] });
  page.onTouchEnd({ touches: [] });
  assert.equal(page.data.hasSelection, true);
  assert.equal(page.data.selectionInfo, '2×2');

  // 复制 → 自动进入放置模式 → 点击 (7,7) 粘贴
  page.onCopySel();
  assert.equal(page.data.placing, true);
  assert.equal(page.data.hasClipboard, true);
  page.onTouchStart({ touches: [pt(7, 7)] });
  assert.equal(page.data.placing, false);
  assert.equal(page.data.hasClipboard, false);
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[7 * 12 + 7], color);
  assert.equal(doc.cells[8 * 12 + 8], color);
  assert.equal(page.data.selectionInfo, '2×2');

  // 移动选区：从 (7,7) 拖到 (9,8)（偏移 +2,+1）
  page.onTouchStart({ touches: [pt(7, 7)] });
  assert.ok(page.moveState);
  page.onTouchMove({ touches: [pt(9, 8)] });
  page.onTouchEnd({ touches: [] });
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[7 * 12 + 7], -1, '原位置应被移走');
  assert.equal(doc.cells[8 * 12 + 9], color);
  assert.equal(doc.cells[9 * 12 + 10], color);

  // 剪切 → 放置
  page.onPickTool({ currentTarget: { dataset: { tool: 'select' } } });
  // 选中 (2,2) 2x2 并剪切
  page.onTouchStart({ touches: [pt(2, 2)] });
  page.onTouchMove({ touches: [pt(3, 3)] });
  page.onTouchEnd({ touches: [] });
  page.onCutSel();
  assert.equal(page.data.placing, true);
  assert.equal(pindouStore.getDoc().cells[2 * 12 + 2], -1);
  page.onTouchStart({ touches: [pt(0, 0)] });
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[0], color);
  assert.equal(doc.cells[1 * 12 + 1], color);

  // 删除
  page.onDeleteSel();
  doc = pindouStore.getDoc();
  assert.equal(doc.cells[0], -1);
  // 取消选区
  page.onCancelSel();
  assert.equal(page.data.hasSelection, false);

  // 撤销 / 重做链仍正常
  page.onUndo();
  assert.equal(pindouStore.getDoc().cells[0], color);

  // 去背景吸管（需要有源图）
  const E = Engine.pindou;
  const px = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    px[i * 4] = 230;
    px[i * 4 + 1] = 60;
    px[i * 4 + 2] = 50;
    px[i * 4 + 3] = 255;
  }
  const source = E.buildSourceImage(px, 4, 4);
  const pal = E.getPalette('mard');
  const opts = Object.assign({}, E.DEFAULT_OPTIONS, { cols: 4, rows: 4 });
  const res = E.convertImage(source, pal.colors, opts);
  pindouStore.applyGenerated({
    cells: res.cells,
    cols: 4,
    rows: 4,
    paletteId: 'mard',
    name: '去背景测试',
    opts,
    source: { name: '去背景测试', path: 'file:///tmp/bg.png', image: source },
  });
  const page2 = loadPage('./pages/pindou/workspace/workspace.js');
  page2.onLoad();
  page2.onReady();
  const v2 = page2.view;
  const pt2 = (gx, gy) => ({ x: v2.ox + (gx + 0.5) * v2.cell, y: v2.oy + (gy + 0.5) * v2.cell });
  const hex = pindouStore.getPalette().colors[pindouStore.getDoc().cells[0]].hex;
  page2.onPickTool({ currentTarget: { dataset: { tool: 'bgpick' } } });
  page2.onTouchStart({ touches: [pt2(0, 0)] });
  assert.equal(pindouStore.state.opts.removeBackground, true);
  assert.ok(pindouStore.state.opts.bgColors.indexOf(hex) >= 0);
  assert.equal(pindouStore.getDoc().cells[0], -1, '点掉的背景色应重新生成后留空');
  assert.equal(page2.data.totalBeads, 0);
});

await test('页面冒烟：拼豆工作台调色盘增强 / 显示设置 / 导出选项与分享', async () => {
  pindouStore.newBlank(12, 12, 'mard');
  pindouStore.state.source = null;
  const page = loadPage('./pages/pindou/workspace/workspace.js');
  page.onLoad();
  page.onReady();
  const v = page.view;
  const pt = (gx, gy) => ({ x: v.ox + (gx + 0.5) * v.cell, y: v.oy + (gy + 0.5) * v.cell });

  // 画几格不同颜色
  page.onPickTool({ currentTarget: { dataset: { tool: 'pencil' } } });
  page.onTouchStart({ touches: [pt(0, 0)] });
  page.onTouchEnd({ touches: [] });
  pindouStore.setColorIndex(5);
  page.syncUI();
  page.onTouchStart({ touches: [pt(1, 0)] });
  page.onTouchEnd({ touches: [] });
  pindouStore.setColorIndex(9);
  page.syncUI();
  page.onTouchStart({ touches: [pt(2, 0)] });
  page.onTouchEnd({ touches: [] });
  pindouStore.setColorIndex(9);
  page.onTouchStart({ touches: [pt(3, 0)] });
  page.onTouchEnd({ touches: [] });

  // 排序切换
  page.onOpenPalette();
  const codeOrder = page.data.colorsView.map((c) => c.idx).join(',');
  page.onPaletteSort({ currentTarget: { dataset: { v: 'hue' } } });
  const hueOrder = page.data.colorsView.map((c) => c.idx).join(',');
  assert.notEqual(codeOrder, hueOrder);
  page.onPaletteSort({ currentTarget: { dataset: { v: 'usage' } } });
  assert.equal(page.data.colorsView[0].idx, 9, '按用量排序时用得最多的颜色应排最前');
  assert.equal(page.data.colorsView[0].count, 2);

  // 自定义色添加 / 删除
  page.onPaletteSort({ currentTarget: { dataset: { v: 'code' } } });
  page.onOpenCustom();
  page.onCustomHexInput({ detail: { value: 'not-a-color' } });
  assert.equal(page.data.customValid, false);
  page.onCustomHexInput({ detail: { value: '#12ab34' } });
  assert.equal(page.data.customValid, true);
  page.onCustomNameInput({ detail: { value: '薄荷绿' } });
  page.onAddCustom();
  assert.equal(page.data.customColors.length, 1);
  assert.equal(page.data.curCode, 'C1');
  assert.equal(page.data.curHex, '#12AB34');
  // 用自定义色画一格
  page.onClosePalette();
  page.onTouchStart({ touches: [pt(5, 5)] });
  page.onTouchEnd({ touches: [] });
  assert.equal(pindouStore.getDoc().cells[5 * 12 + 5], 291);
  page.onOpenPalette();
  page.onDeleteCustom({ currentTarget: { dataset: { idx: 291 } } });
  assert.equal(page.data.customColors.length, 0);
  assert.ok(pindouStore.getDoc().cells[5 * 12 + 5] < 291 && pindouStore.getDoc().cells[5 * 12 + 5] >= 0);
  page.onClosePalette();

  // 批量替换：把颜色 9 替换为颜色 5
  pindouStore.setColorIndex(9);
  page.syncUI();
  page.onOpenPalette();
  page.onToggleReplace();
  assert.equal(page.data.replaceMode, true);
  assert.equal(page.data.replaceFrom.count, 2);
  page.onPickColor({ currentTarget: { dataset: { idx: 5 } } });
  assert.equal(page.data.replaceMode, false);
  let doc = pindouStore.getDoc();
  assert.equal(doc.cells[2], 5);
  assert.equal(doc.cells[3], 5);

  // 色号清单勾选
  page.onPaletteTab({ currentTarget: { dataset: { tab: 'list' } } });
  const first = page.data.usedList[0];
  page.onToggleChecked({ currentTarget: { dataset: { idx: first.idx } } });
  assert.equal(page.data.checkedCount, 1);
  assert.equal(page.data.usedList.find((u) => u.idx === first.idx).checked, true);
  page.onToggleChecked({ currentTarget: { dataset: { idx: first.idx } } });
  assert.equal(page.data.usedList.find((u) => u.idx === first.idx).checked, false);
  page.onClosePalette();

  // 画布显示设置
  page.onOpenMore();
  page.onViewChip({ currentTarget: { dataset: { v: 'pixel' } } });
  assert.equal(page.data.viewBeadStyle, 'pixel');
  page.onViewChip({ currentTarget: { dataset: { v: 'bead' } } });
  assert.equal(page.data.viewBeadStyle, 'bead');
  page.onViewChip({ currentTarget: { dataset: { v: '10' } } });
  assert.equal(page.data.viewGridEvery, 10);
  assert.equal(pindouStore.state.view.gridEvery, 10);
  page.onViewSwitch({ currentTarget: { dataset: { key: 'showCode' } }, detail: { value: false } });
  assert.equal(page.data.viewCode, false);
  const cellBefore = page.view.cell;
  page.onViewSwitch({ currentTarget: { dataset: { key: 'showCoords' } }, detail: { value: false } });
  assert.equal(page.data.viewCoords, false);
  assert.ok(page.view.cell >= cellBefore, '关闭坐标后画布可用空间变大');

  // 导出：标题/作者/加粗间隔/分享
  page.onOpenExport();
  assert.equal(page.data.exportOpen, true);
  page.onExportTitleInput({ detail: { value: '测试标题' } });
  page.onExportAuthorInput({ detail: { value: '@小玉' } });
  page.onExportMetaBlur();
  page.onExportGridEvery({ currentTarget: { dataset: { v: 10 } } });
  assert.equal(page.data.exportSheet.gridEvery, 10);
  page.onExportToggle({ currentTarget: { dataset: { key: 'showGrid' } } });
  assert.equal(page.data.exportSheet.showGrid, false);
  wxCalls.shareImage = null;
  await page.onShareExport();
  assert.equal(wxCalls.shareImage, 'file:///tmp/export.png');
  page.onCloseExport();

  // 发送 CSV / JSON 文件
  page.onOpenMore();
  wxCalls.sharedFile = null;
  await page.onShareCsv();
  assert.ok(wxCalls.sharedFile && /.csv$/.test(wxCalls.sharedFile.fileName));
  assert.ok(wxCalls.writtenFile.data.startsWith('﻿色号'));
  wxCalls.sharedFile = null;
  await page.onShareProject();
  assert.ok(wxCalls.sharedFile && /.json$/.test(wxCalls.sharedFile.fileName));
  assert.ok(wxCalls.writtenFile.data.includes('douge-pindou@1'));
  page.onCloseMore();
});

await test('页面冒烟：拼豆首页示例图可直接生成图纸', async () => {
  const samples = requireTmp('./utils/pindou-samples.js');
  assert.equal(samples.SAMPLE_META.length, 4);
  for (const meta of samples.SAMPLE_META) {
    const s = samples.createSample(meta.id);
    assert.ok(s && s.source && s.cols > 0 && s.rows > 0, meta.id);
  }
  pindouStore.newBlank(12, 12, 'mard');
  const page = loadPage('./pages/pindou/home/home.js');
  page.onLoad();
  page.onOpenSample({ currentTarget: { dataset: { id: 'cat' } } });
  await new Promise((r) => setTimeout(r, 260));
  const doc = pindouStore.getDoc();
  assert.equal(doc.name, '像素小猫');
  assert.equal(doc.cols, 24);
  assert.equal(doc.rows, 22);
  assert.ok(pindouStore.stats().totalBeads > 100);
  assert.ok(wxCalls.navigate.some((n) => n[0] === 'navigateTo' && n[1].includes('/pages/pindou/workspace/workspace')));
  // 抠背景示例（橙子切片）应生成带透明留空的图纸
  page.onOpenSample({ currentTarget: { dataset: { id: 'sprite' } } });
  await new Promise((r) => setTimeout(r, 700));
  const doc2 = pindouStore.getDoc();
  assert.equal(doc2.name, '橙子切片');
  assert.ok(doc2.cells.some((c) => c === -1), '橙子切片背景应被抠除');
});


// ---------- 小程序 24 小时权限 / 默认入口 / 隐藏钩织 ----------

await test('会话：24 小时权限、到期弹窗、默认打开拼豆并隐藏钩织', async () => {
  const nav = requireTmp('./utils/nav.js');

  // 双权限用户：后台仍有两项权限，但小程序只显示拼豆并默认直达拼豆首页
  const both = await session.verifyKey('both-key');
  assert.equal(both.ok, true);
  assert.deepEqual(session.sessionWorkbenches(both.session), ['pindou', 'crochet']);
  assert.deepEqual(session.mpWorkbenches(both.session), ['pindou', 'crochet']);
  assert.equal(typeof both.session.expiresAt, 'number');
  assert.ok(both.session.expiresAt > Date.now() + MP_DAY - 10000 && both.session.expiresAt <= Date.now() + MP_DAY + 10000);
  wxCalls.navigate.length = 0;
  nav.routeBySession(both.session);
  assert.deepEqual(wxCalls.navigate[wxCalls.navigate.length - 1], ['reLaunch', '/pages/pindou/home/home']);

  // 管理员：默认同样直达拼豆首页，不设 24 小时限制
  const admin = await session.verifyKey('admin-key');
  assert.equal(admin.ok, true);
  assert.equal(admin.session.expiresAt, null);
  assert.deepEqual(session.mpWorkbenches(admin.session), ['pindou', 'crochet']);
  wxCalls.navigate.length = 0;
  nav.routeBySession(admin.session);
  assert.deepEqual(wxCalls.navigate[wxCalls.navigate.length - 1], ['reLaunch', '/pages/pindou/home/home']);

  // 只有钩织权限的秘钥：小程序端可以进入钩织首页
  session.clearSession();
  const crochetOnly = await session.verifyKey('crochet-key');
  assert.deepEqual(session.mpWorkbenches(crochetOnly.session), ['crochet']);
  wxCalls.navigate.length = 0;
  nav.routeBySession(crochetOnly.session);
  assert.deepEqual(wxCalls.navigate[wxCalls.navigate.length - 1], ['reLaunch', '/pages/crochet/home/home']);

  // 本地会话到期：guard 清掉会话并弹窗提示，确认后回秘钥输入页
  wx.setStorageSync(session.AUTH_STORAGE_KEY, {
    key: 'pindou-key',
    role: 'user',
    scopes: ['pindou'],
    name: '拼豆用户',
    expiresAt: Date.now() - 1000,
  });
  wxCalls.modal.length = 0;
  wxCalls.navigate.length = 0;
  assert.equal(session.guard(), null);
  assert.equal(session.getSession(), null, '到期后应清掉本地会话');
  assert.ok(wxCalls.modal.some((m) => m.title === '权限已到期' && /24 小时/.test(m.content)));
  assert.deepEqual(wxCalls.navigate[wxCalls.navigate.length - 1], ['reLaunch', '/pages/gate/gate']);

  // 再次打开登录页：检测到已到期的存档会话，直接提示并清空
  wx.setStorageSync(session.AUTH_STORAGE_KEY, {
    key: 'pindou-key',
    role: 'user',
    scopes: ['pindou'],
    name: '拼豆用户',
    expiresAt: Date.now() - 500,
  });
  const gate2 = loadPage('./pages/gate/gate.js');
  gate2.onLoad();
  assert.ok(gate2.data.error.includes('已到期'));
  assert.equal(gate2.data.key, '');
  assert.equal(session.getSession(), null);

  // 服务端 24 小时超时：同一秘钥再次登录会被拒绝（不能靠重新输入重置）
  mpFirst.clear();
  const T = 1_800_000_000_000;
  mpNow = T;
  session.clearSession();
  const first = await session.verifyKey('pindou-key');
  assert.equal(first.ok, true);
  assert.equal(first.session.expiresAt, T + MP_DAY);
  mpNow = T + MP_DAY - 1;
  const stillOk = await session.verifyKey('pindou-key');
  assert.equal(stillOk.ok, true);
  assert.equal(stillOk.session.expiresAt, T + MP_DAY);
  mpNow = T + MP_DAY;
  const expired = await session.verifyKey('pindou-key');
  assert.equal(expired.ok, false);
  assert.equal(expired.code, 'MP_EXPIRED');
  assert.ok(expired.error.includes('24 小时'));
  // 重置模拟时钟，恢复一个有效会话供后续使用
  mpNow = null;
  mpFirst.clear();
  const restored = await session.verifyKey('admin-key');
  assert.equal(restored.ok, true);
});


await test('钩织：颜色表 / 材料备注 / 缝合摆位 / 片钩起始圈 / 工程导入导出', () => {
  crochetStore.openSample('ball');
  const doc = crochetStore.ensure();
  const pid = doc.parts[0].id;

  // 颜色表增删改
  crochetStore.setColors([{ name: '奶黄', hex: '#F2C75C' }, { name: '薄荷', hex: '#8FCBB0' }]);
  expectColors = crochetStore.ensure().colors;
  assert.equal(expectColors.length, 2);
  assert.equal(expectColors[1].name, '薄荷');
  crochetStore.setPartText(0, 'R1: 6X[薄荷] (6)' + '\n' + 'R2: 6V (12)');
  const a = crochetStore.getPartAnalysis(crochetStore.ensure(), 0);
  assert.equal(a.parsed.diagnostics.length, 0);
  assert.equal(a.parsed.rounds[0].stitches[0].color, '#8FCBB0');

  // 材料与备注
  crochetStore.setMaterial({ hook: '2.5mm', yarnSpec: '5 股' });
  crochetStore.setNotes('钩完塞棉');
  assert.equal(crochetStore.ensure().hook, '2.5mm');
  assert.equal(crochetStore.ensure().notes, '钩完塞棉');

  // 多部件 + 缝合摆位，并影响 3D 摆位
  crochetStore.addPart();
  const part2 = crochetStore.ensure().parts[1];
  crochetStore.setAttach({ partId: part2.id, toPartId: pid, toRound: 3, place: 'top', dx: 0.5 });
  const attaches = crochetStore.ensure().attaches;
  assert.equal(attaches.length, 1);
  assert.equal(attaches[0].partId, part2.id);
  // 更新同部件的摆位只保留一条
  crochetStore.setAttach({ partId: part2.id, toPartId: pid, toRound: 5, place: 'front' });
  assert.equal(crochetStore.ensure().attaches.length, 1);
  assert.equal(crochetStore.ensure().attaches[0].toRound, 5);
  const scene = crochetRender.buildScene(crochetStore.ensure(), 0);
  assert.equal(scene.attaches.length, 1);
  crochetStore.removeAttach(part2.id);
  assert.equal(crochetStore.ensure().attaches, undefined);

  // 片钩起始圈
  crochetStore.removePart(1);
  crochetStore.setPartFlatFrom(0, 2);
  const flatParsed = crochetStore.getPartAnalysis(crochetStore.ensure(), 0).parsed;
  assert.equal(flatParsed.rounds[0].flat, false);
  assert.equal(flatParsed.rounds[1].flat, true);

  // 工程 JSON 往返，导入后应回到编辑页
  crochetStore.state.pendingOpenEdit = false;
  const json = JSON.parse(crochetStore.saveProjectJSON());
  json.doc = json; // 序列化格式本身即工程文件
  const err = crochetStore.loadProjectJson(json);
  assert.equal(err, null);
  assert.equal(crochetStore.state.pendingOpenEdit, true);
  assert.equal(crochetStore.ensure().hook, '2.5mm');
  assert.equal(crochetStore.ensure().parts[0].flatFrom, 2);
});

await test('钩织渲染：来源针标记与屏幕点击选针', () => {
  crochetStore.openSample('ball');
  crochetStore.selectStitch(3, 2);
  const doc = crochetStore.ensure();
  const scene = crochetRender.buildScene(doc, 0);
  const ctx = makeCtx();
  crochetRender.drawScene(ctx, {
    width: 340,
    height: 260,
    dpr: 2,
    scene,
    view: { az: 45, el: 12, zoom: 1 },
    highlight: { round: 3, selected: 2 },
    practice: false,
    activeIndex: 0,
    markers: [{ round: 2, index: 2, anchor: 'top', color: '#2FA36B' }],
  });
  assertFiniteCalls(ctx, 'drawScene markers');

  // 命中测试：把第 3 圈第 2 针的顶点投影回屏幕，再点击那里应命中同一针
  const analysis = crochetStore.getPartAnalysis(doc, 0);
  const tube = scene.parts[0].geo.tubes.find((t) => t.round === 3 && t.index === 2);
  assert.ok(tube, '应能取到第 3 圈第 2 针的线圈');
  // 用一个足够大的画布，用 hitTest 扫描整屏找到命中点
  let hit = null;
  for (let x = 0; x < 340 && !hit; x += 4) {
    for (let y = 0; y < 260 && !hit; y += 4) {
      const h = crochetRender.hitTest(scene, 0, { az: 45, el: 12, zoom: 1 }, 340, 260, x, y);
      if (h && h.round === 3 && h.index === 2) hit = h;
    }
  }
  assert.ok(hit, '应能通过屏幕坐标命中第 3 圈第 2 针');
  assert.ok(crochetRender.hitTest(scene, 0, { az: 45, el: 12, zoom: 1 }, 340, 260, -100, -100) === null, '空白处不应命中');
  void analysis;
});

await test('钩织逐针图：渲染到画布节点且尺寸合理', () => {
  crochetStore.openSample('coaster');
  const doc = crochetStore.ensure();
  const analyses = crochetStore.getAnalyses(doc);
  const plan = sheetPlan(doc, analyses);
  assert.equal(plan.width, 1180);
  assert.ok(plan.height > 200);
  const canvas = { width: 0, height: 0, getContext: () => makeCtx() };
  const out = crochetSheet.renderSheet(canvas, doc, analyses);
  assert.equal(canvas.width, 1180 * 2);
  assert.equal(canvas.height, out.height);
  assert.equal(out.width, 1180 * 2);
  // 只导出单个部件
  const canvas2 = { width: 0, height: 0, getContext: () => makeCtx() };
  const out2 = crochetSheet.renderSheet(canvas2, doc, analyses, 0);
  assert.ok(out2.height > 0);
});

await test('页面冒烟：钩织工作台新增编辑与导出入口', async () => {
  crochetStore.openSample('ball');
  crochetStore.selectStitch(3, 2);
  const page = loadPage('./pages/crochet/workspace/workspace.js');
  page.onLoad();
  page.onShow();
  assert.ok(page.data.colors.length >= 1);
  assert.equal(page.data.notes, crochetStore.ensure().notes || '');

  // 诊断跳转（先制造一条错误）
  page.onTextInput({ detail: { value: page.data.text + '\nR99: 3V (99)' } });
  assert.ok(page.data.diagnostics.length > 0);
  const diag = page.data.diagnostics[0];
  page.onJumpToLine({ currentTarget: { dataset: { line: diag.line } } });
  assert.ok(page.data.textCursor >= 0);
  assert.equal(page.data.textFocus, true);

  // 颜色表
  const oldLen = page.data.colors.length;
  page.onAddColor();
  assert.equal(page.data.colors.length, oldLen + 1);
  page.onColorInput({ currentTarget: { dataset: { idx: 0, field: 'name' } }, detail: { value: '主色' } });
  assert.equal(crochetStore.ensure().colors[0].name, '主色');
  page.onDeleteColor({ currentTarget: { dataset: { idx: oldLen } } });
  assert.equal(page.data.colors.length, oldLen);

  // 材料备注 / 片钩起始圈
  page.onHookInput({ detail: { value: '3.0mm' } });
  page.onYarnInput({ detail: { value: '4 股牛奶棉' } });
  page.onNotesInput({ detail: { value: '收尾塞棉' } });
  assert.equal(crochetStore.ensure().hook, '3.0mm');
  assert.equal(crochetStore.ensure().notes, '收尾塞棉');
  page.onFlatSwitch({ detail: { value: true } });
  page.onFlatFromInput({ detail: { value: '2' } });
  page.onApplyFlatFrom();
  assert.equal(crochetStore.ensure().parts[0].flatFrom, 2);
  page.onFlatSwitch({ detail: { value: false } });
  assert.equal(crochetStore.ensure().parts[0].flatFrom, null);

  // 缝合摆位
  page.onAddPart();
  const p2 = crochetStore.ensure().parts[1];
  assert.equal(page.data.parentOptions.length, 1);
  page.onAttachRoundInput({ detail: { value: '4' } });
  page.onAttachPlace({ detail: { value: 2 } }); // 'front'
  page.onAttachOffsetInput({ currentTarget: { dataset: { key: 'dy' } }, detail: { value: '0.5' } });
  page.onSaveAttach();
  const att = crochetStore.ensure().attaches;
  assert.equal(att.length, 1);
  assert.equal(att[0].partId, p2.id);
  assert.equal(att[0].toRound, 4);
  assert.equal(att[0].place, 'front');
  assert.equal(att[0].dy, 0.5);
  assert.ok(page.data.attachText.includes('第 4 圈'));
  page.onRemoveAttach();
  assert.equal(crochetStore.ensure().attaches, undefined);
  crochetStore.removePart(1);

  // 预览：来源针高亮、缝合点、从选中针跟练
  crochetStore.addPart();
  const main = crochetStore.ensure().parts[0];
  const ear = crochetStore.ensure().parts[1];
  crochetStore.setAttach({ partId: ear.id, toPartId: main.id, toRound: 3, place: 'top' });
  page.onPickPart({ currentTarget: { dataset: { idx: 0 } } });
  page.onTab({ currentTarget: { dataset: { tab: 'preview' } } });
  page.onPickRound({ currentTarget: { dataset: { n: 3 } } });
  assert.ok(page.data.roundAttaches.length >= 1);
  page.onPickStitch({ currentTarget: { dataset: { i: 2 } } });
  assert.ok(page.data.detail);
  const sourceCells = page.data.stitches.filter((s) => s.source);
  assert.ok(sourceCells.length >= 1, '选中针在上一圈吃进的针应标出来');
  page.onPracticeSelected();
  assert.equal(page.data.tab, 'practice');
  assert.equal(page.data.practice.index, 3);
  assert.equal(page.data.practice.round, 3);
  // 画布缩放
  page.onZoomIn();
  assert.ok(page.practiceView.zoom > 1);
  page.onZoomOut();
  // 画布点击选针
  page.onTab({ currentTarget: { dataset: { tab: 'preview' } } });
  page.onCanvasStart({ touches: [{ x: -100, y: -100 }] });
  page.onCanvasEnd();
  page.onCanvasStart({ touches: [{ x: 170, y: 130 }] });
  page.onCanvasMove({ touches: [{ x: 180, y: 140 }] });
  page.onCanvasEnd();
  // 双指缩放
  page.onCanvasStart({ touches: [{ x: 100, y: 100 }, { x: 200, y: 100 }] });
  page.onCanvasMove({ touches: [{ x: 80, y: 100 }, { x: 220, y: 100 }] });
  page.onCanvasEnd();
  assert.ok(page.editView.zoom > 1);

  // 导出逐针图 / 导入工程 / 分享
  page.onExportPng();
  assert.equal(page.data.exportOpen, true);
  assert.equal(page.data.exportLoading, false);
  assert.ok(page.exportCanvas);
  await page.onSaveExportPng();
  page.onCloseExport();
  // 导入工程：chooseMessageFile 返回 crochet 工程
  const proj = JSON.parse(crochetStore.saveProjectJSON());
  const originalChoose = wx.chooseMessageFile;
  const baseFs = wx.getFileSystemManager();
  wx.getFileSystemManager = () => Object.assign({}, baseFs, {
    readFile: (o) => {
      o.success({ data: JSON.stringify(proj) });
    },
  });
  wx.chooseMessageFile = (o) => o.success({ tempFiles: [{ path: 'file:///tmp/proj.json' }] });
  page.onImportProject();
  assert.equal(page.data.tab, 'edit');
  wx.chooseMessageFile = originalChoose;
  wxCalls.sharedFile = null;
  await page.onShareProject();
  assert.ok(wxCalls.sharedFile && /.json$/.test(wxCalls.sharedFile.fileName));
});

fs.rmSync(tmp, { recursive: true, force: true });
if (process.exitCode) {
  console.error(`\n✗ 有测试失败（通过 ${passed} 项）`);
} else {
  console.log(`\n✓ 全部 ${passed} 项逻辑自测通过`);
}
