// 拼豆工作台状态（模块级单例）：文档、历史、工具、选区剪贴板、参数与存档同步。
// 纯逻辑复用 lib/engine.js（与 Web 端共享同一份引擎）。
const E = require('../lib/engine.js').pindou;
const session = require('./session');

const STORAGE_KEY = 'douge.pindou.autosave.v1';
const MAX_HISTORY = 60;
const DEFAULT_VIEW = { showCode: true, showGrid: true, gridEvery: 5, showCoords: true, beadStyle: 'bead' };
const SAVE_DEBOUNCE_MS = 1200;

const state = {
  doc: null,
  past: [],
  future: [],
  tool: 'pencil',
  colorIndex: 0,
  view: Object.assign({}, DEFAULT_VIEW),
  sheet: Object.assign({}, E.DEFAULT_SHEET_OPTIONS),
  opts: Object.assign({}, E.DEFAULT_OPTIONS),
  source: null,
  selection: null,
  clipboard: null,
  hasSaved: false,
  savedName: '',
  savedAt: 0,
};

let saveTimer = null;
let statusToast = null;

function ensure() {
  if (!state.doc) state.doc = E.createDoc(32, 32, 'mard');
  return state.doc;
}

function getDoc() {
  return ensure();
}

function getPalette() {
  return E.paletteOfDoc(getDoc());
}

function snapshot() {
  const d = ensure();
  return { cells: d.cells.slice(), cols: d.cols, rows: d.rows };
}

function pushPast() {
  state.past.push(snapshot());
  if (state.past.length > MAX_HISTORY) state.past.shift();
  state.future = [];
}

function popLastHistory() {
  if (state.past.length) state.past.pop();
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persist();
  }, SAVE_DEBOUNCE_MS);
}

function persist() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    const doc = ensure();
    const data = {
      doc: E.serializeDoc(doc, E.paletteOfDoc(doc)),
      view: state.view,
      sheet: state.sheet,
      opts: state.opts,
      savedAt: Date.now(),
    };
    session.saveArchive(STORAGE_KEY, data);
    state.hasSaved = true;
    state.savedName = doc.name;
    state.savedAt = data.savedAt;
  } catch (e) {
    // 存储失败不打断使用
  }
}

function parseArchive(data) {
  if (!data || !data.doc) return null;
  try {
    const res = E.deserializeDoc(data.doc);
    if (res.error || !res.doc) return null;
    return {
      doc: res.doc,
      view: Object.assign({}, DEFAULT_VIEW, data.view || {}),
      sheet: Object.assign({}, E.DEFAULT_SHEET_OPTIONS, data.sheet || {}),
      opts: Object.assign({}, E.DEFAULT_OPTIONS, data.opts || {}),
      savedAt: Number(data.savedAt) || 0,
    };
  } catch (e) {
    return null;
  }
}

function applyParsed(parsed) {
  state.doc = parsed.doc;
  state.view = parsed.view;
  state.sheet = parsed.sheet;
  state.opts = parsed.opts;
  state.savedAt = parsed.savedAt;
  state.hasSaved = true;
  state.savedName = parsed.doc.name;
  state.selection = null;
  state.clipboard = null;
}

function restore() {
  const parsed = parseArchive(session.readLocalCache(STORAGE_KEY));
  if (!parsed) return false;
  applyParsed(parsed);
  return true;
}

