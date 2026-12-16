// Canvas 2D 与图片读取的公共封装（小程序画布节点 API）

function getDpr() {
  try {
    if (wx.getWindowInfo) return wx.getWindowInfo().pixelRatio || 2;
  } catch (e) {
    // ignore
  }
  try {
    return wx.getSystemInfoSync().pixelRatio || 2;
  } catch (e) {
    return 2;
  }
}

/** 在给定 canvas 节点上加载本地图片，返回 image 对象（宽高可直接读取） */
function loadImage(canvasNode, src) {
  return new Promise((resolve, reject) => {
    if (!canvasNode || !canvasNode.createImage) {
      reject(new Error('画布不支持创建图片'));
      return;
    }
    const img = canvasNode.createImage();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败，请换一张试试'));
    img.src = src;
  });
}

/**
 * 把图片缩放到最长边不超过 maxSide 并读出 RGBA 像素。
 * workCanvas 需为页面上的 canvas 2d 节点（可以与显示画布是同一个）。
 */
function readImagePixels(workCanvas, img, maxSide) {
  const limit = maxSide || 768;
  const nw = img.width || 1;
  const nh = img.height || 1;
  const k = Math.min(1, limit / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * k));
  const h = Math.max(1, Math.round(nh * k));
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  return { pixels: data, w, h };
}

/** 把 canvas 节点按 CSS 尺寸 × dpr 初始化像素缓冲，返回 { ctx, width, height, dpr } */
function setupDisplayCanvas(canvasNode, width, height) {
  const dpr = getDpr();
  canvasNode.width = Math.round(width * dpr);
  canvasNode.height = Math.round(height * dpr);
  const ctx = canvasNode.getContext('2d');
  return { ctx, width, height, dpr };
}

/** canvas 节点导出为本地临时 PNG 路径（按画布像素尺寸原样导出） */
function canvasToTempFile(canvasNode) {
  return new Promise((resolve, reject) => {
    wx.canvasToTempFilePath({
      canvas: canvasNode,
      x: 0,
      y: 0,
      width: canvasNode.width,
      height: canvasNode.height,
      destWidth: canvasNode.width,
      destHeight: canvasNode.height,
      fileType: 'png',
      success: (res) => resolve(res.tempFilePath),
      fail: (e) => reject(new Error((e && e.errMsg) || '导出图片失败')),
    });
  });
}

function saveFileToAlbum(filePath) {
  return new Promise((resolve, reject) => {
    wx.saveImageToPhotosAlbum({
      filePath,
      success: () => resolve(),
      fail: (e) => {
        const msg = (e && e.errMsg) || '';
        if (/auth|deny|denied/i.test(msg)) {
          wx.showModal({
            title: '需要相册权限',
            content: '请在设置里允许「保存到相册」，才能把图纸保存到手机相册。',
            confirmText: '去设置',
            confirmColor: '#E0632F',
            success: (r) => {
              if (r.confirm) wx.openSetting({});
            },
          });
        }
        reject(new Error(msg || '保存失败'));
      },
    });
  });
}

module.exports = { getDpr, loadImage, readImagePixels, setupDisplayCanvas, canvasToTempFile, saveFileToAlbum };
