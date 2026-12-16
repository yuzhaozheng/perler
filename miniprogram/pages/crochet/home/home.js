const C = require('../../../lib/engine.js').crochet;
const store = require('../../../utils/crochet-store');
const session = require('../../../utils/session');
const nav = require('../../../utils/nav');

const DIFF_CLASS = { 入门: 'entry', 简单: 'easy', 进阶: 'advanced' };
const GLYPHS = { coaster: '◎', ball: '●', duck: '🦆', naibao: '🧸' };

Page({
  data: {
    userName: '',
    multiApp: false,
    samples: [],
    hasSaved: false,
    savedTitle: '',
    syncing: false,
    helpOpen: false,
    features: [
      { title: '文字图解，自动检查', text: '写 R3: (X, V)*6 (18) 自动算出 18 针；括号数字对不上、上一圈针没用完、找不到入针位置，都会立刻标出来。' },
      { title: '立体线圈实时预览', text: '每一圈多少针决定它有多粗，加针减针决定形状——图解改一行，立体毛线跟着变，10 个视角随意看。' },
      { title: '零基础逐针跟练', text: '括号重复自动展开成一针一针的步骤卡：第几圈第几针、插入上一圈哪一针、重复到第几组，全写清楚。' },
      { title: '针法卡 + 检查点', text: '每种针法都有动作分解和常见钩错；每 5 圈弹一次「数一数针数」检查点，钩错了能及时排查。' },
      { title: '图片变片钩图解', text: '上传像素画、卡通头像或图标，自动缩成格子并归并成几种毛线色，生成一行行往返片钩图解，直接跟练。' },
      { title: '多部件缝合摆位', text: '标好部件之间的缝合关系后，立体预览会按缝合位置自动拼成完整作品。' },
    ],
  },

  onLoad() {
    this.setData({
      samples: C.CROCHET_SAMPLES.map((s) => ({
        id: s.id,
        name: s.name,
        difficulty: s.difficulty,
        diffClass: DIFF_CLASS[s.difficulty] || 'entry',
        minutes: s.minutes,
        blurb: s.blurb,
        parts: s.doc.parts.length,
        glyph: GLYPHS[s.id] || '🧶',
      })),
    });
  },

  onShow() {
    const sess = session.guard();
    if (!sess) return;
    const apps = session.mpWorkbenches(sess);
    if (apps.indexOf('crochet') < 0) {
      // 小程序当前默认隐藏钩织工作台：直接回到拼豆工作台（或登录页）
      if (apps.indexOf('pindou') >= 0) nav.goPindouHome();
      else nav.goGate();
      return;
    }
    store.restore();
    this.refreshSaved();
    this.setData({ userName: sess.name || '', multiApp: apps.length > 1 && apps.indexOf('pindou') >= 0 });
    this.setData({ syncing: true });
    store.hydrateFromServer().then((changed) => {
      this.setData({ syncing: false });
      if (changed) {
        this.refreshSaved();
        wx.showToast({ title: '已从云端恢复存档', icon: 'none' });
      }
    });
  },

  refreshSaved() {
    const st = store.state;
    this.setData({
      hasSaved: !!st.hasSaved && !!st.doc,
      savedTitle: st.savedTitle || (st.doc ? st.doc.title : ''),
    });
  },

  toast(text) {
    wx.showToast({ title: String(text).slice(0, 20), icon: 'none', duration: 2000 });
  },

  openWorkspace() {
    wx.navigateTo({ url: '/pages/crochet/workspace/workspace' });
  },

  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后需要重新输入秘钥才能进入。',
      confirmColor: '#E0632F',
      success: (res) => {
        if (!res.confirm) return;
        store.persist();
        session.clearSession();
        nav.goGate();
      },
    });
  },

  onSwitch() {
    store.persist();
    nav.goChooser();
  },

  onCoaster() {
    store.openSample('coaster');
    this.openWorkspace();
  },

  onOpenSample(e) {
    const id = e.currentTarget.dataset.id;
    if (store.openSample(id)) this.openWorkspace();
    else this.toast('示例打开失败');
  },

  onNewBlank() {
    store.newBlank();
    this.openWorkspace();
  },

  onContinue() {
    if (store.restore()) this.openWorkspace();
    else this.toast('没有找到上次的存档');
  },

  onImportProject() {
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
            this.toast('已打开钩织工程');
            this.openWorkspace();
          },
          fail: () => this.toast('读取文件失败'),
        });
      },
      fail: () => {},
    });
  },

  onGoImage() {
    wx.navigateTo({ url: '/pages/crochet/image/image' });
  },

  onToggleHelp() {
    this.setData({ helpOpen: !this.data.helpOpen });
  },
});