/** 从服务端 SQLite 同步当前秘钥的存档：较新的一方生效 */
async function hydrateFromServer() {
  try {
    const res = await session.syncArchive(STORAGE_KEY);
    const parsed = parseArchive(res.data);
    if (!parsed) return false;
    if (parsed.savedAt > state.savedAt) {
      applyParsed(parsed);
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

// ---------- 文档操作 ----------

function newBlank(cols, rows, paletteId) {
  const palette = E.getPalette(paletteId || 'mard');
  const doc = E.createDoc(cols, rows, palette.id);
  state.doc = doc;
  state.past = [];
  state.future = [];
  state.source = null;
  state.selection = null;
  state.clipboard = null;
  state.opts = Object.assign({}, E.DEFAULT_OPTIONS, { cols: doc.cols, rows: doc.rows });
  const h7 = palette.colors.findIndex((c) => c.code === 'H7');
  state.colorIndex = h7 >= 0 ? h7 : 0;
  state.hasSaved = true;
  state.savedName = doc.name;
  state.savedAt = Date.now();
  scheduleSave();
}

function applyGenerated(p) {
  const doc = E.createDoc(p.cols, p.rows, p.paletteId || 'mard', p.name || '未命名作品', p.cells);
  doc.name = p.name || doc.name;
  state.doc = doc;
  state.past = [];
  state.future = [];
  state.selection = null;
  state.clipboard = null;
  state.source = p.source || null;
  state.opts = Object.assign({}, E.DEFAULT_OPTIONS, state.opts, p.opts || {}, { cols: doc.cols, rows: doc.rows });
  const palette = E.paletteOfDoc(doc);
  let first = 0;
  for (let i = 0; i < doc.cells.length; i++) {
    if (doc.cells[i] >= 0) {
      first = doc.cells[i];
      break;
    }
  }
  state.colorIndex = Math.min(first, palette.colors.length - 1);
  state.hasSaved = true;
  state.savedName = doc.name;
  state.savedAt = Date.now();
  scheduleSave();
}

function setDocFromProject(doc) {
  state.doc = {
    name: doc.name,
    paletteId: doc.paletteId,
    cols: doc.cols,
    rows: doc.rows,
    cells: doc.cells.slice(),
    customColors: (doc.customColors || []).slice(),
  };
  state.past = [];
  state.future = [];
  state.selection = null;
  state.clipboard = null;
  state.colorIndex = 0;
  state.hasSaved = true;
  state.savedName = state.doc.name;
  state.savedAt = Date.now();
  scheduleSave();
}

function setName(name) {
  const doc = ensure();
  state.doc = Object.assign({}, doc, { name: String(name || '').slice(0, 30) || '未命名作品' });
  scheduleSave();
}

function setTool(tool) {
  state.tool = tool;
}

function setColorIndex(i) {
  state.colorIndex = i;
}

function setView(patch) {
  state.view = Object.assign({}, state.view, patch);
  scheduleSave();
}

function setSheet(patch) {
  state.sheet = Object.assign({}, state.sheet, patch);
  scheduleSave();
}

// ---------- 选项与重新生成 ----------

function updateOptions(patch) {
  state.opts = Object.assign({}, state.opts, patch);
}

/** 用当前源图 + 当前参数重新生成图纸（保留文档尺寸与自定义色板） */
function regenerate() {
  const doc = ensure();
  if (!state.source || !state.source.image) return false;
  const palette = E.paletteOfDoc(doc);
  const opts = Object.assign({}, E.DEFAULT_OPTIONS, state.opts, { cols: doc.cols, rows: doc.rows });
  let res;
  try {
    res = E.convertImage(state.source.image, palette.colors, opts);
  } catch (e) {
    return false;
  }
  pushPast();
  state.opts = opts;
  state.doc = Object.assign({}, doc, { cells: res.cells });
  state.selection = null;
  scheduleSave();
  return true;
}

// ---------- 自定义色与颜色替换 ----------

function addCustomColor(hex, name) {
  const norm = E.normalizeHex(hex);
  if (!norm) return -1;
  const doc = ensure();
  const palette = E.paletteOfDoc(doc);
  const label = String(name || '').trim().slice(0, 12) || '自定义色';
  const existing = palette.colors.find((c) => c.custom && c.hex === norm && c.name === label);
  if (existing) return existing.index;
  const nextIndex = palette.colors.length;
  // 取已有自定义色编号的最大值 +1，删除后新增也不会出现重复色号
  let maxNo = 0;
  for (const c of doc.customColors || []) {
    const m = /^C(\d+)$/.exec(c.code || '');
    if (m && Number(m[1]) > maxNo) maxNo = Number(m[1]);
  }
  const code = `C${maxNo + 1}`;
  const entry = { index: nextIndex, code, name: label, hex: norm };
  state.doc = Object.assign({}, doc, { customColors: doc.customColors.concat([entry]) });
  state.colorIndex = nextIndex;
  scheduleSave();
  return nextIndex;
}

function removeCustomColor(index) {
  const doc = ensure();
  const palette = E.paletteOfDoc(doc);
  const custom = palette.colors[index];
  if (!custom || !custom.custom) return false;
  const base = E.getPalette(doc.paletteId);
  const baseCount = base.colors.length;
  // 该自定义色的替代：最接近的内置色
  let best = 0;
  let bestD = Infinity;
  for (const c of base.colors) {
    const dd = E.deltaE2000v(custom.lab.L, custom.lab.a, custom.lab.b, c.lab.L, c.lab.a, c.lab.b);
    if (dd < bestD) {
      bestD = dd;
      best = c.index;
    }
  }
  const removed = new Map([[index, best]]);
  const nextCustom = doc.customColors.filter((c) => c.index !== index);
  pushPast();
  state.doc = E.reindexCustomColors(doc, nextCustom, removed);
  let nextColor = state.colorIndex;
  if (nextColor === index) nextColor = best;
  else if (nextColor >= baseCount && nextColor > index) nextColor -= 1;
  state.colorIndex = Math.max(0, Math.min(nextColor, baseCount + nextCustom.length - 1));
  statusToast && statusToast('已删除自定义色，用到的格子已换成最接近的内置色');
  scheduleSave();
  return true;
}

function replaceColorInternal(from, to) {
  const doc = ensure();
  if (from === to) return 0;
  let changed = 0;
  for (let i = 0; i < doc.cells.length; i++) {
    if (doc.cells[i] === from) {
      doc.cells[i] = to;
      changed++;
    }
  }
  return changed;
}

function replaceColor(from, to) {
  if (from === to) return 0;
  pushPast();
  const n = replaceColorInternal(from, to);
  if (!n) {
    popLastHistory();
    return 0;
  }
  if (state.colorIndex === from) state.colorIndex = to;
  scheduleSave();
  return n;
}

function eraseColorEverywhere(from) {
  const doc = ensure();
  pushPast();
  const n = replaceColorInternal(from, E.EMPTY);
  if (!n) popLastHistory();
  if (state.colorIndex === from) {
    const palette = E.paletteOfDoc(state.doc);
    let first = 0;
    for (let i = 0; i < doc.cells.length; i++) {
      if (doc.cells[i] >= 0) {
        first = doc.cells[i];
        break;
      }
    }
    state.colorIndex = Math.min(first, palette.colors.length - 1);
  }
  if (n) scheduleSave();
  return n;
}

// ---------- 绘制 ----------

function beginStroke() {
  pushPast();
}

function paintCell(index, colorIndex) {
  const doc = ensure();
  if (index < 0 || index >= doc.cells.length) return false;
  if (doc.cells[index] === colorIndex) return false;
  doc.cells[index] = colorIndex;
  return true;
}

function endStroke() {
  scheduleSave();
}

function bucketFill(x, y, colorIndex) {
  const doc = ensure();
  if (x < 0 || y < 0 || x >= doc.cols || y >= doc.rows) return false;
  const start = y * doc.cols + x;
  const target = doc.cells[start];
  if (target === colorIndex) return false;
  pushPast();
  const cells = doc.cells;
  const cols = doc.cols;
  const rows = doc.rows;
  const stack = new Int32Array(cols * rows);
  let sp = 0;
  stack[sp++] = start;
  cells[start] = colorIndex;
  while (sp > 0) {
    const i = stack[--sp];
    const cx = i % cols;
    const cy = (i - cx) / cols;
    if (cx > 0 && cells[i - 1] === target) {
      cells[i - 1] = colorIndex;
      stack[sp++] = i - 1;
    }
    if (cx < cols - 1 && cells[i + 1] === target) {
      cells[i + 1] = colorIndex;
      stack[sp++] = i + 1;
    }
    if (cy > 0 && cells[i - cols] === target) {
      cells[i - cols] = colorIndex;
      stack[sp++] = i - cols;
    }
    if (cy < rows - 1 && cells[i + cols] === target) {
      cells[i + cols] = colorIndex;
      stack[sp++] = i + cols;
    }
  }
  scheduleSave();
  return true;
}

function pickAt(x, y) {
  const doc = ensure();
  if (x < 0 || y < 0 || x >= doc.cols || y >= doc.rows) return -1;
  return doc.cells[y * doc.cols + x];
}

function clearAll() {
  const doc = ensure();
  pushPast();
  doc.cells.fill(E.EMPTY);
  state.selection = null;
  scheduleSave();
}

function undo() {
  if (!state.past.length) return false;
  const doc = ensure();
  const snap = state.past.pop();
  state.future.push(snapshot());
  state.doc = Object.assign({}, doc, { cells: snap.cells, cols: snap.cols, rows: snap.rows });
  state.selection = null;
  state.colorIndex = Math.min(state.colorIndex, Math.max(0, E.paletteOfDoc(state.doc).colors.length - 1));
  scheduleSave();
  return true;
}

function redo() {
  if (!state.future.length) return false;
  const doc = ensure();
  const snap = state.future.pop();
  state.past.push(snapshot());
  state.doc = Object.assign({}, doc, { cells: snap.cells, cols: snap.cols, rows: snap.rows });
  state.selection = null;
  state.colorIndex = Math.min(state.colorIndex, Math.max(0, E.paletteOfDoc(state.doc).colors.length - 1));
  scheduleSave();
  return true;
}

function rotate(clockwise) {
  const doc = ensure();
  pushPast();
  const res = E.rotateCells90(doc.cells, doc.cols, doc.rows, clockwise !== false);
  state.doc = Object.assign({}, doc, { cells: res.cells, cols: res.cols, rows: res.rows });
  state.selection = null;
  scheduleSave();
}

function mirror(horizontal) {
  const doc = ensure();
  pushPast();
  const cells = E.mirrorCells(doc.cells, doc.cols, doc.rows, horizontal !== false);
  state.doc = Object.assign({}, doc, { cells });
  state.selection = null;
  scheduleSave();
}

function trim() {
  const doc = ensure();
  const rect = E.trimToContent(doc, 0);
  if (!rect) return null;
  pushPast();
  const cells = E.cropCells(doc.cells, doc.cols, rect.x, rect.y, rect.cols, rect.rows);
  state.doc = Object.assign({}, doc, { cells, cols: rect.cols, rows: rect.rows });
  state.selection = null;
  scheduleSave();
  return { x: rect.x, y: rect.y, w: rect.cols, h: rect.rows };
}

function resize(cols, rows) {
  const doc = ensure();
  const c = Math.max(E.MIN_DIM, Math.min(E.MAX_DIM, Math.round(cols)));
  const r = Math.max(E.MIN_DIM, Math.min(E.MAX_DIM, Math.round(rows)));
  if (c === doc.cols && r === doc.rows) return false;
  pushPast();
  // 有原图时：按新尺寸重新生成，保证画面与原图一致（与 Web 端一致）
  if (state.source && state.source.image) {
    try {
      const palette = E.paletteOfDoc(doc);
      const opts = Object.assign({}, E.DEFAULT_OPTIONS, state.opts, { cols: c, rows: r });
      const res = E.convertImage(state.source.image, palette.colors, opts);
      state.opts = opts;
      state.doc = Object.assign({}, doc, { cells: res.cells, cols: c, rows: r });
      state.selection = null;
      scheduleSave();
      return true;
    } catch (e) {
      // 落到只调整画布尺寸
    }
  }
  const cells = E.resizeCells(doc.cells, doc.cols, doc.rows, c, r, 'center');
  state.doc = Object.assign({}, doc, { cells, cols: c, rows: r });
  state.selection = null;
  scheduleSave();
  return true;
}

function changePalette(paletteId) {
  const palette = E.getPalette(paletteId);
  const doc = ensure();
  if (palette.id === doc.paletteId && doc.customColors.length === 0) return false;
  const oldPalette = E.paletteOfDoc(doc);
  const matcher = E.createMatcher(palette.colors);
  const map = new Map();
  const cells = new Int32Array(doc.cells.length);
  for (let i = 0; i < doc.cells.length; i++) {
    const c = doc.cells[i];
    if (c < 0) {
      cells[i] = -1;
      continue;
    }
    if (!map.has(c)) {
      const col = oldPalette.colors[c];
      map.set(c, col ? matcher.nearestRgb(col.rgb.r, col.rgb.g, col.rgb.b) : 0);
    }
    cells[i] = map.get(c);
  }
  pushPast();
  state.doc = Object.assign({}, doc, { paletteId: palette.id, cells, customColors: [] });
  state.selection = null;
  let first = 0;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] >= 0) {
      first = cells[i];
      break;
    }
  }
  state.colorIndex = Math.min(first, palette.colors.length - 1);
  statusToast && statusToast(`已换到 ${palette.name}，所有颜色按最近色重新匹配`);
  scheduleSave();
  return true;
}

