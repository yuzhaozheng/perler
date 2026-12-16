// 图片像素几何变换：旋转 90° 的倍数 + 水平/垂直镜像（拼豆导入与钩织图片导入共用）

/**
 * 对 RGBA 像素做旋转（顺时针 90° × rot）与镜像。
 * 变换顺序：先旋转，再在旋转后的画面上做水平/垂直镜像（符合所见即所得）。
 * 返回 { data: Uint8ClampedArray, w, h }。
 */
function orientPixels(pixels, w, h, rot, flipH, flipV) {
  const r = ((rot % 4) + 4) % 4;
  const outW = r % 2 === 0 ? w : h;
  const outH = r % 2 === 0 ? h : w;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let rx;
      let ry;
      if (r === 0) {
        rx = x;
        ry = y;
      } else if (r === 1) {
        rx = h - 1 - y;
        ry = x;
      } else if (r === 2) {
        rx = w - 1 - x;
        ry = h - 1 - y;
      } else {
        rx = y;
        ry = w - 1 - x;
      }
      const dx = flipH ? outW - 1 - rx : rx;
      const dy = flipV ? outH - 1 - ry : ry;
      const si = (y * w + x) * 4;
      const di = (dy * outW + dx) * 4;
      out[di] = pixels[si];
      out[di + 1] = pixels[si + 1];
      out[di + 2] = pixels[si + 2];
      out[di + 3] = pixels[si + 3];
    }
  }
  return { data: out, w: outW, h: outH };
}

/** 由原图尺寸与旋转计算朝向后的宽高 */
function orientedSize(w, h, rot) {
  const r = ((rot % 4) + 4) % 4;
  return r % 2 === 0 ? { w, h } : { w: h, h: w };
}

module.exports = { orientPixels, orientedSize };
