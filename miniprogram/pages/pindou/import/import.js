const E = require('../../../lib/engine.js').pindou;
const store = require('../../../utils/pindou-store');
const session = require('../../../utils/session');
const canvasUtil = require('../../../utils/canvas');
const { orientPixels, orientedSize } = require('../../../utils/image-utils');

const LONG_PRESETS = [32, 48, 64, 100, 150];
const STRING_KEYS = { sampleMode: 1, fit: 1, dither: 1, smooth: 1 };
const RATIOS = { '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, '9:16': 9 / 16 };
const RATIO_SWAP = { free: 'free', '1:1': '1:1', '4:3': '3:4', '3:4': '4:3', '16:9': '9:16', '9:16': '16:9' };
const MAX_COLOR_OPTIONS = [0, 8, 12, 16, 24, 32];
const MIN_CLUSTER_OPTIONS = [0, 2, 4, 6];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

Page({
  data: {
    src: '',
    name: '未命名作品',
    loading: true,
    error: '',
    previewW: 0,
    previewH: 0,
    imgW: 0,
    imgH: 0,
    gridW: 0,
    gridH: 0,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    cropText: '',
    ratioKey: 'free',
    ratioOptions: [
      { key: 'free', label: '自由' },
      { key: '1:1', label: '1:1' },
      { key: '4:3', label: '4:3' },
      { key: '3:4', label: '3:4' },
      { key: '16:9', label: '16:9' },
      { key: '9:16', label: '9:16' },
    ],
    rot: 0,
    flipH: false,
    flipV: false,
    longEdge: 48,
    longPresets: LONG_PRESETS,
    palettes: [],
    paletteIndex: 0,
    paletteLabel: '',
    fit: 'cover',
    fitOptions: [
      { v: 'cover', label: '裁切铺满' },
      { v: 'contain', label: '完整留白' },
      { v: 'stretch', label: '拉伸填满' },
    ],
    sampleMode: 'clear',
    modeOptions: [
      { v: 'clear', label: '清晰' },
      { v: 'cartoon', label: '卡通' },
    ],
    cartoonDominance: 0.55,
    maxColors: 0,
    maxColorOptions: [
      { v: 0, label: '不限' },
      { v: 8, label: '8 色' },
      { v: 12, label: '12 色' },
      { v: 16, label: '16 色' },
      { v: 24, label: '24 色' },
      { v: 32, label: '32 色' },
    ],
    mergeThreshold: 0,
    removeBackground: false,
    bgTolerance: 10,
    bgColors: [],
    dither: 'none',
    ditherOptions: [
      { v: 'none', label: '关闭' },
      { v: 'fs', label: 'Floyd–Steinberg' },
      { v: 'atkinson', label: 'Atkinson' },
    ],
    ditherStrength: 0.8,
    smooth: 'off',
    smoothOptions: [
      { v: 'off', label: '关闭' },
      { v: 'light', label: '轻度' },
      { v: 'strong', label: '强力' },
    ],
    minCluster: 0,
    minClusterOptions: [
      { v: 0, label: '关' },
      { v: 2, label: '2 格' },
      { v: 4, label: '4 格' },
      { v: 6, label: '6 格' },
    ],
    saturation: 100,
    contrast: 100,
    brightness: 0,
    advancedOpen: false,
    generating: false,
  },

  onShow() {
    session.guard();
  },

  onLoad(query) {
    if (!session.guard()) return;
    const list = E.listPalettes();
    const palettes = list.map((p) => ({ id: p.id, label: E.paletteLabel(p) }));
    let src = query.src ? decodeURIComponent(query.src) : '';
    let name = query.name ? decodeURIComponent(query.name) : '';
    if (!src && store.state.source && store.state.source.path) {
      src = store.state.source.path;
      name = name || store.state.source.name || '';
    }
    const doc = store.state.doc;
    // 从工作台「重新生成」进来时沿用当前图纸尺寸与上次的生成参数；新选图片默认从长边 48 格起步
    const reopening = !!(doc && store.state.source && store.state.source.path === src);
    let longEdge = 48;
    const initial = {
      src,
      name: name || '未命名作品',
      palettes,
      paletteLabel: palettes[0].label,
      longEdge,
    };
    if (reopening) {
      longEdge = Math.max(E.MIN_DIM, Math.min(E.MAX_DIM, Math.max(doc.cols, doc.rows)));
      initial.longEdge = longEdge;
      if (doc.paletteId) {
        const idx = palettes.findIndex((p) => p.id === doc.paletteId);
        if (idx >= 0) {
          initial.paletteIndex = idx;
          initial.paletteLabel = palettes[idx].label;
        }
      }
      initial.name = doc.name || initial.name;
      const o = Object.assign({}, E.DEFAULT_OPTIONS, store.state.opts || {});
      if (o.fit === 'cover' || o.fit === 'contain' || o.fit === 'stretch') initial.fit = o.fit;
      if (o.sampleMode === 'clear' || o.sampleMode === 'cartoon') initial.sampleMode = o.sampleMode;
      if (typeof o.cartoonDominance === 'number') initial.cartoonDominance = o.cartoonDominance;
      if (typeof o.saturation === 'number') initial.saturation = o.saturation;
      if (typeof o.contrast === 'number') initial.contrast = o.contrast;
      if (typeof o.brightness === 'number') initial.brightness = o.brightness;
      initial.removeBackground = !!o.removeBackground;
      if (typeof o.bgTolerance === 'number') initial.bgTolerance = o.bgTolerance;
      if (Array.isArray(o.bgColors)) initial.bgColors = o.bgColors.slice();
      if (typeof o.mergeThreshold === 'number') initial.mergeThreshold = o.mergeThreshold;
      if (MAX_COLOR_OPTIONS.indexOf(o.maxColors) >= 0) initial.maxColors = o.maxColors;
      if (o.dither === 'none' || o.dither === 'fs' || o.dither === 'atkinson') initial.dither = o.dither;
      if (typeof o.ditherStrength === 'number') initial.ditherStrength = o.ditherStrength;
      if (o.smooth === 'off' || o.smooth === 'light' || o.smooth === 'strong') initial.smooth = o.smooth;
      if (MIN_CLUSTER_OPTIONS.indexOf(o.minCluster) >= 0) initial.minCluster = o.minCluster;
    }
    if (!src) {
      this.setData({ loading: false, error: '没有拿到图片，请返回重新选择。' });
      return;
    }
    this.setData(initial);
  },

  onReady() {
    if (!this.data.src) return;
    this.initCanvases()
      .then(() => this.loadSource(this.data.src))
      .catch((e) => this.setData({ loading: false, error: (e && e.message) || '画布初始化失败' }));
  },

  initCanvases() {
    return new Promise((resolve, reject) => {
      wx.createSelectorQuery()
        .in(this)
        .select('#previewCanvas')
        .fields({ node: true, size: true, rect: true })
        .select('#workCanvas')
        .fields({ node: true })
        .exec((res) => {
          if (!res || !res[0] || !res[0].node) {
            reject(new Error('画布初始化失败'));
            return;
          }
          const node = res[0].node;
          this.preview = node;
          this.previewW = res[0].width;
          this.previewH = res[0].height;
          this.previewLeft = res[0].left || 0;
          this.previewTop = res[0].top || 0;
          this.dpr = canvasUtil.getDpr();
          node.width = Math.round(this.previewW * this.dpr);
          node.height = Math.round(this.previewH * this.dpr);
          this.previewCtx = node.getContext('2d');
          this.work = res[1] && res[1].node;
          resolve();
        });
    });
  },

  async loadSource(src) {
    try {
      const img = await canvasUtil.loadImage(this.preview, src);
      this.img = img;
      const imgW = img.width || 1;
      const imgH = img.height || 1;
      const read = canvasUtil.readImagePixels(this.work || this.preview, img, 768);
      this.origPixels = read.pixels;
      this.pw = read.w;
      this.ph = read.h;
      this.setData({ imgW, imgH, loading: false, error: '' });
      this.updateGridDims();
      this.drawPreview();
    } catch (e) {
      this.setData({ loading: false, error: (e && e.message) || '图片读取失败' });
    }
  },

  orientedDims() {
    const d = this.data;
    return orientedSize(d.imgW || 1, d.imgH || 1, d.rot);
  },

  pixDims() {
    const d = this.data;
    return orientedSize(this.pw || d.imgW || 1, this.ph || d.imgH || 1, d.rot);
  },

  gridDims() {
    const d = this.data;
    const os = this.orientedDims();
    const ew = Math.max(1, os.w * d.crop.w);
    const eh = Math.max(1, os.h * d.crop.h);
    const base = Math.max(E.MIN_DIM, Math.min(E.MAX_DIM, Math.round(d.longEdge || 48)));
    let cols;
    let rows;
    if (ew >= eh) {
      cols = base;
      rows = Math.max(4, Math.round((base * eh) / ew));
    } else {
      rows = base;
      cols = Math.max(4, Math.round((base * ew) / eh));
    }
    cols = Math.max(E.MIN_DIM, Math.min(E.MAX_DIM, cols));
    rows = Math.max(E.MIN_DIM, Math.min(E.MAX_DIM, rows));
    return { cols, rows };
  },

  updateGridDims() {
    if (!this.data.imgW) return;
    const g = this.gridDims();
    const ps = this.pixDims();
    const d = this.data;
    const cw = Math.max(1, Math.round(ps.w * d.crop.w));
    const ch = Math.max(1, Math.round(ps.h * d.crop.h));
    this.setData({
      gridW: g.cols,
      gridH: g.rows,
      cropText: `选区 ${cw}×${ch} 像素 · 输出 ${g.cols} × ${g.rows} 格`,
    });
  },

  // ---------- 预览与裁剪框 ----------

  drawPreview() {
    const ctx = this.previewCtx;
    if (!ctx || !this.img) return;
    const d = this.data;
    const dpr = this.dpr || 2;
    const W = this.previewW;
    const H = this.previewH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#F3EEE3';
    ctx.fillRect(0, 0, W, H);
    const os = this.orientedDims();
    const s = Math.min((W - 28) / os.w, (H - 28) / os.h);
    const dw = os.w * s;
    const dh = os.h * s;
    const dx = (W - dw) / 2;
    const dy = (H - dh) / 2;
    this.imgRect = { x: dx, y: dy, w: dw, h: dh, osW: os.w, osH: os.h };

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    ctx.translate(W / 2, H / 2);
    ctx.scale(d.flipH ? -1 : 1, d.flipV ? -1 : 1);
    ctx.rotate((d.rot * Math.PI) / 2);
    ctx.scale(s, s);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, -d.imgW / 2, -d.imgH / 2, d.imgW, d.imgH);
    ctx.restore();

    // 裁剪框与遮罩
    const c = d.crop;
    const cx = dx + c.x * dw;
    const cy = dy + c.y * dh;
    const cw = c.w * dw;
    const ch = c.h * dh;
    ctx.fillStyle = 'rgba(36,24,18,0.52)';
    if (cy > dy) ctx.fillRect(dx, dy, dw, cy - dy);
    if (cy + ch < dy + dh) ctx.fillRect(dx, cy + ch, dw, dy + dh - (cy + ch));
    if (cx > dx) ctx.fillRect(dx, cy, cx - dx, ch);
    if (cx + cw < dx + dw) ctx.fillRect(cx + cw, cy, dx + dw - (cx + cw), ch);

    // 三分线辅助
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let k = 1; k <= 2; k++) {
      const gx = cx + (cw * k) / 3;
      const gy = cy + (ch * k) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, cy);
      ctx.lineTo(gx, cy + ch);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, gy);
      ctx.lineTo(cx + cw, gy);
      ctx.stroke();
    }

    // 边框与四角手柄
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy, cw, ch);
    const hs = 12;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E0632F';
    ctx.lineWidth = 2;
    const corners = [
      [cx, cy],
      [cx + cw, cy],
      [cx, cy + ch],
      [cx + cw, cy + ch],
    ];
    for (const [px, py] of corners) {
      ctx.fillRect(px - hs / 2, py - hs / 2, hs, hs);
      ctx.strokeRect(px - hs / 2, py - hs / 2, hs, hs);
    }
  },

  canvasPoint(t) {
    let x = t.x;
    let y = t.y;
    if (typeof x !== 'number' || typeof y !== 'number') {
      x = (t.clientX || 0) - (this.previewLeft || 0);
      y = (t.clientY || 0) - (this.previewTop || 0);
    }
    return { x, y };
  },

  toUV(p) {
    const r = this.imgRect;
    return {
      u: clamp01((p.x - r.x) / r.w),
      v: clamp01((p.y - r.y) / r.h),
    };
  },

  setCrop(crop) {
    const c = {
      x: clamp01(crop.x),
      y: clamp01(crop.y),
      w: Math.min(1 - clamp01(crop.x), Math.max(0.02, crop.w)),
      h: Math.min(1 - clamp01(crop.y), Math.max(0.02, crop.h)),
    };
    // 防止浮点误差导致越界
    if (c.x + c.w > 1) c.w = 1 - c.x;
    if (c.y + c.h > 1) c.h = 1 - c.y;
    this.setData({ crop: c }, () => {
      this.updateGridDims();
      this.drawPreview();
    });
  },

  onPreviewTouchStart(e) {
    if (!this.imgRect || !this.img) return;
    if (!e.touches || e.touches.length !== 1) {
      this.cropDrag = null;
      return;
    }
    const p = this.canvasPoint(e.touches[0]);
    const r = this.imgRect;
    const uv = this.toUV(p);
    const c = this.data.crop;
    const corners = [
      { name: 'tl', x: r.x + c.x * r.w, y: r.y + c.y * r.h },
      { name: 'tr', x: r.x + (c.x + c.w) * r.w, y: r.y + c.y * r.h },
      { name: 'bl', x: r.x + c.x * r.w, y: r.y + (c.y + c.h) * r.h },
      { name: 'br', x: r.x + (c.x + c.w) * r.w, y: r.y + (c.y + c.h) * r.h },
    ];
    let best = null;
    let bestD = 28;
    for (const k of corners) {
      const dd = Math.hypot(p.x - k.x, p.y - k.y);
      if (dd < bestD) {
        bestD = dd;
        best = k.name;
      }
    }
    if (best) {
      this.cropDrag = { mode: 'corner', corner: best, startCrop: Object.assign({}, c) };
      return;
    }
    if (uv.u >= c.x && uv.u <= c.x + c.w && uv.v >= c.y && uv.v <= c.y + c.h) {
      this.cropDrag = { mode: 'move', startCrop: Object.assign({}, c), startU: uv.u, startV: uv.v };
    } else {
      this.cropDrag = { mode: 'new', startCrop: Object.assign({}, c), startU: uv.u, startV: uv.v, moved: false };
    }
  },

  /** 以 (ax, ay) 为锚点，向 (dirX, dirY) 方向取 wpx×hpx 像素，按比例约束并限制在图片内，返回归一化 rect */
  aspectRect(ax, ay, dirX, dirY, wpx, hpx, ratio, osW, osH) {
    let widthPx = wpx;
    let heightPx = hpx;
    if (ratio) {
      widthPx = Math.min(wpx, hpx * ratio);
      const minPx = Math.max(6, 0.03 * Math.min(osW, osH));
      if (widthPx < minPx) widthPx = minPx;
      heightPx = widthPx / ratio;
    }
    const maxW = dirX < 0 ? ax * osW : (1 - ax) * osW;
    const maxH = dirY < 0 ? ay * osH : (1 - ay) * osH;
    if (widthPx > maxW) {
      widthPx = maxW;
      if (ratio) heightPx = widthPx / ratio;
    }
    if (heightPx > maxH) {
      heightPx = maxH;
      if (ratio) widthPx = heightPx * ratio;
    }
    if (!ratio) {
      const minN = 0.03;
      if (widthPx < minN * osW) widthPx = Math.min(maxW, minN * osW);
      if (heightPx < minN * osH) heightPx = Math.min(maxH, minN * osH);
    }
    const w = widthPx / osW;
    const h = heightPx / osH;
    return { x: dirX < 0 ? ax - w : ax, y: dirY < 0 ? ay - h : ay, w, h };
  },

  onPreviewTouchMove(e) {
    const drag = this.cropDrag;
    if (!drag || !this.imgRect || !e.touches || !e.touches.length) return;
    const p = this.canvasPoint(e.touches[0]);
    const uv = this.toUV(p);
    const r = this.imgRect;
    const ratio = this.data.ratioKey === 'free' ? null : RATIOS[this.data.ratioKey];
    const c = drag.startCrop;
    if (drag.mode === 'move') {
      const nx = clamp(c.x + (uv.u - drag.startU), 0, 1 - c.w);
      const ny = clamp(c.y + (uv.v - drag.startV), 0, 1 - c.h);
      this.setCrop({ x: nx, y: ny, w: c.w, h: c.h });
      return;
    }
    if (drag.mode === 'corner') {
      const left = drag.corner === 'tl' || drag.corner === 'bl';
      const up = drag.corner === 'tl' || drag.corner === 'tr';
      const ax = left ? c.x + c.w : c.x;
      const ay = up ? c.y + c.h : c.y;
      const dirX = left ? -1 : 1;
      const dirY = up ? -1 : 1;
      const wpx = Math.abs(uv.u - ax) * r.osW;
      const hpx = Math.abs(uv.v - ay) * r.osH;
      this.setCrop(this.aspectRect(ax, ay, dirX, dirY, wpx, hpx, ratio, r.osW, r.osH));
      return;
    }
    if (drag.mode === 'new') {
      const du = Math.abs(uv.u - drag.startU);
      const dv = Math.abs(uv.v - drag.startV);
      if (!drag.moved && du < 0.006 && dv < 0.006) return;
      drag.moved = true;
      const dirX = uv.u >= drag.startU ? 1 : -1;
      const dirY = uv.v >= drag.startV ? 1 : -1;
      const wpx = Math.max(0.001, du) * r.osW;
      const hpx = Math.max(0.001, dv) * r.osH;
      this.setCrop(this.aspectRect(drag.startU, drag.startV, dirX, dirY, wpx, hpx, ratio, r.osW, r.osH));
    }
  },

  onPreviewTouchEnd() {
    const drag = this.cropDrag;
    if (drag && drag.mode === 'new' && !drag.moved) {
      // 框外单击不改变现有选区
      this.setCrop(drag.startCrop);
    }
    this.cropDrag = null;
  },

  onPickRatio(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ ratioKey: key });
    if (key === 'free') return;
    const ratio = RATIOS[key];
    if (!ratio) return;
    const os = this.orientedDims();
    const A = os.w / os.h;
    let w;
    let h;
    if (ratio > A) {
      w = 1;
      h = A / ratio;
    } else {
      h = 1;
      w = ratio / A;
    }
    this.setCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  },

  onResetCrop() {
    this.setData({ ratioKey: 'free' });
    this.setCrop({ x: 0, y: 0, w: 1, h: 1 });
  },

  // ---------- 旋转 / 翻转 ----------

  onRotate(e) {
    const dir = Number(e.currentTarget.dataset.dir || 1);
    const old = this.data;
    const c = old.crop;
    const rot = (((old.rot + dir) % 4) + 4) % 4;
    let crop;
    if (dir === 1) {
      crop = { x: 1 - (c.y + c.h), y: c.x, w: c.h, h: c.w };
    } else {
      crop = { x: c.y, y: 1 - (c.x + c.w), w: c.h, h: c.w };
    }
    this.setData({ rot, crop, ratioKey: RATIO_SWAP[old.ratioKey] || 'free' });
    this.updateGridDims();
    this.drawPreview();
  },

  onFlip(e) {
    const axis = e.currentTarget.dataset.axis;
    const old = this.data;
    const c = old.crop;
    if (axis === 'h') {
      this.setData({ flipH: !old.flipH, crop: { x: 1 - (c.x + c.w), y: c.y, w: c.w, h: c.h } });
    } else {
      this.setData({ flipV: !old.flipV, crop: { x: c.x, y: 1 - (c.y + c.h), w: c.w, h: c.h } });
    }
    this.updateGridDims();
    this.drawPreview();
  },

  // ---------- 参数 ----------

  onPickLong(e) {
    this.setData({ longEdge: Number(e.currentTarget.dataset.v) });
    this.updateGridDims();
  },

  onLongInput(e) {
    const v = parseInt(e.detail.value, 10);
    if (!isNaN(v)) {
      this.setData({ longEdge: Math.max(4, Math.min(150, v)) });
      this.updateGridDims();
    }
  },

  onPaletteChange(e) {
    const idx = Number(e.detail.value);
    this.setData({ paletteIndex: idx, paletteLabel: this.data.palettes[idx].label });
  },

  onChip(e) {
    const ds = e.currentTarget.dataset;
    const key = ds.key;
    const val = STRING_KEYS[key] ? String(ds.v) : Number(ds.v);
    this.setData({ [key]: val });
  },

  onSlider(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [key]: Number(e.detail.value) });
  },

  onSwitch(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [key]: !!e.detail.value });
  },

  onRemoveBgColor(e) {
    const hex = e.currentTarget.dataset.hex;
    this.setData({ bgColors: this.data.bgColors.filter((h) => h !== hex) });
  },

  onToggleAdvanced() {
    this.setData({ advancedOpen: !this.data.advancedOpen });
  },

  onBack() {
    wx.navigateBack({ delta: 1, fail: () => wx.reLaunch({ url: '/pages/pindou/home/home' }) });
  },

  onGenerate() {
    if (this.data.generating) return;
    if (!this.img || !this.origPixels) {
      wx.showToast({ title: '图片还没准备好', icon: 'none' });
      return;
    }
    const d = this.data;
    const grid = this.gridDims();
    this.setData({ generating: true });
    wx.showLoading({ title: '正在生成图纸…', mask: true });
    setTimeout(() => {
      try {
        const oriented = orientPixels(this.origPixels, this.pw, this.ph, d.rot, d.flipH, d.flipV);
        // 按裁剪框取子区域（归一化坐标 → 像素）
        let useData = oriented.data;
        let uw = oriented.w;
        let uh = oriented.h;
        const c = d.crop;
        const x0 = Math.max(0, Math.min(uw - 1, Math.round(c.x * uw)));
        const y0 = Math.max(0, Math.min(uh - 1, Math.round(c.y * uh)));
        const x1 = Math.max(x0 + 1, Math.min(uw, Math.round((c.x + c.w) * uw)));
        const y1 = Math.max(y0 + 1, Math.min(uh, Math.round((c.y + c.h) * uh)));
        if (x1 - x0 < uw || y1 - y0 < uh) {
          const cw = x1 - x0;
          const ch = y1 - y0;
          const buf = new Uint8ClampedArray(cw * ch * 4);
          for (let y = 0; y < ch; y++) {
            const src = ((y0 + y) * uw + x0) * 4;
            buf.set(oriented.data.subarray(src, src + cw * 4), y * cw * 4);
          }
          useData = buf;
          uw = cw;
          uh = ch;
        }
        const source = E.buildSourceImage(useData, uw, uh);
        const palette = E.getPalette(d.palettes[d.paletteIndex].id);
        const opts = Object.assign({}, E.DEFAULT_OPTIONS, {
          cols: grid.cols,
          rows: grid.rows,
          fit: d.fit,
          sampleMode: d.sampleMode,
          cartoonDominance: d.cartoonDominance,
          saturation: d.saturation,
          contrast: d.contrast,
          brightness: d.brightness,
          removeBackground: d.removeBackground,
          bgTolerance: d.bgTolerance,
          bgColors: d.bgColors.slice(),
          mergeThreshold: d.mergeThreshold,
          maxColors: d.maxColors,
          dither: d.dither,
          ditherStrength: d.ditherStrength,
          smooth: d.smooth,
          minCluster: d.minCluster,
        });
        const res = E.convertImage(source, palette.colors, opts);
        store.applyGenerated({
          cells: res.cells,
          cols: res.cols,
          rows: res.rows,
          paletteId: palette.id,
          name: d.name || '未命名作品',
          opts,
          source: { name: d.name || '未命名作品', path: d.src, image: source },
        });
        wx.hideLoading();
        this.setData({ generating: false });
        const pages = getCurrentPages();
        const prev = pages.length >= 2 ? pages[pages.length - 2] : null;
        if (prev && prev.route === 'pages/pindou/workspace/workspace') {
          wx.navigateBack({ delta: 1 });
        } else {
          wx.redirectTo({ url: '/pages/pindou/workspace/workspace' });
        }
      } catch (err) {
        wx.hideLoading();
        this.setData({ generating: false });
        wx.showModal({
          title: '生成失败',
          content: String((err && err.message) || err),
          cancelText: '关闭',
          showCancel: false,
          confirmColor: '#E0632F',
        });
      }
    }, 80);
  },
});