// ---------- 选区与剪贴板 ----------

function getSelection() {
  return state.selection;
}

function setSelection(sel) {
  state.selection = sel ? Object.assign({}, sel) : null;
}

function getClipboard() {
  return state.clipboard;
}

function cancelClipboard() {
  state.clipboard = null;
}

function regionClear(cells, cols, rows, sel) {
  for (let j = 0; j < sel.h; j++) {
    for (let i = 0; i < sel.w; i++) {
      const x = sel.x + i;
      const y = sel.y + j;
      if (x >= 0 && y >= 0 && x < cols && y < rows) cells[y * cols + x] = E.EMPTY;
    }
  }
}

function copySelection() {
  const sel = state.selection;
  if (!sel) return false;
  const doc = ensure();
  const palette = E.paletteOfDoc(doc);
  const cells = E.cropCells(doc.cells, doc.cols, sel.x, sel.y, sel.w, sel.h);
  state.clipboard = { cells, w: sel.w, h: sel.h, colors: palette.colors.map((c) => c.hex) };
  return true;
}

function cutSelection() {
  const sel = state.selection;
  if (!sel) return false;
  copySelection();
  const doc = ensure();
  pushPast();
  regionClear(doc.cells, doc.cols, doc.rows, sel);
  state.selection = null;
  scheduleSave();
  return true;
}

