const config = require('../config');

/**
 * 统一的 wx.request 封装，返回 Promise。
 * 2xx 解析为响应 JSON；其余状态码 reject 并带上服务端的 error 文案。
 */
function request(opts) {
  const { path, method = 'GET', data, key, timeout = config.REQUEST_TIMEOUT } = opts || {};
  const base = String(config.API_BASE || '').replace(/\/+$/, '');
  return new Promise((resolve, reject) => {
    wx.request({
      url: base + path,
      method,
      data,
      timeout,
      header: Object.assign(
        { 'Content-Type': 'application/json', 'X-Client': 'mp' },
        key ? { Authorization: 'Bearer ' + key } : {},
      ),
      success(res) {
        const body = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(body);
          return;
        }
        const err = new Error(body.error || `请求失败（${res.statusCode}）`);
        err.statusCode = res.statusCode;
        err.code = body.code;
        reject(err);
      },
      fail(e) {
        const err = new Error('无法连接权限服务，请检查网络或服务地址配置');
        err.offline = true;
        err.cause = e;
        reject(err);
      },
    });
  });
}

module.exports = { request };
