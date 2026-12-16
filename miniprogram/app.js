const session = require('./utils/session');

App({
  onLaunch() {
    // 预读本地秘钥会话，页面里通过 utils/session 直接读取
    session.getSession();
  },
  onHide() {
    // 把防抖中的存档立即推送到服务端
    session.flushPending();
  },
});