function deleteSelection() {
  const sel = state.selection;
  if (!sel) return 0;
  const doc = ensure();
  pushPast();
  let n = 0;
  for (let j = 0; j < sel.h; j++) {
    for (let i = 0; i < sel.w; i++) {
      const x = sel.x + i;
      const y = sel.y + j;
      if (x >= 0 && y >= 0 && x < doc.cols && y < doc.rows) {
        const idx = y * doc.cols + x;
        if (doc.cells[idx] !== E.EMPTY) {
          doc.cells[idx] = E.EMPTY;
          n++;
        }
      }
    }
  }
  if (!n) {
    popLastHistory();
    return 0;
  }
  scheduleSave();
  return n;
}

function pasteAt(x, y) {
  const clip = state.clipboard;
  if (!clip) return false;
  const doc = ensure();
  const palette = E.paletteOfDoc(doc);
  const matcher = E.createMatcher(palette.colors);
  const map = new Map();
  pushPast();
  for (let j = 0; j < clip.h; j++) {
    for (let i = 0; i < clip.w; i++) {
      const c = clip.cells[j * clip.w + i];
      if (c < 0) continue;
      const tx = x + i;
      const ty = y + j;
      if (tx < 0 || ty < 0 || tx >= doc.cols || ty >= doc.rows) continue;
      if (!map.has(c)) {
        const hex = clip.colors[c];
        if (hex) {
          const rgb = E.hexToRgb(hex);
          map.set(c, matcher.nearestRgb(rgb.r, rgb.g, rgb.b));
        } else {
          map.set(c, c < palette.colors.length ? c : 0);
        }
      }
      doc.cells[ty * doc.cols + tx] = map.get(c);
    }
  }
  state.selection = {
    x: Math.max(0, Math.min(doc.cols - 1, x)),
    y: Math.max(0, Math.min(doc.rows - 1, y)),
    w: clip.w,
    h: clip.h,
  };
  scheduleSave();
  return true;
}

