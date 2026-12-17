// 拼豆画布渲染：编辑视图（Canvas 2D）+ 导出分享图（带坐标/色号/图例，逻辑与 Web 端 export.ts 一致）
const E = require('../lib/engine.js').pindou;

const FONT_STACK = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';
const FONT_NUM = '"DIN Alternate","Bahnschrift","Fredoka","Arial Rounded MT Bold","Arial",sans-serif';

/** 为当前文档生成 1 格 = 1 像素的离屏图案，编辑画布放大绘制时保持锐利 */
function buildPatternImage(doc, palette) {
  let off = null;
  try {
    off = wx.createOffscreenCanvas({ type: '2d', width: doc.cols, height: doc.rows });
  } catch (e) {
    off = null;
  }
  if (!off) return null;
  try {
    const ctx = off.getContext('2d');
    if (ctx.createImageData) {
      const img = ctx.createImageData(doc.cols, doc.rows);
      const data = img.data;
      for (let y = 0; y < doc.rows; y++) {
        for (let x = 0; x < doc.cols; x++) {
          const i = y * doc.cols + x;
          const o = i * 4;
          const c = doc.cells[i];
          if (c < 0) {
            const v = (x + y) % 2 === 0 ? 246 : 239;
            data[o] = v;
            data[o + 1] = v - 5;
            data[o + 2] = v - 13;
            data[o + 3] = 255;
          } else {
            const col = palette.colors[c];
            const rgb = col ? col.rgb : { r: 255, g: 255, b: 255 };
            data[o] = rgb.r;
            data[o + 1] = rgb.g;
            data[o + 2] = rgb.b;
            data[o + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    } else {
      for (let y = 0; y < doc.rows; y++) {
        for (let x = 0; x < doc.cols; x++) {
          const c = doc.cells[y * doc.cols + x];
          if (c < 0) {
            ctx.fillStyle = (x + y) % 2 === 0 ? '#F6F1E8' : '#EFE8DC';
          } else {
            const col = palette.colors[c];
            ctx.fillStyle = col ? col.hex : '#FFFFFF';
          }
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return off;
  } catch (e) {
    return null;
  }
}

/** 统一读取 transform 偏移：兼容 { offsetX, offsetY } 与页面视图 { ox, oy } */
function readOffset(transform) {
  const t = transform || {};
  const ox = typeof t.offsetX === 'number' ? t.offsetX : typeof t.ox === 'number' ? t.ox : 0;
  const oy = typeof t.offsetY === 'number' ? t.offsetY : typeof t.oy === 'number' ? t.oy : 0;
  return { ox, oy };
}

/** 编辑画布绘制。transform: { cell, offsetX, offsetY }（也兼容 { cell, ox, oy }，单位 CSS px） */
function drawEditor(ctx, p) {
  const { width, height, dpr, doc, palette, view, transform, patternCanvas } = p;
  const cell = transform.cell;
  const { ox, oy } = readOffset(transform);
  const W = doc.cols * cell;
  const H = doc.rows * cell;
  const beadMode = view.beadStyle === 'bead' && cell >= 8;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#EEE7DB';
  ctx.fillRect(0, 0, width, height);

  // 纸面与工作板
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(ox, oy, W, H);

  // 可见范围
  const gx0 = Math.max(0, Math.floor(-ox / cell));
  const gx1 = Math.min(doc.cols, Math.ceil((width - ox) / cell));
  const gy0 = Math.max(0, Math.floor(-oy / cell));
  const gy1 = Math.min(doc.rows, Math.ceil((height - oy) / cell));

  if (beadMode) {
    // 圆环豆子样式：只绘制可见区域
    for (let y = gy0; y < gy1; y++) {
      for (let x = gx0; x < gx1; x++) {
        const c = doc.cells[y * doc.cols + x];
        const px = ox + x * cell;
        const py = oy + y * cell;
        if (c < 0) {
          if (((x + y) & 1) === 0) {
            ctx.fillStyle = 'rgba(30,22,16,0.035)';
            ctx.fillRect(px, py, cell, cell);
          }
          continue;
        }
        const col = palette.colors[c];
        if (!col) continue;
        const cx = px + cell / 2;
        const cy = py + cell / 2;
        const r = cell * 0.47;
        const rgb = col.rgb;
        const lum = (rgb.r * 0.299 + rgb.g * 0.587 + rgb.b * 0.114) / 255;
        ctx.fillStyle = 'rgba(30,22,16,0.16)';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col.hex;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lum > 0.45 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.24)';
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (patternCanvas) {
    ctx.imageSmoothingEnabled = false;
    try {
      ctx.drawImage(patternCanvas, 0, 0, doc.cols, doc.rows, ox, oy, W, H);
    } catch (e) {
      drawCellsFallback(ctx, doc, palette, ox, oy, cell);
    }
  } else {
    drawCellsFallback(ctx, doc, palette, ox, oy, cell);
  }

  // 网格线
  if (view.showGrid && cell >= 3.5) {
    const every = Math.max(1, view.gridEvery || 5);
    for (let x = gx0; x <= gx1; x++) {
      const major = x % every === 0;
      ctx.strokeStyle = major ? 'rgba(36,24,18,0.32)' : 'rgba(36,24,18,0.10)';
      ctx.lineWidth = major ? 1.2 : 0.6;
      ctx.beginPath();
      ctx.moveTo(ox + x * cell, oy);
      ctx.lineTo(ox + x * cell, oy + H);
      ctx.stroke();
    }
    for (let y = gy0; y <= gy1; y++) {
      const major = y % every === 0;
      ctx.strokeStyle = major ? 'rgba(36,24,18,0.32)' : 'rgba(36,24,18,0.10)';
      ctx.lineWidth = major ? 1.2 : 0.6;
      ctx.beginPath();
      ctx.moveTo(ox, oy + y * cell);
      ctx.lineTo(ox + W, oy + y * cell);
      ctx.stroke();
    }
  }

  // 色号
  if (view.showCode && cell >= 20) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = gy0; y < gy1; y++) {
      for (let x = gx0; x < gx1; x++) {
        const c = doc.cells[y * doc.cols + x];
        if (c < 0) continue;
        const col = palette.colors[c];
        if (!col) continue;
        const text = col.code;
        const fs = Math.min(cell * 0.42, (cell * 0.92) / Math.max(2, text.length * 0.62));
        ctx.font = `600 ${fs}px ${FONT_NUM}`;
        ctx.fillStyle = E.contrastInk(col.hex);
        ctx.fillText(text, ox + (x + 0.5) * cell, oy + (y + 0.5) * cell + fs * 0.04);
      }
    }
  }

  // 坐标（格子太小时不画，避免重叠）
  if (view.showCoords && cell >= 4.5) {
    const every = Math.max(1, view.gridEvery || 5);
    ctx.fillStyle = '#6B6072';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = Math.min(11, Math.max(8, cell * 0.42));
    ctx.font = `600 ${fs}px ${FONT_NUM}`;
    for (let x = 0; x < doc.cols; x++) {
      const n = x + 1;
      if (!(n === 1 || n % every === 0 || n === doc.cols || n % every === 1)) continue;
      if (ox + (x + 0.5) * cell < -20 || ox + (x + 0.5) * cell > width + 20) continue;
      ctx.fillText(String(n), ox + (x + 0.5) * cell, oy - 9);
    }
    for (let y = 0; y < doc.rows; y++) {
      const n = y + 1;
      if (!(n === 1 || n % every === 0 || n === doc.rows || n % every === 1)) continue;
      if (oy + (y + 0.5) * cell < -20 || oy + (y + 0.5) * cell > height + 20) continue;
      ctx.fillText(String(n), ox - 11, oy + (y + 0.5) * cell);
    }
  }

  // 外框
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox, oy, W, H);
}

/** 叠加层：直线/矩形预览 + 选区框（在 drawEditor 之后调用） */
function drawOverlay(ctx, p) {
  const { dpr, doc, transform, selection, preview } = p;
  const cell = transform.cell;
  const { ox, oy } = readOffset(transform);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (preview && preview.indices && preview.indices.length) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = preview.color;
    for (let k = 0; k < preview.indices.length; k++) {
      const idx = preview.indices[k];
      const x = idx % doc.cols;
      const y = (idx - x) / doc.cols;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    }
    ctx.restore();
  }

  if (selection) {
    const sx = ox + selection.x * cell;
    const sy = oy + selection.y * cell;
    const sw = selection.w * cell;
    const sh = selection.h * cell;
    ctx.save();
    // 选区半透明蒙层
    ctx.fillStyle = 'rgba(224,99,47,0.10)';
    ctx.fillRect(sx, sy, sw, sh);
    // 外描边（白底 + 深色虚线）
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.strokeStyle = '#241812';
    ctx.lineWidth = 1.6;
    if (ctx.setLineDash) ctx.setLineDash([5, 4]);
    ctx.strokeRect(sx, sy, sw, sh);
    if (ctx.setLineDash) ctx.setLineDash([]);
    // 四角手柄
    const hs = 7;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#241812';
    ctx.lineWidth = 1.5;
    const corners = [
      [sx, sy],
      [sx + sw, sy],
      [sx, sy + sh],
      [sx + sw, sy + sh],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
      ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
    }
    ctx.restore();
  }
}

function drawCellsFallback(ctx, doc, palette, ox, oy, cell) {
  for (let y = 0; y < doc.rows; y++) {
    for (let x = 0; x < doc.cols; x++) {
      const c = doc.cells[y * doc.cols + x];
      if (c < 0) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#F6F1E8' : '#EFE8DC';
      } else {
        const col = palette.colors[c];
        ctx.fillStyle = col ? col.hex : '#FFFFFF';
      }
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    }
  }
}

function drawBead(ctx, x, y, size, hex, withHole) {
  const r = size * 0.47;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const rgb = E.hexToRgb(hex);
  const lum = (rgb.r * 0.299 + rgb.g * 0.587 + rgb.b * 0.114) / 255;
  ctx.fillStyle = 'rgba(30,22,16,0.14)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hex;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.93, 0, Math.PI * 2);
  ctx.fill();
  if (withHole) {
    ctx.fillStyle = lum > 0.45 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 计算导出画布尺寸（与 Web 端一致：最长边 4200 px、总像素约 2200 万以内）：返回 { W, H, scale, stats } */
function planSheet(doc, palette, opts) {
  const stats = E.computeStats(doc, palette);
  const { cols, rows } = doc;
  let cell = 36;
  const m = Math.max(cols, rows);
  if (m > 80) cell = 28;
  if (m > 140) cell = 22;
  if (m > 220) cell = 16;
  const pad = 56;
  const coordPad = opts.showCoordinates ? Math.max(22, Math.min(34, cell * 0.9)) : 0;
  const headerH = 112;
  const footerH = opts.includeLegend ? 84 : 44;
  const legendCols = 6;
  const legendItemH = 44;
  const legendGap = 14;
  const legendRows = opts.includeLegend ? Math.ceil(stats.usage.length / legendCols) : 0;
  const legendH = opts.includeLegend ? 46 + legendRows * (legendItemH + legendGap) + 10 : 0;
  let W = Math.max(cols * cell + coordPad * 2 + pad * 2, 760);
  let H = pad + headerH + rows * cell + coordPad * 2 + legendH + footerH + pad;
  const scale = Math.min(1, 4200 / Math.max(W, H), Math.sqrt(22e6 / (W * H)));
  W = Math.round(W * scale);
  H = Math.round(H * scale);
  return { W, H, scale, stats };
}

/**
 * 把分享图渲染到给定 canvas（会设置 canvas.width/height 为导出像素尺寸）。
 * 返回 { width, height }。
 */
function renderSheet(canvas, doc, palette, opts) {
  const plan = planSheet(doc, palette, opts);
  const { W, H, scale, stats } = plan;
  const { cols, rows } = doc;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(scale, scale);

  const uW = W / scale;
  const uH = H / scale;

  // 基础排版参数（与 planSheet 保持一致）
  let cell = 36;
  const mm = Math.max(cols, rows);
  if (mm > 80) cell = 28;
  if (mm > 140) cell = 22;
  if (mm > 220) cell = 16;
  const pad = 56;
  const coordPad = opts.showCoordinates ? Math.max(22, Math.min(34, cell * 0.9)) : 0;
  const headerH = 112;
  const footerH = opts.includeLegend ? 84 : 44;
  const legendCols = 6;
  const legendItemH = 44;
  const legendGap = 14;
  const legendW = cols * cell + coordPad * 2;
  const legendRows = opts.includeLegend ? Math.ceil(stats.usage.length / legendCols) : 0;
  const legendH = opts.includeLegend ? 46 + legendRows * (legendItemH + legendGap) + 10 : 0;

  // 纸面
  if (!opts.transparentBg) {
    ctx.fillStyle = '#FAF6EF';
    ctx.fillRect(0, 0, uW, uH);
    ctx.fillStyle = '#E0632F';
    ctx.fillRect(0, 0, uW, 8);
  }

  const contentW = cols * cell + coordPad * 2;
  const left = Math.max(pad, Math.round((uW - contentW) / 2));
  const gridX = left + coordPad;
  const gridY = pad + headerH + coordPad;

  // 标题区
  ctx.fillStyle = '#241812';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `800 40px ${FONT_STACK}`;
  const title = opts.title || doc.name || '我的拼豆作品';
  ctx.fillText(title, left + 4, pad + 48);
  ctx.font = `500 20px ${FONT_STACK}`;
  ctx.fillStyle = '#7A6A5C';
  const meta = `${cols} × ${rows} 格 · ${stats.totalBeads} 颗 · ${stats.kinds} 色 · ${palette.name}`;
  ctx.fillText(meta, left + 4, pad + 84);
  if (opts.author) {
    ctx.textAlign = 'right';
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillStyle = '#B85A32';
    ctx.fillText(opts.author, uW - left - 4, pad + 84);
  }

  const every = Math.max(1, opts.gridEvery || 5);
  const Wg = cols * cell;
  const Hg = rows * cell;

  // 网格内容
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const c = doc.cells[y * cols + x];
      const px = gridX + x * cell;
      const py = gridY + y * cell;
      if (c < 0) {
        if (((x + y) & 1) === 0) {
          ctx.fillStyle = 'rgba(30,22,16,0.035)';
          ctx.fillRect(px, py, cell, cell);
        }
        continue;
      }
      const col = palette.colors[c];
      if (!col) continue;
      drawBead(ctx, px, py, cell, col.hex, true);
      if (opts.showNumbers && cell >= 16) {
        const text = col.code;
        const fs = Math.min(cell * 0.42, (cell * 0.92) / Math.max(2, text.length * 0.62));
        ctx.font = `600 ${fs}px ${FONT_NUM}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = E.contrastInk(col.hex);
        ctx.fillText(text, px + cell / 2, py + cell / 2 + fs * 0.04);
      }
    }
  }

  // 网格线
  if (opts.showGrid) {
    for (let x = 0; x <= cols; x++) {
      const major = x % every === 0;
      ctx.strokeStyle = major ? 'rgba(36,24,18,0.34)' : 'rgba(36,24,18,0.10)';
      ctx.lineWidth = major ? 1.25 : 0.6;
      ctx.beginPath();
      ctx.moveTo(gridX + x * cell + 0.5, gridY);
      ctx.lineTo(gridX + x * cell + 0.5, gridY + Hg);
      ctx.stroke();
    }
    for (let y = 0; y <= rows; y++) {
      const major = y % every === 0;
      ctx.strokeStyle = major ? 'rgba(36,24,18,0.34)' : 'rgba(36,24,18,0.10)';
      ctx.lineWidth = major ? 1.25 : 0.6;
      ctx.beginPath();
      ctx.moveTo(gridX, gridY + y * cell + 0.5);
      ctx.lineTo(gridX + Wg, gridY + y * cell + 0.5);
      ctx.stroke();
    }
  }

  // 外框
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(gridX, gridY, Wg, Hg);

  // 坐标
  if (opts.showCoordinates) {
    ctx.fillStyle = '#6B6072';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = Math.min(coordPad * 0.52, Math.max(8, cell * 0.36));
    ctx.font = `600 ${fs}px ${FONT_NUM}`;
    for (let x = 0; x < cols; x++) {
      const n = x + 1;
      if (n !== 1 && n % every !== 0 && n !== cols && n % every !== 1) continue;
      ctx.fillText(String(n), gridX + (x + 0.5) * cell, gridY - coordPad * 0.42);
    }
    for (let y = 0; y < rows; y++) {
      const n = y + 1;
      if (n !== 1 && n % every !== 0 && n !== rows && n % every !== 1) continue;
      ctx.fillText(String(n), gridX - coordPad * 0.45, gridY + (y + 0.5) * cell);
    }
  }

  // 图例
  if (opts.includeLegend) {
    const ly = gridY + rows * cell + coordPad + 30;
    ctx.save();
    ctx.fillStyle = '#241812';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText('色号清单', left + 4, ly);
    ctx.fillStyle = '#9A8A7C';
    ctx.font = `500 17px ${FONT_STACK}`;
    ctx.fillText(`共 ${stats.kinds} 色 · ${stats.totalBeads} 颗`, left + 120, ly);

    const itemW = (legendW - 8) / legendCols;
    stats.usage.forEach((u, i) => {
      const cx = left + (i % legendCols) * itemW + 4;
      const cy = ly + 26 + Math.floor(i / legendCols) * (legendItemH + legendGap);
      ctx.fillStyle = u.color.hex;
      ctx.beginPath();
      ctx.arc(cx + 16, cy + 16, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,22,16,0.2)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = E.contrastInk(u.color.hex);
      ctx.font = `700 11px ${FONT_NUM}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = u.color.code.length > 5 ? u.color.code.slice(0, 5) : u.color.code;
      ctx.fillText(label, cx + 16, cy + 16.5);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#241812';
      ctx.font = `700 18px ${FONT_NUM}`;
      ctx.fillText(u.color.code, cx + 40, cy + 10);
      ctx.fillStyle = '#7A6A5C';
      ctx.font = `500 15px ${FONT_STACK}`;
      ctx.fillText(`${u.count} 颗`, cx + 40, cy + 29);
    });
    ctx.restore();
  }

  // 页脚
  ctx.fillStyle = '#B0A498';
  ctx.font = `500 15px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('玉琦 · 拼豆图纸工作台', uW - left, uH - pad * 0.55);

  return { width: W, height: H, scale };
}

module.exports = { buildPatternImage, drawEditor, drawOverlay, planSheet, renderSheet };
