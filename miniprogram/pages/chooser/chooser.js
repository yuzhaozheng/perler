const session = require('../../utils/session');
const nav = require('../../utils/nav');

const CARDS = {
  pindou: {
    key: 'pindou',
    title: '拼豆图纸工作台',
    desc: '上传图片自动配色生成拼豆图纸，画布随手改，导出带色号的图纸长图与清单。',
    tags: ['图片转图纸', '7 套色卡', '画布编辑', '图纸导出'],
  },
  crochet: {
    key: 'crochet',
    title: '毛线钩织工作台',
    desc: '写文字图解实时解析，立体线圈预览、零基础逐针跟练、图片转片钩图解。',
    tags: ['文字图解', '立体预览', '逐针跟练', '图片转图解'],
  },
};

Page({
  data: {
    name: '',
    isAdmin: false,
    items: [],
  },

  onShow() {
    const sess = session.getSession();
    if (!sess) {
      nav.goGate();
      return;
    }
    const apps = session.sessionWorkbenches(sess);
    if (!apps.length) {
      nav.goGate();
      return;
    }
    if (apps.length === 1) {
      nav.routeBySession(sess);
      return;
    }
    this.setData({
      name: sess.name || '',
      isAdmin: sess.role === 'admin',
      items: apps.map((a) => CARDS[a]).filter(Boolean),
    });
  },

  onPick(e) {
    const key = e.currentTarget.dataset.key;
    if (key === 'pindou') nav.goPindouHome();
    else if (key === 'crochet') nav.goCrochetHome();
  },

  onLogout() {
    session.clearSession();
    nav.goGate();
  },
});