/** 开始拖动选区：记录历史并返回按下时的原始像素与选区 */
function beginSelectionMove() {
  const sel = state.selection;
  if (!sel) return null;
  const doc = ensure();
  pushPast();
  return { orig: doc.cells.slice(), sel: Object.assign({}, sel), cols: doc.cols, rows: doc.rows };
}

/** 实时移动选区到偏移 (dx, dy)：从原始画面重建，不重复记历史 */
function applySelectionMove(origin, dx, dy) {
  if (!origin) return;
  const doc = ensure();
  const { orig, sel, cols, rows } = origin;
  const base = orig.slice();
  regionClear(base, cols, rows, sel);
  for (let j = 0; j < sel.h; j++) {
    for (let i = 0; i < sel.w; i++) {
      const sx = sel.x + i;
      const sy = sel.y + j;
      const tx = sx + dx;
      const ty = sy + dy;
      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
      base[ty * cols + tx] = orig[sy * cols + sx];
    }
  }
  doc.cells = base;
  state.selection = {
    x: Math.max(0, Math.min(cols - 1, sel.x + dx)),
    y: Math.max(0, Math.min(rows - 1, sel.y + dy)),
    w: sel.w,
    h: sel.h,
  };
}

function endSelectionMove() {
  scheduleSave();
}

