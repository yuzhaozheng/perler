const session = require('./session');

const HOME = {
  pindou: '/pages/pindou/home/home',
  crochet: '/pages/crochet/home/home',
};

/** 按会话权限进入对应页面（单工作台直接进首页，双工作台进选择页） */
function routeBySession(sess) {
  const apps = session.sessionWorkbenches(sess);
  if (!apps.length) {
    wx.reLaunch({ url: '/pages/gate/gate' });
    return;
  }
  if (apps.length === 1) {
    wx.reLaunch({ url: HOME[apps[0]] });
    return;
  }
  wx.reLaunch({ url: '/pages/chooser/chooser' });
}

function goGate() {
  wx.reLaunch({ url: '/pages/gate/gate' });
}

function goPindouHome() {
  wx.reLaunch({ url: HOME.pindou });
}

function goCrochetHome() {
  wx.reLaunch({ url: HOME.crochet });
}

function goChooser() {
  wx.reLaunch({ url: '/pages/chooser/chooser' });
}

/** 页面对话框快捷封装（避免各页重复写 confirm） */
function confirm(title, content, confirmText) {
  return new Promise((resolve) => {
    wx.showModal({
      title,
      content,
      confirmText: confirmText || '确定',
      confirmColor: '#E0632F',
      success: (res) => resolve(!!res.confirm),
      fail: () => resolve(false),
    });
  });
}

module.exports = { HOME, routeBySession, goGate, goPindouHome, goCrochetHome, goChooser, confirm };
