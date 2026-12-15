// 图纸导出渲染（Canvas 2D）：分享图、打印图纸（带坐标/色号/色卡图例）、色号清单 CSV
import { contrastInk, hexToRgb, rgbToHsl } from './color';
import { computeStats, type PatternDoc } from './pattern';
import type { Palette, PaletteColor } from './palette';

export interface SheetOptions {
  title: string;
  /** 收藏/作品签名，可留空 */
  author: string;
  showNumbers: boolean;
  showGrid: boolean;
  gridEvery: number;
  showCoordinates: boolean;
  includeLegend: boolean;
  transparentBg: boolean;
  /** 输出倍率（像素/格基准的额外缩放），导出固定为 1 */
  scale: number;
}

export const DEFAULT_SHEET_OPTIONS: SheetOptions = {
  title: '',
  author: '',
  showNumbers: true,
  showGrid: true,
  gridEvery: 5,
  showCoordinates: true,
  includeLegend: true,
  transparentBg: false,
  scale: 1,
};

// 用于导出的字体栈：系统字体足够清晰
const FONT_STACK = '"PingFang SC","Microsoft YaHei","Noto Sans SC","Helvetica Neue",Arial,sans-serif';
const FONT_NUM = '"DIN Alternate","Bahnschrift","Fredoka","Arial Rounded MT Bold","Arial",sans-serif';

export interface DrawCellGridResult {
  /** 实际绘制尺寸（CSS px） */
  w: number;
  h: number;
  cell: number;
}

