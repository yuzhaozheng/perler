const C = require('../../../lib/engine.js').crochet;
const store = require('../../../utils/crochet-store');
const canvasUtil = require('../../../utils/canvas');
const session = require('../../../utils/session');
const nav = require('../../../utils/nav');

function windowSize() {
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
}

Page({
  data: {
    src: '',
    loading: false,
    error: '',
    imgW: 0,
    imgH: 0,
    pixW: 0,
    pixH: 0,
    exactAvailable: false,
    width: 28,
    maxColors: 5,
    whiteAsBackground: false,
    pixelExact: true,
    title: '图片片钩作品',
    resultInfo: '',
    paletteItems: [],
    notes: '',
    gridCssW: 0,
    gridCssH: 0,
    busy: false,
  },

  onLoad() {
    if (!session.getSession()) {
      nav.goGate();
      return;
    }
  },

  onReady() {
    wx.createSelectorQuery()
      .in(this)
      .select('#workCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        this.work = res && res[0] && res[0].node;
        if (this.pendingSrc) {
          const s = this.pendingSrc;
          this.pendingSrc = '';
          void this.loadSource(s);
        }
      });
  },

  onPickImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['original', 'compressed'],
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        this.setData({ src: f.tempFilePath, error: '', loading: true, resultInfo: '', paletteItems: [], notes: '' });
        this.result = null;
        this.rawPixels = null;
        if (this.work) void this.loadSource(f.tempFilePath);
        else this.pendingSrc = f.tempFilePath;
      },
      fail: () => {},
    });
  },

  async loadSource(src) {
    try {
      this.setData({ loading: true, error: '' });
      const img = await canvasUtil.loadImage(this.work, src);
      const read = canvasUtil.readImagePixels(this.work, img, 512);
      this.rawPixels = read.pixels;
      this.pixW = read.w;
      this.pixH = read.h;
      const ratio = read.w / Math.max(1, read.h);
      const ideal = ratio >= 1 ? 28 : Math.max(14, Math.round(28 * ratio));
      const width = Math.max(12, Math.min(48, ideal));
      const exactAvailable = Math.max(read.w, read.h) <= 64;
      this.setData({
        loading: false,
        imgW: read.w,
        imgH: read.h,
        pixW: read.w,
        pixH: read.h,
        exactAvailable,
        width,
      });
      this.refreshResult();
    } catch (e) {
      this.setData({ loading: false, error: (e && e.message) || '图片读取失败' });
    }
  },

  onTitleInput(e) {
    this.data.title = e.detail.value;
  },

  onWidthChange(e) {
    this.setData({ width: Number(e.detail.value) });
    this.refreshResult();
  },

  onMaxColorsChange(e) {
    this.setData({ maxColors: Number(e.detail.value) });
    this.refreshResult();
  },

  onWhiteSwitch(e) {
    this.setData({ whiteAsBackground: !!e.detail.value });
    this.refreshResult();
  },

  onPixelSwitch(e) {
    this.setData({ pixelExact: !!e.detail.value });
    this.refreshResult();
  },

  computeResult() {
    if (!this.rawPixels) return null;
    const d = this.data;
    try {
      if (d.pixelExact && Math.max(this.pixW, this.pixH) <= 64) {
        return C.imageToFlatPattern(this.rawPixels, this.pixW, this.pixH, {
          width: this.pixW,
          maxColors: d.maxColors,
          whiteAsBackground: d.whiteAsBackground,
          bgHex: '#F4EBDD',
          minRows: this.pixH,
        });
      }
      return C.imageToFlatPattern(this.rawPixels, this.pixW, this.pixH, {
        width: d.width,
        maxColors: d.maxColors,
        whiteAsBackground: d.whiteAsBackground,
        bgHex: '#F4EBDD',
      });
    } catch (e) {
      return null;
    }
  },

  refreshResult() {
    const result = this.computeResult();
    if (!result) {
      this.result = null;
      this.setData({ resultInfo: '', paletteItems: [], notes: '' });
      return;
    }
    this.result = result;
    const win = windowSize();
    const maxW = Math.max(160, Math.floor(win.width * 0.8));
    const maxH = Math.max(140, Math.floor(win.height * 0.3));
    let cssW;
    let cssH;
    if (result.width >= result.height) {
      cssW = maxW;
      cssH = Math.round((cssW * result.height) / result.width);
      if (cssH > maxH) {
        cssH = maxH;
        cssW = Math.round((cssH * result.width) / result.height);
      }
    } else {
      cssH = maxH;
      cssW = Math.round((cssH * result.width) / result.height);
      if (cssW > maxW) {
        cssW = maxW;
        cssH = Math.round((cssW * result.height) / result.width);
      }
    }
    const paletteItems = result.palette.map((p) => ({
      name: p.name,
      hex: p.hex,
      cells: p.cells,
      style: `background:${p.hex}`,
    }));
    this.setData(
      {
        resultInfo: `${result.width} 针 × ${result.height} 行 · ${result.palette.length} 种颜色 · 共 ${result.stitches} 针`,
        paletteItems,
        notes: result.notes,
        gridCssW: cssW,
        gridCssH: cssH,
      },
      () => wx.nextTick(() => this.drawGrid()),
    );
  },

  drawGrid() {
    const result = this.result;
    if (!result) return;
    wx.createSelectorQuery()
      .in(this)
      .select('#gridCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const info = res && res[0];
        if (!info || !info.node) return;
        const node = info.node;
        const cell = 10;
        node.width = result.width * cell;
        node.height = result.height * cell;
        const ctx = node.getContext('2d');
        ctx.fillStyle = '#FFFDF8';
        ctx.fillRect(0, 0, node.width, node.height);
        for (let y = 0; y < result.height; y++) {
          for (let x = 0; x < result.width; x++) {
            const idx = result.grid[y][x];
            const p = result.palette[idx];
            ctx.fillStyle = p ? p.hex : '#FFFFFF';
            ctx.fillRect(x * cell, y * cell, cell, cell);
          }
        }
        ctx.strokeStyle = 'rgba(36,24,18,0.12)';
        ctx.lineWidth = 1;
        for (let x = 0; x <= result.width; x++) {
          ctx.beginPath();
          ctx.moveTo(x * cell + 0.5, 0);
          ctx.lineTo(x * cell + 0.5, node.height);
          ctx.stroke();
        }
        for (let y = 0; y <= result.height; y++) {
          ctx.beginPath();
          ctx.moveTo(0, y * cell + 0.5);
          ctx.lineTo(node.width, y * cell + 0.5);
          ctx.stroke();
        }
      });
  },

  onBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) wx.navigateBack({ delta: 1 });
    else wx.reLaunch({ url: '/pages/crochet/home/home' });
  },

  onConfirm() {
    if (this.data.busy) return;
    const result = this.result;
    if (!result) {
      wx.showToast({ title: '请先选择图片', icon: 'none' });
      return;
    }
    this.setData({ busy: true });
    try {
      const part = C.createBlankPart(0);
      const doc = {
        title: String(this.data.title || '').trim() || '图片片钩作品',
        colors: result.palette.map((p) => ({ name: p.name, hex: p.hex })),
        parts: [Object.assign({}, part, { name: '织片', text: result.text, flatFrom: 1 })],
        notes: result.notes,
        hook: '3.0mm',
        yarnSpec: '4 股牛奶棉',
      };
      store.setDoc(doc);
      wx.showToast({ title: '已生成片钩图解', icon: 'none', duration: 1500 });
      const pages = getCurrentPages();
      const prev = pages.length >= 2 ? pages[pages.length - 2] : null;
      if (prev && prev.route === 'pages/crochet/workspace/workspace') {
        store.state.pendingOpenEdit = true;
        wx.navigateBack({ delta: 1 });
      } else {
        wx.redirectTo({ url: '/pages/crochet/workspace/workspace' });
      }
    } catch (e) {
      this.setData({ busy: false });
      wx.showModal({ title: '生成失败', content: String((e && e.message) || e), showCancel: false, confirmColor: '#E0632F' });
    }
  },
});
