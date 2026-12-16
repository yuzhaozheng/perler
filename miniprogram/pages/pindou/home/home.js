const E = require('../../../lib/engine.js').pindou;
const samples = require('../../../utils/pindou-samples');
const store = require('../../../utils/pindou-store');
const session = require('../../../utils/session');
const nav = require('../../../utils/nav');

const BLANK_PRESETS = [29, 50, 64, 100];

Page({
  data: {
    userName: '',
    multiApp: false,
    hasSaved: false,
    savedName: '',
    savedMeta: '',
    syncing: false,
    blankOpen: false,
    presets: BLANK_PRESETS,
    blankSize: 32,
    blankPreset: -1,
    blankPaletteIndex: 0,
    palettes: [],
    blankPaletteLabel: '',
    samples: samples.SAMPLE_META,
    features: [
      { title: '真实色号色板', text: 'MARD 291、Artkal、Hama、Perler、Nabbi 等 7 套色卡，自动匹配最接近的色号。' },
      { title: '人像 & 卡通都顺手', text: '面积平均采样、主导色、抖动、颜色合并、自动抠背景，效果可精细调。' },
      { title: '画布直接改', text: '铅笔、橡皮、油漆桶、取色，旋转镜像、裁剪缩放，随手就改。' },
      { title: '导出就能拼', text: '带坐标与色号的图纸长图保存到相册，色号清单一键复制。' },
    ],
  },

  onLoad() {
    const list = E.listPalettes();
    this.setData({
      palettes: list.map((p) => ({ id: p.id, label: E.paletteLabel(p) })),
      blankPaletteLabel: E.paletteLabel(list[0]),
      blankPaletteIndex: 0,
    });
    store.setToastHandler((text) => this.toast(text));
  },

  onShow() {
    const sess = session.guard();
    if (!sess) return;
    const apps = session.mpWorkbenches(sess);
    if (!apps.length) {
      nav.goGate();
      return;
    }
    if (apps.indexOf('pindou') < 0) {
      nav.routeBySession(sess);
      return;
    }
    store.restore();
    this.refreshSaved();
    this.setData({
      userName: sess.name || '',
      multiApp: apps.length > 1,
    });
    // 与服务端同步（服务端较新时覆盖本地）
    this.setData({ syncing: true });
    store.hydrateFromServer().then((changed) => {
      this.setData({ syncing: false });
      if (changed) {
        this.refreshSaved();
        this.toast('已从云端恢复最新存档');
      }
    });
  },

  refreshSaved() {
    const st = store.state;
    const doc = st.doc;
    this.setData({
      hasSaved: !!st.hasSaved && !!doc,
      savedName: st.savedName || (doc ? doc.name : ''),
      savedMeta: doc ? `${doc.cols} × ${doc.rows} 格` : '',
    });
  },

  toast(text) {
    wx.showToast({ title: String(text).slice(0, 18), icon: 'none', duration: 2200 });
  },

  onLogout() {
    nav.confirm('退出登录', '退出后需要重新输入秘钥才能进入。').then((ok) => {
      if (!ok) return;
      store.persist();
      session.clearSession();
      nav.goGate();
    });
  },

  onSwitch() {
    store.persist();
    nav.goChooser();
  },

  onUpload() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['original', 'compressed'],
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        const name = '我的图片';
        const url = `/pages/pindou/import/import?src=${encodeURIComponent(f.tempFilePath)}&name=${encodeURIComponent(name)}`;
        wx.navigateTo({ url });
      },
      fail: () => {},
    });
  },

  onContinue() {
    if (store.restore()) {
      wx.navigateTo({ url: '/pages/pindou/workspace/workspace' });
    } else {
      this.toast('没有找到上次的存档');
    }
  },

  onOpenBlank() {
    this.setData({ blankOpen: true });
  },

  onCloseBlank() {
    this.setData({ blankOpen: false });
  },

  noop() {},

  onPickPreset(e) {
    const v = Number(e.currentTarget.dataset.v);
    this.setData({ blankSize: v, blankPreset: v });
  },

  onBlankSizeInput(e) {
    const v = parseInt(e.detail.value, 10);
    if (!isNaN(v)) this.setData({ blankSize: v, blankPreset: -1 });
  },

  onPaletteChange(e) {
    const idx = Number(e.detail.value);
    this.setData({ blankPaletteIndex: idx, blankPaletteLabel: this.data.palettes[idx].label });
  },

  onConfirmBlank() {
    const size = Math.max(E.MIN_DIM, Math.min(E.MAX_DIM, Math.round(this.data.blankSize || 32)));
    const pal = this.data.palettes[this.data.blankPaletteIndex];
    store.newBlank(size, size, pal.id);
    this.setData({ blankOpen: false });
    wx.navigateTo({ url: '/pages/pindou/workspace/workspace' });
  },

  onOpenSample(e) {
    if (this.sampleBusy) return;
    const id = e.currentTarget.dataset.id;
    this.sampleBusy = true;
    wx.showLoading({ title: '正在生成示例…', mask: true });
    setTimeout(() => {
      try {
        const sample = samples.createSample(id);
        if (!sample) throw new Error('示例不存在');
        const palette = E.getPalette('mard');
        const opts = Object.assign({}, E.DEFAULT_OPTIONS, sample.tweaks, { cols: sample.cols, rows: sample.rows });
        const res = E.convertImage(sample.source, palette.colors, opts);
        store.applyGenerated({
          cells: res.cells,
          cols: sample.cols,
          rows: sample.rows,
          paletteId: palette.id,
          name: sample.name,
          opts,
          source: { name: sample.name, path: '', image: sample.source },
        });
        wx.hideLoading();
        this.sampleBusy = false;
        wx.navigateTo({ url: '/pages/pindou/workspace/workspace' });
      } catch (err) {
        wx.hideLoading();
        this.sampleBusy = false;
        wx.showModal({ title: '示例生成失败', content: String((err && err.message) || err), showCancel: false, confirmColor: '#E0632F' });
      }
    }, 60);
  },

  onImportProjectFile() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['json'],
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        wx.getFileSystemManager().readFile({
          filePath: f.path,
          encoding: 'utf8',
          success: (r) => {
            let json = null;
            try {
              json = JSON.parse(r.data);
            } catch (e) {
              this.toast('文件不是有效的 JSON');
              return;
            }
            const err = store.loadProjectJson(json);
            if (err) {
              this.toast(err);
              return;
            }
            wx.navigateTo({ url: '/pages/pindou/workspace/workspace' });
          },
          fail: () => this.toast('读取文件失败'),
        });
      },
      fail: () => {},
    });
  },

  onPasteProject() {
    wx.getClipboardData({
      success: (res) => {
        const text = res.data || '';
        let json = null;
        try {
          json = JSON.parse(text);
        } catch (e) {
          this.toast('剪贴板里不是工程 JSON');
          return;
        }
        const err = store.loadProjectJson(json);
        if (err) {
          this.toast(err);
          return;
        }
        wx.navigateTo({ url: '/pages/pindou/workspace/workspace' });
      },
      fail: () => this.toast('无法读取剪贴板'),
    });
  },
});