/** 在画布上绘制“拼豆圆环”样式的单格 */
function drawBead(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, opts: { border: boolean; hole: boolean }) {
  const r = size * 0.47;
  const cx = x + size / 2;
  const cy = y + size / 2;
  if (opts.border) {
    ctx.strokeStyle = 'rgba(30,22,16,0.16)';
    ctx.lineWidth = Math.max(0.5, size * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (opts.hole) {
    const holeR = r * 0.34;
    const rgb = hexToRgb(color);
    const lum = (rgb.r * 0.299 + rgb.g * 0.587 + rgb.b * 0.114) / 255;
    // 孔：比豆子略深（浅色豆）或略亮（深色豆），看起来像有厚度
    ctx.fillStyle = lum > 0.45 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, holeR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color;
  if (!opts.hole) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 环形：用 evenodd 路径，圆孔只做视觉暗示（孔内是半透明叠色而非挖空，便于叠在任意背景上）
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  }
}

/** 屏幕预览用的单格绘制：底色 + 圆环豆子 + 可选色号 */
export interface BeadStyle {
  /** 'bead' 圆环豆子 | 'pixel' 纯像素方块 */
  kind: 'bead' | 'pixel';
  showCode: boolean;
  showGrid: boolean;
  gridEvery: number;
  showCoords: boolean;
  background: string;
}

export function drawBeadGrid(
  ctx: CanvasRenderingContext2D,
  cells: Int32Array,
  cols: number,
  rows: number,
  palette: Palette,
  cell: number,
  originX: number,
  originY: number,
  style: BeadStyle,
  exportScale = 1,
) {
  const W = cols * cell;
  const H = rows * cell;
  // 背景
  if (style.background) {
    ctx.fillStyle = style.background;
    ctx.fillRect(originX, originY, W, H);
  }
  // 空白格：棋盘格淡底
  ctx.save();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const c = cells[y * cols + x];
      const px = originX + x * cell;
      const py = originY + y * cell;
      if (c < 0) {
        if (((x + y) & 1) === 0) {
          ctx.fillStyle = 'rgba(30,22,16,0.035)';
          ctx.fillRect(px, py, cell, cell);
        }
        continue;
      }
      const col = palette.colors[c];
      if (!col) continue;
      if (style.kind === 'pixel') {
        ctx.fillStyle = col.hex;
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
      } else {
        drawBead(ctx, px, py, cell, col.hex, { border: true, hole: true });
      }
      if (style.showCode && cell >= 16) {
        const text = col.code;
        const fs = Math.min(cell * 0.42, (cell * 0.92) / Math.max(2, text.length * 0.62));
        ctx.font = `600 ${fs * exportScale}px ${FONT_NUM}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = contrastInk(col.hex);
        ctx.fillText(text, px + cell / 2, py + cell / 2 + fs * exportScale * 0.04);
      }
    }
  }
  // 网格线
  if (style.showGrid) {
    const every = Math.max(1, style.gridEvery);
    for (let x = 0; x <= cols; x++) {
      const major = x % every === 0;
      ctx.strokeStyle = major ? 'rgba(36,24,18,0.34)' : 'rgba(36,24,18,0.10)';
      ctx.lineWidth = (major ? 1.25 : 0.6) * exportScale;
      ctx.beginPath();
      ctx.moveTo(originX + x * cell + 0.5 * exportScale, originY);
      ctx.lineTo(originX + x * cell + 0.5 * exportScale, originY + H);
      ctx.stroke();
    }
    for (let y = 0; y <= rows; y++) {
      const major = y % every === 0;
      ctx.strokeStyle = major ? 'rgba(36,24,18,0.34)' : 'rgba(36,24,18,0.10)';
      ctx.lineWidth = (major ? 1.25 : 0.6) * exportScale;
      ctx.beginPath();
      ctx.moveTo(originX, originY + y * cell + 0.5 * exportScale);
      ctx.lineTo(originX + W, originY + y * cell + 0.5 * exportScale);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCoords(ctx: CanvasRenderingContext2D, cols: number, rows: number, cell: number, ox: number, oy: number, pad: number, scale: number, every: number) {
  ctx.save();
  ctx.fillStyle = '#6B6072';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fs = Math.min(pad * 0.52, Math.max(8, cell * 0.36));
  ctx.font = `600 ${fs * scale}px ${FONT_NUM}`;
  for (let x = 0; x < cols; x++) {
    const n = x + 1;
    if (n !== 1 && n % every !== 0 && n !== cols && n % every !== 1) continue;
    ctx.fillText(String(n), ox + (x + 0.5) * cell, oy - pad * 0.42);
  }
  for (let y = 0; y < rows; y++) {
    const n = y + 1;
    if (n !== 1 && n % every !== 0 && n !== rows && n % every !== 1) continue;
    ctx.fillText(String(n), ox - pad * 0.45, oy + (y + 0.5) * cell);
  }
  ctx.restore();
}

export interface ExportImageResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

/**
 * 导出“分享图”：暖白纸面 + 标题 + 拼豆网格 + 底部色号图例
 */
export function renderPatternImage(doc: PatternDoc, palette: Palette, opts: SheetOptions, maxDim = 4200): ExportImageResult {
  const { cols, rows } = doc;
  const stats = computeStats(doc, palette);
  // 基础排版参数
  let cell = 36;
  if (Math.max(cols, rows) > 80) cell = 28;
  if (Math.max(cols, rows) > 140) cell = 22;
  if (Math.max(cols, rows) > 220) cell = 16;
  const pad = 56; // 页面左右/上下留白
  const coordPad = opts.showCoordinates ? Math.max(22, Math.min(34, cell * 0.9)) : 0;
  const headerH = 112;
  const footerH = opts.includeLegend ? 84 : 44;
  const legendCols = 6;
  const legendItemH = 44;
  const legendGap = 14;
  const legendW = cols * cell + coordPad * 2;
  const legendRows = opts.includeLegend ? Math.ceil(stats.usage.length / legendCols) : 0;
  const legendH = opts.includeLegend ? 46 + legendRows * (legendItemH + legendGap) + 10 : 0;

  let W = Math.max(cols * cell + coordPad * 2 + pad * 2, 760);
  let H = pad + headerH + rows * cell + coordPad * 2 + legendH + footerH + pad;
  const scale = Math.min(1, maxDim / Math.max(W, H), Math.sqrt(22e6 / (W * H)));
  W = Math.round(W * scale);
  H = Math.round(H * scale);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  // willReadFrequently 让画布走 CPU 后端：一次性导出画布量很大，GPU 路径下 toBlob 偶发导出空白图，CPU 端稳定可靠
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(scale, scale);

  const uW = W / scale;
  const uH = H / scale;

  // 纸面
  if (!opts.transparentBg) {
    ctx.fillStyle = '#FAF6EF';
    ctx.fillRect(0, 0, uW, uH);
    // 顶部暖色细条
    ctx.fillStyle = '#E0632F';
    ctx.fillRect(0, 0, uW, 8);
  }

  const contentW = cols * cell + coordPad * 2;
  const left = Math.max(pad, Math.round((uW - contentW) / 2));
  const gridX = left + coordPad;
  const gridY = pad + headerH + coordPad;

  // 标题区
  ctx.save();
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
  ctx.restore();

  // 网格
  drawBeadGrid(
    ctx,
    doc.cells,
    cols,
    rows,
    palette,
    cell,
    gridX,
    gridY,
    {
      kind: 'bead',
      showCode: opts.showNumbers,
      showGrid: opts.showGrid,
      gridEvery: opts.gridEvery,
      showCoords: opts.showCoordinates,
      background: '',
    },
    1,
  );

  // 网格外框
  ctx.save();
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(gridX, gridY, cols * cell, rows * cell);
  ctx.restore();

  if (opts.showCoordinates) {
    drawCoords(ctx, cols, rows, cell, gridX, gridY, coordPad, 1, Math.max(1, opts.gridEvery));
  }

  // 图例
  if (opts.includeLegend) {
    const ly = gridY + rows * cell + coordPad + 30;
    ctx.save();
    ctx.fillStyle = '#241812';
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText('色号清单', left + 4, ly);
    ctx.fillStyle = '#9A8A7C';
    ctx.font = `500 17px ${FONT_STACK}`;
    ctx.fillText(`共 ${stats.kinds} 色 · ${stats.totalBeads} 颗`, left + 120, ly);

    const itemW = (legendW - 8) / legendCols;
    stats.usage.forEach((u, i) => {
      const cx = left + (i % legendCols) * itemW + 4;
      const cy = ly + 26 + Math.floor(i / legendCols) * (legendItemH + legendGap);
      // 色豆
      ctx.fillStyle = u.color.hex;
      ctx.beginPath();
      ctx.arc(cx + 16, cy + 16, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,22,16,0.2)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = contrastInk(u.color.hex);
      ctx.font = `700 11px ${FONT_NUM}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = u.color.code.length > 5 ? u.color.code.slice(0, 5) : u.color.code;
      ctx.fillText(label, cx + 16, cy + 16.5);
      // 文字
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
  ctx.save();
  ctx.fillStyle = '#B0A498';
  ctx.font = `500 15px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('玉琦 · 拼豆图纸工作台', uW - left, uH - pad * 0.55);
  ctx.restore();

  return { canvas, width: W, height: H };
}

/** 生成下载文件名：玉琦-作品名-宽x高 */
export function exportFileName(doc: PatternDoc, ext: string): string {
  const safe = (doc.name || '拼豆作品').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24) || '拼豆作品';
  return `玉琦-${safe}-${doc.cols}x${doc.rows}.${ext}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality = 0.95): Promise<Blob> {
  // 先同步读回 1 个像素：强制把画布内容刷到可读状态，避免个别浏览器在大画布上 toBlob 拿到空白帧
  try {
    canvas.getContext('2d')?.getImageData(0, 0, 1, 1);
  } catch {
    /* 读取失败不影响后续编码 */
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片编码失败，画布可能过大'))), type, quality);
  });
}

/** CSV 色号清单（带 BOM，Excel 直接打开） */
export function buildCsv(doc: PatternDoc, palette: Palette): string {
  const stats = computeStats(doc, palette);
  const rows = [['色号', '名称', 'HEX', '颗数']];
  for (const u of stats.usage) rows.push([u.color.code, u.color.name, u.color.hex, String(u.count)]);
  rows.push(['合计', '', '', String(stats.totalBeads)]);
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';
}

/** 按色相排序用的辅助：给调色盘列出颜色 */
export function sortColorsByHue(colors: PaletteColor[]): PaletteColor[] {
  const key = (c: PaletteColor) => {
    const { h, s, l } = rgbToHsl(c.rgb.r, c.rgb.g, c.rgb.b);
    if (s < 0.08 || l < 0.06 || l > 0.96) return l * 0.2; // 灰阶靠前
    return 0.2 + (h / 360) * 0.8;
  };
  return colors.slice().sort((a, b) => key(a) - key(b) || a.index - b.index);
}
