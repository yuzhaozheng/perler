// 权限与存档服务地址：
// - 开发者工具本地调试：默认连接本机 `npm start`（8787 端口）。
//   需在开发者工具「详情 → 本地设置」勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」。
// - 正式发布：改成已备案、已配置到小程序后台「开发管理 → 服务器域名 → request 合法域名」的 HTTPS 地址。
module.exports = {
  API_BASE: 'http://127.0.0.1:8787',
  // 小程序当前只开放拼豆工作台；改为 true 可恢复毛线钩织工作台入口（页面代码已保留）
  ENABLE_CROCHET: false,
  REQUEST_TIMEOUT: 10000,
};