function setToastHandler(fn) {
  statusToast = fn;
}

function saveProjectJSON() {
  const doc = ensure();
  return JSON.stringify(E.serializeDoc(doc, E.paletteOfDoc(doc)), null, 1);
}

function loadProjectJson(json) {
  if (!json || typeof json !== 'object') return '不是有效的玉琦图纸文件';
  const res = E.deserializeDoc(json);
  if (res.error || !res.doc) return res.error || '图纸数据不完整';
  setDocFromProject(res.doc);
  return null;
}

function stats() {
  return E.computeStats(ensure(), getPalette());
}

module.exports = {
  STORAGE_KEY,
  state,
  ensure,
  getDoc,
  getPalette,
  restore,
  hydrateFromServer,
  persist,
  scheduleSave,
  newBlank,
  applyGenerated,
  setDocFromProject,
  setName,
  setTool,
  setColorIndex,
  setView,
  setSheet,
  updateOptions,
  regenerate,
  addCustomColor,
  removeCustomColor,
  beginStroke,
  paintCell,
  endStroke,
  bucketFill,
  pickAt,
  replaceColor,
  eraseColorEverywhere,
  clearAll,
  undo,
  redo,
  rotate,
  mirror,
  trim,
  resize,
  changePalette,
  getSelection,
  setSelection,
  getClipboard,
  cancelClipboard,
  copySelection,
  cutSelection,
  deleteSelection,
  pasteAt,
  beginSelectionMove,
  applySelectionMove,
  endSelectionMove,
  popLastHistory,
  setToastHandler,
  saveProjectJSON,
  loadProjectJson,
  stats,
};
