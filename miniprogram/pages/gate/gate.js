const session = require('../../utils/session');
const nav = require('../../utils/nav');

Page({
  data: {
    key: '',
    checking: false,
    booting: false,
    error: '',
  },

  onLoad() {
    const saved = session.getSession();
    if (saved && saved.key) {
      if (session.isExpired(saved)) {
        session.clearSession();
        this.setData({
          key: '',
          booting: false,
          error: '当前秘钥已到期：小程序每位用户默认 24 小时使用权限，请联系管理员重新获取秘钥',
        });
        return;
      }
      this.setData({ key: saved.key, booting: true });
      void this.doVerify(saved.key);
    }
  },

  onInput(e) {
    this.setData({ key: e.detail.value, error: '' });
  },

  onSubmit() {
    if (this.data.checking) return;
    const key = String(this.data.key || '').trim();
    if (!key) {
      this.setData({ error: '请输入秘钥' });
      return;
    }
    void this.doVerify(key);
  },

  async doVerify(key) {
    this.setData({ checking: true, error: '' });
    const res = await session.verifyKey(key);
    if (!res.ok) {
      this.setData({ checking: false, booting: false, error: res.error || '验证失败' });
      return;
    }
    const apps = session.mpWorkbenches(res.session);
    if (!apps.length) {
      session.clearSession();
      this.setData({ checking: false, booting: false, error: '这把秘钥暂未开通小程序可用权限（当前小程序仅开放拼豆图纸工作台）' });
      return;
    }
    nav.routeBySession(res.session);
  },

  onRetry() {
    if (this.data.checking) return;
    if (this.data.key) void this.doVerify(String(this.data.key).trim());
  },
});
