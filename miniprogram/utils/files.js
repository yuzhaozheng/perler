// 把文本内容写成用户目录文件并通过微信「发送文件」分享给好友（不支持时抛错，由页面降级为复制）

function sanitizeName(name) {
  return String(name || 'file').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'file';
}

function shareTextFile(fileName, content) {
  return new Promise((resolve, reject) => {
    if (!wx.shareFileMessage || !wx.getFileSystemManager || !wx.env || !wx.env.USER_DATA_PATH) {
      reject(new Error('unsupported'));
      return;
    }
    const fs = wx.getFileSystemManager();
    const safe = sanitizeName(fileName);
    const filePath = `${wx.env.USER_DATA_PATH}/${Date.now()}-${safe}`;
    fs.writeFile({
      filePath,
      data: content,
      encoding: 'utf8',
      success: () => {
        wx.shareFileMessage({
          filePath,
          fileName: safe,
          success: () => resolve(filePath),
          fail: (e) => {
            const msg = (e && e.errMsg) || '';
            if (/cancel/i.test(msg)) resolve('');
            else reject(new Error(msg || '发送失败'));
          },
        });
      },
      fail: (e) => reject(new Error((e && e.errMsg) || '写入文件失败')),
    });
  });
}

module.exports = { shareTextFile, sanitizeName };
