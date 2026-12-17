const E = require('../../../lib/engine.js').pindou;
const store = require('../../../utils/pindou-store');
const render = require('../../../utils/pindou-render');
const canvasUtil = require('../../../utils/canvas');
const files = require('../../../utils/files');
const session = require('../../../utils/session');

const TOOLS = [
  { id: 'pencil', label: '铅笔', glyph: '✎' },
  { id: 'eraser', label: '橡皮', glyph: '⌫' },
  { id: 'bucket', label: '填充', glyph: '◈' },
  { id: 'picker', label: '取色', glyph: '◉' },
  { id: 'line', label: '直线', glyph: '╱' },
  { id: 'rect', label: '矩形', glyph: '▭' },
  { id: 'select', label: '选区', glyph: '⬚' },
  { id: 'bgpick', label: '去背景', glyph: '◍' },
  { id: 'hand', label: '移动', glyph: '✥' },
];

Page({
  data: {
    docName: '',
    cols: 0,
    rows: 0,
    totalBeads: 0,
    kinds: 0,
    curIndex: 0,
    curCode: '',
    curName: '',
    curHex: '#FFFFFF',
    tool: 'pencil',
    tools: TOOLS,
    canUndo: false,
    canRedo: false,
    hintText: '',
    // 选区 / 剪贴板
    hasSelection: false,
    selectionInfo: '',
    hasClipboard: false,
    clipboardInfo: '',
    placing: false,
    showSelBar: false,
    // 调色盘
    paletteOpen: false,
    paletteTab: 'colors',
    paletteSearch: '',
    paletteSort: 'code',
    onlyUsed: false,
    colorsView: [],
    usedList: [],
    customColors: [],
    checkedCount: 0,
    replaceMode: false,
    replaceFrom: null,
    replaceFromIdx: -1,
    customOpen: false,
    customHex: '#E0632F',
    customName: '',
    customValid: true,
    // 更多
    moreOpen: false,
    palettes: [],
    paletteIndex: 0,
    paletteLabel: '',
    viewBeadStyle: 'bead',
    viewCode: true,
    viewGrid: true,
    viewCoords: true,
    viewGridEvery: 5,
    sizeW: 32,
    sizeH: 32,
    sizePresets: [29, 50, 64, 100, 150],
    // 导出
    exportOpen: false,
    exportCssW: 0,
    exportCssH: 0,
    exportLoading: false,
    exportSheet: { showNumbers: true, showCoordinates: true, includeLegend: true, showGrid: true, gridEvery: 5 },
    exportTitle: '',
    exportAuthor: '',
    saving: false,
    sharing: false,
  },

  onLoad() {
    const list = E.listPalettes();
    this.checkedSet = new Set();
    this.setData({
      palettes: list.map((p) => ({ id: p.id, label: E.paletteLabel(p) })),
    });
    store.setToastHandler((text) => this.toast(text));
  },

  onReady() {
    this.initCanvas();
  },

  onShow() {
    if (!session.guard()) return;
    if (!this.canvasReady) return;
    this.invalidate();
    this.syncUI();
    this.fitView();
  },

  onHide() {
    store.persist();
  },

  onUnload() {
    store.persist();
  },

  toast(text) {
    wx.showToast({ title: String(text).slice(0, 20), icon: 'none', duration: 1800 });
  },

  noop() {},

  // ---------- 画布 ----------

  initCanvas() {
    wx.createSelectorQuery()
      .in(this)
      .select('#gridCanvas')
      .fields({ node: true, size: true, rect: true })
      .exec((res) => {
        const info = res && res[0];
        if (!info || !info.node) {
          this.toast('画布初始化失败');
          return;
        }
        this.canvas = info.node;
        this.cssW = info.width;
        this.cssH = info.height;
        this.rectLeft = info.left || 0;
        this.rectTop = info.top || 0;
        this.dpr = canvasUtil.getDpr();
        this.canvas.width = Math.round(this.cssW * this.dpr);
        this.canvas.height = Math.round(this.cssH * this.dpr);
        this.ctx = this.canvas.getContext('2d');
        this.view = { cell: 16, ox: 0, oy: 0 };
        this.canvasReady = true;
        this.invalidate();
        this.syncUI();
        this.fitView();
      });
  },

  invalidate() {
    this.dirty = true;
    if (this.canvasReady) this.draw();
  },

  /** 渲染器使用 { cell, offsetX, offsetY }，页面视图状态用 { cell, ox, oy }，这里统一转换 */
  viewTransform() {
    const v = this.view || { cell: 16, ox: 0, oy: 0 };
    return { cell: v.cell, offsetX: v.ox, offsetY: v.oy };
  },

  draw() {
    if (!this.canvasReady) return;
    const doc = store.getDoc();
    const st = store.state;
    if (this.dirty) {
      this.palette = store.getPalette();
      this.patternCanvas = render.buildPatternImage(doc, this.palette);
      this.dirty = false;
    }
    if (!this.palette) this.palette = store.getPalette();
    render.drawEditor(this.ctx, {
      width: this.cssW,
      height: this.cssH,
      dpr: this.dpr,
      doc,
      palette: this.palette,
      view: st.view,
      transform: this.viewTransform(),
      patternCanvas: this.patternCanvas,
    });
    let preview = null;
    if (this.shape) {
      const cells = this.shapeCells(this.shape);
      if (cells.length) {
        const col = this.palette.colors[st.colorIndex];
        preview = { indices: cells, color: col ? col.hex : '#E0632F' };
      }
    }
    render.drawOverlay(this.ctx, {
      dpr: this.dpr,
      doc,
      transform: this.viewTransform(),
      selection: st.selection,
      preview,
    });
  },

  fitView() {
    if (!this.canvasReady) return;
    const doc = store.getDoc();
    const pad = store.state.view.showCoords ? 28 : 12;
    let cell = Math.min((this.cssW - pad * 2) / doc.cols, (this.cssH - pad * 2) / doc.rows);
    cell = Math.max(1.5, Math.min(90, cell));
    this.view = {
      cell,
      ox: (this.cssW - doc.cols * cell) / 2,
      oy: (this.cssH - doc.rows * cell) / 2,
    };
    this.draw();
  },

  zoomBy(factor) {
    if (!this.canvasReady) return;
    const v = this.view;
    const next = Math.max(1.5, Math.min(180, v.cell * factor));
    const k = next / v.cell;
    const cx = this.cssW / 2;
    const cy = this.cssH / 2;
    this.view = {
      cell: next,
      ox: cx - (cx - v.ox) * k,
      oy: cy - (cy - v.oy) * k,
    };
    this.draw();
  },

  onZoomIn() {
    this.zoomBy(1.25);
  },

  onZoomOut() {
    this.zoomBy(0.8);
  },

  onFit() {
    this.fitView();
  },

  touchPoint(t) {
    let x = t.x;
    let y = t.y;
    if (typeof x !== 'number' || typeof y !== 'number') {
      x = (t.clientX || 0) - this.rectLeft;
      y = (t.clientY || 0) - this.rectTop;
    }
    return { x, y };
  },

  cellAt(x, y) {
    const v = this.view;
    return {
      gx: Math.floor((x - v.ox) / v.cell),
      gy: Math.floor((y - v.oy) / v.cell),
    };
  },

  inBoard(gx, gy, doc) {
    return gx >= 0 && gy >= 0 && gx < doc.cols && gy < doc.rows;
  },

  paintLine(x0, y0, x1, y1, color, doc) {
    let dx = Math.abs(x1 - x0);
    let sx = x0 < x1 ? 1 : -1;
    let dy = -Math.abs(y1 - y0);
    let sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let changed = false;
    for (let guard = 0; guard < 600; guard++) {
      if (x0 >= 0 && y0 >= 0 && x0 < doc.cols && y0 < doc.rows) {
        if (store.paintCell(y0 * doc.cols + x0, color)) changed = true;
      }
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
    return changed;
  },

  shapeCells(sh) {
    const s = sh || this.shape;
    if (!s) return [];
    const doc = store.getDoc();
    const out = [];
    if (s.tool === 'line') {
      let x0 = s.sx;
      let y0 = s.sy;
      const x1 = s.cx;
      const y1 = s.cy;
      const dx = Math.abs(x1 - x0);
      const sx = x0 < x1 ? 1 : -1;
      const dy = -Math.abs(y1 - y0);
      const sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (let guard = 0; guard < 600; guard++) {
        if (x0 >= 0 && y0 >= 0 && x0 < doc.cols && y0 < doc.rows) out.push(y0 * doc.cols + x0);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) {
          err += dy;
          x0 += sx;
        }
        if (e2 <= dx) {
          err += dx;
          y0 += sy;
        }
      }
      return out;
    }
    const x0 = Math.min(s.sx, s.cx);
    const x1 = Math.max(s.sx, s.cx);
    const y0 = Math.min(s.sy, s.cy);
    const y1 = Math.max(s.sy, s.cy);
    const seen = new Set();
    const add = (x, y) => {
      if (x < 0 || y < 0 || x >= doc.cols || y >= doc.rows) return;
      const idx = y * doc.cols + x;
      if (!seen.has(idx)) {
        seen.add(idx);
        out.push(idx);
      }
    };
    for (let x = x0; x <= x1; x++) {
      add(x, y0);
      add(x, y1);
    }
    for (let y = y0; y <= y1; y++) {
      add(x0, y);
      add(x1, y);
    }
    return out;
  },

  commitShape() {
    const sh = this.shape;
    this.shape = null;
    if (!sh) return;
    const cells = this.shapeCells(sh);
    if (!cells.length) {
      this.dirty = true;
      this.draw();
      return;
    }
    store.beginStroke();
    for (let k = 0; k < cells.length; k++) store.paintCell(cells[k], store.state.colorIndex);
    store.endStroke();
    this.invalidate();
    this.syncUI();
  },

  /** 双指开始或切换时，把单指进行中的绘制/形状/选区动作收尾 */
  finishGesture() {
    if (this.painting) {
      store.endStroke();
      this.painting = false;
      this.syncUI();
    }
    if (this.shape) this.commitShape();
    if (this.moveState) {
      if (!this.moveState.moved) store.popLastHistory();
      else store.endSelectionMove();
      this.moveState = null;
      this.syncUI();
    }
    if (this.selectState) {
      this.selectState = null;
      this.syncUI();
    }
  },

  onTouchStart(e) {
    if (!this.canvasReady) return;
    const touches = e.touches || [];
    const doc = store.getDoc();
    if (touches.length >= 2) {
      this.finishGesture();
      this.beginPinch(touches);
      return;
    }
    if (!touches.length) return;
    const p = this.touchPoint(touches[0]);
    const tool = store.state.tool;

    // 剪贴板放置：点击任意格放置
    if (this.placing && store.state.clipboard) {
      const pos = this.cellAt(p.x, p.y);
      if (this.inBoard(pos.gx, pos.gy, doc)) {
        store.pasteAt(pos.gx, pos.gy);
        store.cancelClipboard();
        this.placing = false;
        this.invalidate();
        this.syncUI();
      }
      return;
    }

    if (tool === 'hand') {
      this.gesture = { mode: 'pan', lastX: p.x, lastY: p.y };
      return;
    }
    const pos = this.cellAt(p.x, p.y);
    if (tool === 'picker') {
      const idx = store.pickAt(pos.gx, pos.gy);
      if (idx >= 0) {
        store.setColorIndex(idx);
        store.setTool('pencil');
        const c = store.getPalette().colors[idx];
        if (c) this.toast(`已取色 ${c.code}`);
        this.syncUI();
      }
      return;
    }
    if (tool === 'bgpick') {
      if (!this.inBoard(pos.gx, pos.gy, doc)) return;
      const idx = store.pickAt(pos.gx, pos.gy);
      if (idx < 0) {
        this.toast('这一格是空的，请点有颜色的格子');
        return;
      }
      const col = store.getPalette().colors[idx];
      if (!col) return;
      const cur = store.state.opts.bgColors || [];
      const list = cur.indexOf(col.hex) >= 0 ? cur : cur.concat([col.hex]);
      store.updateOptions({ removeBackground: true, bgColors: list });
      if (store.regenerate()) {
        this.invalidate();
        this.syncUI();
        this.toast(`已把 ${col.code} 设为要去掉的背景色`);
      } else {
        this.toast('没有原图可重新生成，请从图片导入后使用');
      }
      return;
    }
    if (tool === 'bucket') {
      if (!this.inBoard(pos.gx, pos.gy, doc)) return;
      const changed = store.bucketFill(pos.gx, pos.gy, store.state.colorIndex);
      if (changed) {
        this.invalidate();
        this.syncUI();
      }
      return;
    }
    if (tool === 'select') {
      const sel = store.getSelection();
      const inside = sel && pos.gx >= sel.x && pos.gx < sel.x + sel.w && pos.gy >= sel.y && pos.gy < sel.y + sel.h;
      if (inside) {
        const origin = store.beginSelectionMove();
        if (origin) {
          this.moveState = { origin, startGx: pos.gx, startGy: pos.gy, lastGx: pos.gx, lastGy: pos.gy, moved: false };
        }
        return;
      }
      const gx = Math.max(0, Math.min(doc.cols - 1, pos.gx));
      const gy = Math.max(0, Math.min(doc.rows - 1, pos.gy));
      this.selectState = { sx: gx, sy: gy, cx: gx, cy: gy, moved: false };
      store.setSelection({ x: gx, y: gy, w: 1, h: 1 });
      this.draw();
      this.syncUI();
      return;
    }
    if (tool === 'line' || tool === 'rect') {
      if (!this.inBoard(pos.gx, pos.gy, doc)) return;
      this.shape = { tool, sx: pos.gx, sy: pos.gy, cx: pos.gx, cy: pos.gy };
      this.draw();
      return;
    }
    // 铅笔 / 橡皮
    this.painting = true;
    this.lastCell = pos;
    this.strokeColor = tool === 'eraser' ? E.EMPTY : store.state.colorIndex;
    store.beginStroke();
    if (this.inBoard(pos.gx, pos.gy, doc)) {
      store.paintCell(pos.gy * doc.cols + pos.gx, this.strokeColor);
    }
    this.dirty = true;
    this.draw();
  },

  beginPinch(touches) {
    const a = this.touchPoint(touches[0]);
    const b = this.touchPoint(touches[1]);
    this.gesture = {
      mode: 'pinch',
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      cx: (a.x + b.x) / 2,
      cy: (a.y + b.y) / 2,
      cell: this.view.cell,
      ox: this.view.ox,
      oy: this.view.oy,
    };
  },

  onTouchMove(e) {
    if (!this.canvasReady) return;
    const touches = e.touches || [];
    const doc = store.getDoc();
    if (touches.length >= 2) {
      if (this.gesture && this.gesture.mode === 'pinch') {
        const a = this.touchPoint(touches[0]);
        const b = this.touchPoint(touches[1]);
        const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const g = this.gesture;
        const cell = Math.max(1.5, Math.min(180, g.cell * (dist / g.dist)));
        const k = cell / g.cell;
        this.view = {
          cell,
          ox: mx - (g.cx - g.ox) * k,
          oy: my - (g.cy - g.oy) * k,
        };
        this.draw();
      } else {
        this.beginPinch(touches);
      }
      return;
    }
    if (touches.length !== 1) return;
    const p = this.touchPoint(touches[0]);
    if (this.gesture && this.gesture.mode === 'pan') {
      this.view = {
        cell: this.view.cell,
        ox: this.view.ox + (p.x - this.gesture.lastX),
        oy: this.view.oy + (p.y - this.gesture.lastY),
      };
      this.gesture.lastX = p.x;
      this.gesture.lastY = p.y;
      this.draw();
      return;
    }
    if (this.painting) {
      const pos = this.cellAt(p.x, p.y);
      const last = this.lastCell;
      if (last && (pos.gx !== last.gx || pos.gy !== last.gy)) {
        const changed = this.paintLine(last.gx, last.gy, pos.gx, pos.gy, this.strokeColor, doc);
        this.lastCell = pos;
        if (changed) {
          this.dirty = true;
          this.draw();
        }
      }
      return;
    }
    if (this.shape) {
      const pos = this.cellAt(p.x, p.y);
      const cx = Math.max(0, Math.min(doc.cols - 1, pos.gx));
      const cy = Math.max(0, Math.min(doc.rows - 1, pos.gy));
      if (cx !== this.shape.cx || cy !== this.shape.cy) {
        this.shape.cx = cx;
        this.shape.cy = cy;
        this.draw();
      }
      return;
    }
    if (this.moveState) {
      const pos = this.cellAt(p.x, p.y);
      const dx = pos.gx - this.moveState.startGx;
      const dy = pos.gy - this.moveState.startGy;
      if (pos.gx === this.moveState.lastGx && pos.gy === this.moveState.lastGy) return;
      this.moveState.lastGx = pos.gx;
      this.moveState.lastGy = pos.gy;
      this.moveState.moved = true;
      store.applySelectionMove(this.moveState.origin, dx, dy);
      this.dirty = true;
      this.draw();
      return;
    }
    if (this.selectState) {
      const pos = this.cellAt(p.x, p.y);
      const cx = Math.max(0, Math.min(doc.cols - 1, pos.gx));
      const cy = Math.max(0, Math.min(doc.rows - 1, pos.gy));
      const ss = this.selectState;
      if (cx !== ss.sx || cy !== ss.sy) ss.moved = true;
      ss.cx = cx;
      ss.cy = cy;
      store.setSelection({
        x: Math.min(ss.sx, cx),
        y: Math.min(ss.sy, cy),
        w: Math.abs(cx - ss.sx) + 1,
        h: Math.abs(cy - ss.sy) + 1,
      });
      this.draw();
    }
  },

  onTouchEnd(e) {
    const touches = e.touches || [];
    if (this.painting) {
      store.endStroke();
      this.painting = false;
      this.syncUI();
    }
    if (this.shape) this.commitShape();
    if (this.moveState) {
      if (!this.moveState.moved) store.popLastHistory();
      else store.endSelectionMove();
      this.moveState = null;
      this.syncUI();
    }
    if (this.selectState) {
      const ss = this.selectState;
      this.selectState = null;
      if (!ss.moved) {
        store.setSelection(null);
        this.draw();
      }
      this.syncUI();
    }
    if (touches.length === 0) {
      this.gesture = null;
    } else if (touches.length === 1 && this.gesture && this.gesture.mode === 'pinch') {
      const p = this.touchPoint(touches[0]);
      this.gesture = { mode: 'pan', lastX: p.x, lastY: p.y };
    }
  },

  onTouchCancel() {
    if (this.painting) {
      store.endStroke();
      this.painting = false;
      this.syncUI();
    }
    if (this.shape) this.commitShape();
    if (this.moveState) {
      if (!this.moveState.moved) store.popLastHistory();
      else store.endSelectionMove();
      this.moveState = null;
      this.syncUI();
    }
    this.selectState = null;
    this.gesture = null;
  },

  // ---------- UI 同步 ----------

  computeHint() {
    if (this.placing) return '点击画布任意位置放置 · 下方可取消粘贴';
    const tool = store.state.tool;
    if (tool === 'hand') return '单指拖动画面 · 双指缩放';
    if (tool === 'select') return '拖动框选 · 框内拖动移动 · 点空白取消';
    if (tool === 'line') return '按住拖动画直线';
    if (tool === 'rect') return '按住拖动画空心矩形';
    if (tool === 'bgpick') return '点有颜色的格子，把它设为要去掉的背景色并重新生成';
    return '点按或拖动绘制 · 双指缩放平移';
  },

  syncUI() {
    const st = store.state;
    const doc = store.getDoc();
    const palette = store.getPalette();
    const cur = palette.colors[st.colorIndex] || palette.colors[0] || { code: '', name: '', hex: '#FFFFFF' };
    let totalBeads = 0;
    const used = new Set();
    for (let i = 0; i < doc.cells.length; i++) {
      const c = doc.cells[i];
      if (c >= 0) {
        totalBeads++;
        used.add(c);
      }
    }
    const sel = st.selection;
    const clip = st.clipboard;
    const v = st.view;
    this.setData({
      docName: doc.name,
      cols: doc.cols,
      rows: doc.rows,
      totalBeads,
      kinds: used.size,
      curIndex: st.colorIndex,
      curCode: cur.code,
      curName: cur.name,
      curHex: cur.hex,
      tool: st.tool,
      canUndo: st.past.length > 0,
      canRedo: st.future.length > 0,
      hintText: this.computeHint(),
      hasSelection: !!sel,
      selectionInfo: sel ? `${sel.w}×${sel.h}` : '',
      hasClipboard: !!clip,
      clipboardInfo: clip ? `${clip.w}×${clip.h}` : '',
      placing: !!this.placing,
      showSelBar: !!(sel || clip || this.placing),
      viewBeadStyle: v.beadStyle || 'bead',
      viewCode: !!v.showCode,
      viewGrid: !!v.showGrid,
      viewCoords: !!v.showCoords,
      viewGridEvery: v.gridEvery || 5,
    });
  },

  // ---------- 工具栏 ----------

  onPickTool(e) {
    store.setTool(e.currentTarget.dataset.tool);
    if (this.data.placing) this.placing = false;
    this.syncUI();
  },

  onUndo() {
    this.placing = false;
    if (store.undo()) {
      this.invalidate();
      this.syncUI();
    }
  },

  onRedo() {
    this.placing = false;
    if (store.redo()) {
      this.invalidate();
      this.syncUI();
    }
  },

  onRename() {
    const doc = store.getDoc();
    wx.showModal({
      title: '作品名称',
      editable: true,
      placeholderText: doc.name,
      content: doc.name,
      confirmColor: '#E0632F',
      success: (res) => {
        if (res.confirm) {
          store.setName(String(res.content || '').trim() || doc.name);
          this.syncUI();
        }
      },
    });
  },

  // ---------- 选区操作 ----------

  onCopySel() {
    if (!store.copySelection()) return;
    this.placing = true;
    this.syncUI();
    this.toast('已复制，点击画布任意位置放置');
  },

  onCutSel() {
    if (!store.cutSelection()) return;
    this.placing = true;
    this.invalidate();
    this.syncUI();
    this.toast('已剪切，点击画布任意位置放置');
  },

  onDeleteSel() {
    const n = store.deleteSelection();
    if (!n) {
      this.toast('选区里没有内容可删除');
      return;
    }
    this.invalidate();
    this.syncUI();
    this.toast(`已删除 ${n} 颗`);
  },

  onTapPaste() {
    const clip = store.getClipboard();
    if (!clip) return;
    const sel = store.getSelection();
    if (sel) {
      store.pasteAt(sel.x, sel.y);
      store.cancelClipboard();
      this.placing = false;
      this.invalidate();
      this.syncUI();
      this.toast('已粘贴到选区位置');
    } else {
      this.placing = true;
      this.syncUI();
    }
  },

  onCancelSel() {
    store.setSelection(null);
    store.cancelClipboard();
    this.placing = false;
    this.draw();
    this.syncUI();
  },

  // ---------- 调色盘 / 色号清单 ----------

  onOpenPalette() {
    this.setData({ paletteOpen: true, paletteTab: 'colors', replaceMode: false });
    this.buildPaletteSheet();
  },

  onClosePalette() {
    this.setData({ paletteOpen: false, replaceMode: false, replaceFrom: null, replaceFromIdx: -1, customOpen: false });
  },

  buildPaletteSheet() {
    const palette = store.getPalette();
    const doc = store.getDoc();
    const st = store.state;
    const counts = new Map();
    for (let i = 0; i < doc.cells.length; i++) {
      const c = doc.cells[i];
      if (c >= 0) counts.set(c, (counts.get(c) || 0) + 1);
    }
    const usedList = Array.from(counts.entries())
      .map(([idx, count]) => {
        const c = palette.colors[idx];
        if (!c) return null;
        return {
          idx,
          count,
          code: c.code,
          name: c.name,
          hex: c.hex,
          custom: !!c.custom,
          checked: this.checkedSet.has(idx),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.count - a.count || a.idx - b.idx);
    // 清理已不存在的核对标记
    const validIdx = new Set(usedList.map((u) => u.idx));
    Array.from(this.checkedSet).forEach((v) => {
      if (!validIdx.has(v)) this.checkedSet.delete(v);
    });
    const checkedCount = usedList.filter((u) => u.checked).length;

    const customColors = palette.colors
      .filter((c) => c.custom)
      .map((c) => ({ idx: c.index, code: c.code, name: c.name, hex: c.hex }));

    const q = String(this.data.paletteSearch || '').trim().toLowerCase();
    const onlyUsed = this.data.onlyUsed;
    let list = palette.colors.filter((c) => {
      if (onlyUsed && !counts.has(c.index)) return false;
      if (q && !(c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))) return false;
      return true;
    });
    const sort = this.data.paletteSort;
    if (sort === 'hue') {
      list = list.slice().sort((a, b) => E.hueSortKey(a.hex) - E.hueSortKey(b.hex) || a.index - b.index);
    } else if (sort === 'usage') {
      list = list.slice().sort((a, b) => (counts.get(b.index) || 0) - (counts.get(a.index) || 0) || a.index - b.index);
    }
    const colorsView = list.map((c) => ({
      idx: c.index,
      code: c.code,
      name: c.name,
      hex: c.hex,
      count: counts.get(c.index) || 0,
      custom: !!c.custom,
    }));

    let replaceFrom = null;
    if (this.data.replaceMode) {
      const cur = palette.colors[st.colorIndex];
      if (cur) {
        replaceFrom = { idx: cur.index, code: cur.code, name: cur.name, hex: cur.hex, count: counts.get(cur.index) || 0 };
      }
    }
    this.setData({ usedList, customColors, checkedCount, colorsView, replaceFrom, replaceFromIdx: replaceFrom ? replaceFrom.idx : -1 });
  },

  onPaletteTab(e) {
    this.setData({ paletteTab: e.currentTarget.dataset.tab });
  },

  onPaletteSort(e) {
    this.setData({ paletteSort: e.currentTarget.dataset.v });
    this.buildPaletteSheet();
  },

  onPaletteSearch(e) {
    this.setData({ paletteSearch: e.detail.value });
    this.buildPaletteSheet();
  },

  onToggleOnlyUsed() {
    this.setData({ onlyUsed: !this.data.onlyUsed });
    this.buildPaletteSheet();
  },

  onPickColor(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    if (this.data.replaceMode) {
      this.doReplaceTo(idx);
      return;
    }
    store.setColorIndex(idx);
    this.setData({ paletteOpen: false });
    this.syncUI();
  },

  onToggleReplace() {
    if (this.data.replaceMode) {
      this.setData({ replaceMode: false, replaceFrom: null, replaceFromIdx: -1 });
      return;
    }
    const st = store.state;
    const doc = store.getDoc();
    let count = 0;
    for (let i = 0; i < doc.cells.length; i++) if (doc.cells[i] === st.colorIndex) count++;
    if (!count) {
      this.toast('当前选中的颜色还没用上，无法批量替换');
      return;
    }
    const cur = store.getPalette().colors[st.colorIndex];
    if (!cur) return;
    this.setData({
      replaceMode: true,
      paletteTab: 'colors',
      replaceFrom: { idx: st.colorIndex, code: cur.code, name: cur.name, hex: cur.hex, count },
    });
    this.buildPaletteSheet();
  },

  onCancelReplace() {
    this.setData({ replaceMode: false, replaceFrom: null, replaceFromIdx: -1 });
  },

  doReplaceTo(idx) {
    const from = this.data.replaceFrom;
    if (!from) return;
    if (from.idx === idx) {
      this.toast('请点选另一种颜色作为替换目标');
      return;
    }
    const target = store.getPalette().colors[idx];
    if (!target) return;
    wx.showModal({
      title: '批量替换',
      content: `把全部 ${from.count} 颗 ${from.code} 替换为 ${target.code}（${target.name}）？`,
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        const n = store.replaceColor(from.idx, idx);
        this.setData({ replaceMode: false, replaceFrom: null, replaceFromIdx: -1 });
        if (n) this.toast(`已将 ${n} 颗替换为 ${target.code}`);
        this.invalidate();
        this.syncUI();
        this.buildPaletteSheet();
      },
    });
  },

  onToggleChecked(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    if (this.checkedSet.has(idx)) this.checkedSet.delete(idx);
    else this.checkedSet.add(idx);
    this.buildPaletteSheet();
  },

  onOpenCustom() {
    const cur = store.getPalette().colors[store.state.colorIndex];
    this.setData({
      customOpen: !this.data.customOpen,
      customHex: cur ? cur.hex : '#E0632F',
      customName: '',
      customValid: true,
    });
  },

  onCustomHexInput(e) {
    const value = e.detail.value;
    this.setData({ customHex: value, customValid: !!E.normalizeHex(value) });
  },

  onCustomNameInput(e) {
    this.setData({ customName: e.detail.value });
  },

  onAddCustom() {
    const norm = E.normalizeHex(this.data.customHex);
    if (!norm) {
      this.toast('请输入 #RRGGBB 格式的颜色值');
      return;
    }
    const idx = store.addCustomColor(norm, this.data.customName);
    if (idx < 0) {
      this.toast('添加失败，请检查颜色值');
      return;
    }
    this.setData({ customOpen: false });
    this.toast('已添加自定义色，已设为当前色');
    this.syncUI();
    this.buildPaletteSheet();
  },

  onDeleteCustom(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const c = store.getPalette().colors[idx];
    if (!c || !c.custom) return;
    wx.showModal({
      title: '删除自定义色',
      content: `删除 ${c.code}（${c.name}）？用到的格子会换成最接近的内置色。`,
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.removeCustomColor(idx);
        this.checkedSet.delete(idx);
        this.invalidate();
        this.syncUI();
        this.buildPaletteSheet();
      },
    });
  },

  onEraseColor(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const c = store.getPalette().colors[idx];
    if (!c) return;
    wx.showModal({
      title: '擦掉这个颜色',
      content: `画布上所有 ${c.code}（${c.name}）都会被清空，确定吗？`,
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.eraseColorEverywhere(idx);
        this.invalidate();
        this.syncUI();
        this.buildPaletteSheet();
        this.toast(`已擦掉 ${c.code}`);
      },
    });
  },

  // ---------- 更多操作 ----------

  onOpenMore() {
    const doc = store.getDoc();
    const idx = Math.max(0, this.data.palettes.findIndex((p) => p.id === doc.paletteId));
    this.setData({
      moreOpen: true,
      sizeW: doc.cols,
      sizeH: doc.rows,
      paletteIndex: idx,
      paletteLabel: this.data.palettes[idx] ? this.data.palettes[idx].label : '',
    });
  },

  onCloseMore() {
    this.setData({ moreOpen: false });
  },

  onViewChip(e) {
    const v = e.currentTarget.dataset.v;
    if (v === 'bead' || v === 'pixel') store.setView({ beadStyle: v });
    else store.setView({ gridEvery: Number(v) });
    this.invalidate();
    this.syncUI();
  },

  onViewSwitch(e) {
    const key = e.currentTarget.dataset.key;
    const val = !!e.detail.value;
    store.setView({ [key]: val });
    if (key === 'showCoords') this.fitView();
    else this.invalidate();
    this.syncUI();
  },

  onRotate(e) {
    const dir = Number(e.currentTarget.dataset.dir || 1);
    this.placing = false;
    store.rotate(dir > 0);
    this.invalidate();
    this.syncUI();
    this.fitView();
  },

  onMirror(e) {
    this.placing = false;
    store.mirror(e.currentTarget.dataset.axis === 'h');
    this.invalidate();
    this.syncUI();
  },

  onTrim() {
    const rect = store.trim();
    if (!rect) {
      this.toast('画布是空的，没有可裁剪的内容');
      return;
    }
    this.invalidate();
    this.syncUI();
    this.fitView();
    this.toast(`已裁剪到 ${rect.w} × ${rect.h}`);
  },

  onSizePreset(e) {
    const v = Number(e.currentTarget.dataset.v);
    this.setData({ sizeW: v, sizeH: v });
  },

  onSizeInput(e) {
    const key = e.currentTarget.dataset.key;
    const v = parseInt(e.detail.value, 10);
    this.setData({ [key]: isNaN(v) ? 0 : v });
  },

  onApplyResize() {
    const changed = store.resize(this.data.sizeW || 32, this.data.sizeH || 32);
    if (!changed) {
      this.toast('尺寸没有变化');
      return;
    }
    const doc = store.getDoc();
    this.setData({ sizeW: doc.cols, sizeH: doc.rows });
    this.invalidate();
    this.syncUI();
    this.fitView();
    this.toast(`画布已调整为 ${doc.cols} × ${doc.rows}`);
  },

  onPaletteChange(e) {
    const idx = Number(e.detail.value);
    const pal = this.data.palettes[idx];
    if (!pal) return;
    this.setData({ paletteIndex: idx, paletteLabel: pal.label });
    wx.showModal({
      title: '切换色卡',
      content: `切换为「${pal.label}」后，画布上已有的颜色会按最近色重新匹配，自定义色会被清空。确定吗？`,
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.changePalette(pal.id);
        this.invalidate();
        this.syncUI();
      },
    });
  },

  onClearCanvas() {
    wx.showModal({
      title: '清空画布',
      content: '画布上的所有颜色都会被清空（可用撤销恢复），确定吗？',
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        this.placing = false;
        store.clearAll();
        this.invalidate();
        this.syncUI();
      },
    });
  },

  onReimport() {
    this.setData({ moreOpen: false });
    const src = store.state.source && store.state.source.path;
    if (src) {
      const name = (store.state.source && store.state.source.name) || '未命名作品';
      wx.navigateTo({
        url: `/pages/pindou/import/import?src=${encodeURIComponent(src)}&name=${encodeURIComponent(name)}`,
      });
      return;
    }
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        wx.navigateTo({
          url: `/pages/pindou/import/import?src=${encodeURIComponent(f.tempFilePath)}&name=${encodeURIComponent('我的图片')}`,
        });
      },
      fail: () => {},
    });
  },

  onCopyCsv() {
    const doc = store.getDoc();
    const csv = E.buildCsv(doc, store.getPalette());
    wx.setClipboardData({
      data: csv,
      success: () => this.toast('色号清单 CSV 已复制'),
    });
  },

  onCopyProject() {
    const text = store.saveProjectJSON();
    wx.setClipboardData({
      data: text,
      success: () => this.toast('工程 JSON 已复制'),
    });
  },

  async onShareCsv() {
    const doc = store.getDoc();
    const csv = E.buildCsv(doc, store.getPalette());
    try {
      await files.shareTextFile(E.exportFileName(doc, 'csv'), csv);
    } catch (e) {
      wx.setClipboardData({ data: csv });
      this.toast(e.message === 'unsupported' ? '当前版本不支持发文件，已复制 CSV' : '发送未完成，已复制 CSV');
    }
  },

  async onShareProject() {
    const doc = store.getDoc();
    const text = store.saveProjectJSON();
    try {
      await files.shareTextFile(E.exportFileName(doc, 'json'), text);
    } catch (e) {
      wx.setClipboardData({ data: text });
      this.toast(e.message === 'unsupported' ? '当前版本不支持发文件，已复制 JSON' : '发送未完成，已复制 JSON');
    }
  },

  onBackHome() {
    store.persist();
    const pages = getCurrentPages();
    if (pages.length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: '/pages/pindou/home/home' });
  },

  // ---------- 导出 ----------

  getWindowSize() {
    try {
      if (wx.getWindowInfo) {
        const w = wx.getWindowInfo();
        return { width: w.windowWidth, height: w.windowHeight };
      }
    } catch (e) {
      // ignore
    }
    const s = wx.getSystemInfoSync();
    return { width: s.windowWidth, height: s.windowHeight };
  },

  layoutExport(sheet) {
    const doc = store.getDoc();
    const palette = store.getPalette();
    const opts = Object.assign({}, E.DEFAULT_SHEET_OPTIONS, sheet, { title: doc.name });
    const plan = render.planSheet(doc, palette, opts);
    const win = this.getWindowSize();
    const maxW = win.width - 56;
    const maxH = Math.round(win.height * 0.5);
    let cssW = maxW;
    let cssH = Math.round((cssW * plan.H) / plan.W);
    if (cssH > maxH) {
      cssH = maxH;
      cssW = Math.round((cssH * plan.W) / plan.H);
    }
    return { w: cssW, h: cssH };
  },

  onOpenExport() {
    this.setData({ moreOpen: false });
    const sheet = Object.assign(
      { showNumbers: true, showCoordinates: true, includeLegend: true, showGrid: true, gridEvery: 5, title: '', author: '' },
      store.state.sheet,
    );
    const size = this.layoutExport(sheet);
    this.setData(
      {
        exportOpen: true,
        exportCssW: size.w,
        exportCssH: size.h,
        exportSheet: sheet,
        exportTitle: sheet.title || '',
        exportAuthor: sheet.author || '',
        exportLoading: true,
      },
      () => wx.nextTick(() => this.renderExportCanvas()),
    );
  },

  onCloseExport() {
    this.exportCanvas = null;
    this.setData({ exportOpen: false });
  },

  exportOpts() {
    const doc = store.getDoc();
    return Object.assign({}, E.DEFAULT_SHEET_OPTIONS, this.data.exportSheet, {
      title: String(this.data.exportTitle || '').trim() || doc.name,
      author: String(this.data.exportAuthor || '').trim(),
    });
  },

  renderExportCanvas() {
    wx.createSelectorQuery()
      .in(this)
      .select('#exportCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res && res[0];
        if (!info || !info.node) {
          this.setData({ exportLoading: false });
          return;
        }
        try {
          const doc = store.getDoc();
          const palette = store.getPalette();
          render.renderSheet(info.node, doc, palette, this.exportOpts());
          this.exportCanvas = info.node;
          this.setData({ exportLoading: false });
        } catch (e) {
          this.setData({ exportLoading: false });
          this.toast('图纸预览生成失败');
        }
      });
  },

  updateExportSheet(patch) {
    const sheet = Object.assign({}, this.data.exportSheet, patch);
    store.setSheet(patch);
    const size = this.layoutExport(sheet);
    this.setData({ exportSheet: sheet, exportCssW: size.w, exportCssH: size.h }, () =>
      wx.nextTick(() => this.renderExportCanvas()),
    );
  },

  onExportToggle(e) {
    const key = e.currentTarget.dataset.key;
    this.updateExportSheet({ [key]: !this.data.exportSheet[key] });
  },

  onExportGridEvery(e) {
    this.updateExportSheet({ gridEvery: Number(e.currentTarget.dataset.v) });
  },

  onExportTitleInput(e) {
    this.data.exportTitle = e.detail.value;
  },

  onExportAuthorInput(e) {
    this.data.exportAuthor = e.detail.value;
  },

  onExportMetaBlur() {
    store.setSheet({ title: this.data.exportTitle, author: this.data.exportAuthor });
    this.renderExportCanvas();
  },

  async onSaveExport() {
    if (!this.exportCanvas || this.data.saving) return;
    this.setData({ saving: true });
    try {
      const file = await canvasUtil.canvasToTempFile(this.exportCanvas);
      await canvasUtil.saveFileToAlbum(file);
      wx.showToast({ title: '已保存到相册', icon: 'success' });
    } catch (e) {
      const msg = (e && e.message) || '';
      if (!/auth|deny|cancel/i.test(msg)) {
        wx.showToast({ title: '保存失败', icon: 'none' });
      }
    }
    this.setData({ saving: false });
  },

  async onShareExport() {
    if (!this.exportCanvas || this.data.sharing) return;
    if (!wx.showShareImageMenu) {
      this.toast('当前微信版本不支持分享图片');
      return;
    }
    this.setData({ sharing: true });
    try {
      const file = await canvasUtil.canvasToTempFile(this.exportCanvas);
      wx.showShareImageMenu({ path: file, fail: () => {} });
    } catch (e) {
      this.toast('分享图片失败');
    }
    this.setData({ sharing: false });
  },

  onExportCopyCsv() {
    this.onCopyCsv();
  },
});
