// 图片 → 拼豆图纸 的核心算法
//  1. 取景（cover 裁切 / contain 留白 / stretch 拉伸）到网格比例
//  2. 逐格采样：清晰模式（线性光面积平均）或卡通模式（主导色）
//  3. 颜色调整：饱和度 / 对比度 / 亮度
//  4. 自动抠背景：边界连通 + 与背景色相近（ΔE2000 容差）或命中吸管纯色
//  5. 映射到拼豆色板（CIEDE2000 最近色）
//  6. 可选抖动 / 颜色合并 / 最小色块清理 / 平滑降噪
import {
  clamp,
  deltaE2000v,
  linearToSrgb,
  rgbToHex,
  rgbToHsl,
  rgbToLab,
  srgbToLinear,
  type RGB,
} from './color';
import { createMatcher, type Matcher, type PaletteColor } from './palette';

export type SampleMode = 'clear' | 'cartoon';
export type FitMode = 'cover' | 'contain' | 'stretch';
export type DitherMode = 'none' | 'fs' | 'atkinson';
export type SmoothMode = 'off' | 'light' | 'strong';

export interface ConvertOptions {
  cols: number;
  rows: number;
  fit: FitMode;
  sampleMode: SampleMode;
  /** 卡通模式主导色占比阈值（0..0.95）：最大颜色桶占比达到它就认为该格是纯色 */
  cartoonDominance: number;
  /** 饱和度 0..200，100 为原始 */
  saturation: number;
  /** 对比度 0..200，100 为原始 */
  contrast: number;
  /** 亮度 -100..100 */
  brightness: number;
  removeBackground: boolean;
  /** 背景色容差（ΔE2000） */
  bgTolerance: number;
  /** 额外要去掉的纯色（吸管取到的颜色） */
  bgColors: string[];
  /** 颜色合并阈值（ΔE2000），0 表示不合并 */
  mergeThreshold: number;
  /** 最多使用多少种颜色，0 表示不限 */
  maxColors: number;
  dither: DitherMode;
  /** 抖动强度 0..1 */
  ditherStrength: number;
  smooth: SmoothMode;
  /** 最小色块（格数），0 表示关闭 */
  minCluster: number;
}

export const DEFAULT_OPTIONS: ConvertOptions = {
  cols: 50,
  rows: 50,
  fit: 'cover',
  sampleMode: 'clear',
  cartoonDominance: 0.55,
  saturation: 100,
  contrast: 100,
  brightness: 0,
  removeBackground: false,
  bgTolerance: 10,
  bgColors: [],
  mergeThreshold: 0,
  maxColors: 0,
  dither: 'none',
  ditherStrength: 0.8,
  smooth: 'off',
  minCluster: 0,
};

export interface SourceImage {
  width: number;
  height: number;
  /** 线性光（0..1），长度 = width * height * 3；透明像素已合成到纸白底上 */
  data: Float32Array;
  /** 线性光原始 RGB（不做透明合成），透明底采样时使用 */
  raw: Float32Array;
  /** 每像素透明度 0..255；整张图完全不透明时为 null */
  alpha: Uint8Array | null;
  /** 半透明/透明像素数量 */
  transparentPixels: number;
  alphaAt(x: number, y: number): number;
  /** 每格的平均不透明度（0..1） */
  alphaCoverage(xs: Float64Array, ys: Float64Array, cols: number, rows: number): Float32Array;
}

export interface ConvertResult {
  cols: number;
  rows: number;
  /** 每格的色板下标；-1 为空白 */
  cells: Int32Array;
  /** 实际用到的色板下标（升序） */
  used: number[];
  total: number;
}

// ---------------------------------------------------------------------------
// 源图准备
// ---------------------------------------------------------------------------

export function buildSourceImage(rgba: Uint8ClampedArray, width: number, height: number): SourceImage {
  const n = width * height;
  const raw = new Float32Array(n * 3);
  const data = new Float32Array(n * 3);
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) lut[i] = srgbToLinear(i);
  let alpha: Uint8Array | null = null;
  let transparentPixels = 0;
  // 透明像素合成到纸白底上（拼豆没有透明，留白就是白色豆子）
  const BG_R = 252;
  const BG_G = 250;
  const BG_B = 245;
  for (let i = 0; i < n; i++) {
    const a8 = rgba[i * 4 + 3];
    const lr = lut[rgba[i * 4]];
    const lg = lut[rgba[i * 4 + 1]];
    const lb = lut[rgba[i * 4 + 2]];
    raw[i * 3] = lr;
    raw[i * 3 + 1] = lg;
    raw[i * 3 + 2] = lb;
    if (a8 === 255) {
      data[i * 3] = lr;
      data[i * 3 + 1] = lg;
      data[i * 3 + 2] = lb;
    } else {
      if (!alpha) alpha = new Uint8Array(n).fill(255);
      alpha[i] = a8;
      transparentPixels++;
      const a = a8 / 255;
      const ir = rgba[i * 4] * a + BG_R * (1 - a);
      const ig = rgba[i * 4 + 1] * a + BG_G * (1 - a);
      const ib = rgba[i * 4 + 2] * a + BG_B * (1 - a);
      data[i * 3] = srgbToLinear(ir);
      data[i * 3 + 1] = srgbToLinear(ig);
      data[i * 3 + 2] = srgbToLinear(ib);
    }
  }
  const alphaArr = alpha;
  return {
    width,
    height,
    data,
    raw,
    alpha: alphaArr,
    transparentPixels,
    alphaAt(x: number, y: number): number {
      if (!alphaArr) return 1;
      if (x < 0 || y < 0 || x >= width || y >= height) return 1;
      return alphaArr[y * width + x] / 255;
    },
    alphaCoverage(xs: Float64Array, ys: Float64Array, cols: number, rows: number): Float32Array {
      const out = new Float32Array(cols * rows);
      for (let j = 0; j < rows; j++) {
        const y0 = clamp(ys[j], 0, height);
        const y1 = clamp(ys[j + 1], 0, height);
        if (y1 - y0 <= 1e-9) continue;
        for (let i = 0; i < cols; i++) {
          const x0 = clamp(xs[i], 0, width);
          const x1 = clamp(xs[i + 1], 0, width);
          if (x1 - x0 <= 1e-9) continue;
          let s = 0;
          let tot = 0;
          for (let yy = Math.floor(y0); yy < y1; yy++) {
            const wy = Math.min(y1, yy + 1) - Math.max(y0, yy);
            if (wy <= 0) continue;
            for (let xx = Math.floor(x0); xx < x1; xx++) {
              const wx = Math.min(x1, xx + 1) - Math.max(x0, xx);
              if (wx <= 0) continue;
              const w = wx * wy;
              s += (alphaArr ? alphaArr[yy * width + xx] / 255 : 1) * w;
              tot += w;
            }
          }
          out[j * cols + i] = tot > 0 ? s / tot : 0;
        }
      }
      return out;
    },
  };
}

/** 取景矩形（源图像素坐标）：把源图按 fit 方式映射到 cols×rows 网格 */
export function computeCrop(sw: number, sh: number, cols: number, rows: number, fit: FitMode) {
  const cellAspect = cols / rows;
  const imgAspect = sw / sh;
  if (fit === 'stretch') return { x0: 0, y0: 0, x1: sw, y1: sh };
  if (fit === 'cover') {
    if (imgAspect > cellAspect) {
      const w = sh * cellAspect;
      const x0 = (sw - w) / 2;
      return { x0, y0: 0, x1: x0 + w, y1: sh };
    }
    const h = sw / cellAspect;
    const y0 = (sh - h) / 2;
    return { x0: 0, y0, x1: sw, y1: y0 + h };
  }
  // contain：图片完整放进网格，多出的方向留白
  if (imgAspect > cellAspect) {
    const h = sw / cellAspect;
    const y0 = (sh - h) / 2;
    return { x0: 0, y0, x1: sw, y1: y0 + h };
  }
  const w = sh * cellAspect;
  const x0 = (sw - w) / 2;
  return { x0, y0: 0, x1: x0 + w, y1: sh };
}

/** 每格的源图矩形边界（浮点） */
function cellEdges(sw: number, sh: number, cols: number, rows: number, fit: FitMode) {
  const xs = new Float64Array(cols + 1);
  const ys = new Float64Array(rows + 1);
  const crop = computeCrop(sw, sh, cols, rows, fit);
  for (let i = 0; i <= cols; i++) xs[i] = crop.x0 + ((crop.x1 - crop.x0) * i) / cols;
  for (let j = 0; j <= rows; j++) ys[j] = crop.y0 + ((crop.y1 - crop.y0) * j) / rows;
  return { xs, ys };
}

/** contain 模式下落在图外的格子（留白） */
function outsideMask(xs: Float64Array, ys: Float64Array, cols: number, rows: number, W: number, H: number): Uint8Array | null {
  const mask = new Uint8Array(cols * rows);
  let any = false;
  for (let y = 0; y < rows; y++) {
    const cy = (ys[y] + ys[y + 1]) / 2;
    for (let x = 0; x < cols; x++) {
      const cx = (xs[x] + xs[x + 1]) / 2;
      if (cx < 0 || cy < 0 || cx > W || cy > H) {
        mask[y * cols + x] = 1;
        any = true;
      }
    }
  }
  return any ? mask : null;
}

// ---------------------------------------------------------------------------
// 线性光空间重采样
// ---------------------------------------------------------------------------

/** 按每格精确边界做面积平均（线性光）：缩小照片时最忠实、无混叠 */
function resampleArea(img: SourceImage, xs: Float64Array, ys: Float64Array): Float32Array {
  const cols = xs.length - 1;
  const rows = ys.length - 1;
  const out = new Float32Array(cols * rows * 3);
  const W = img.width;
  const H = img.height;
  const d = img.data;
  for (let j = 0; j < rows; j++) {
    const y0 = clamp(ys[j], 0, H);
    const y1 = clamp(ys[j + 1], 0, H);
    if (y1 - y0 <= 1e-9) continue;
    for (let i = 0; i < cols; i++) {
      const x0 = clamp(xs[i], 0, W);
      const x1 = clamp(xs[i + 1], 0, W);
      if (x1 - x0 <= 1e-9) continue;
      const o = (j * cols + i) * 3;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let total = 0;
      for (let iy = Math.floor(y0); iy < y1; iy++) {
        const wy = Math.min(y1, iy + 1) - Math.max(y0, iy);
        if (wy <= 0) continue;
        const row = iy * W;
        for (let ix = Math.floor(x0); ix < x1; ix++) {
          const wx = Math.min(x1, ix + 1) - Math.max(x0, ix);
          if (wx <= 0) continue;
          const w = wx * wy;
          const p = (row + ix) * 3;
          sr += d[p] * w;
          sg += d[p + 1] * w;
          sb += d[p + 2] * w;
          total += w;
        }
      }
      if (total > 0) {
        out[o] = sr / total;
        out[o + 1] = sg / total;
        out[o + 2] = sb / total;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 主导色采样（卡通模式）：在每格覆盖的源像素里找占比最高的颜色
// ---------------------------------------------------------------------------

interface Bucket {
  count: number;
  sr: number;
  sg: number;
  sb: number;
}

function dominantCell(
  img: SourceImage,
  rx0: number,
  ry0: number,
  rx1: number,
  ry1: number,
  maxSamples: number,
  binBits: number,
  dominance: number,
): RGB {
  const W = img.width;
  const H = img.height;
  const d = img.data;
  const bw = rx1 - rx0;
  const bh = ry1 - ry0;
  const area = Math.max(1, bw * bh);
  const step = Math.max(1, Math.sqrt(area / maxSamples));
  const shift = 8 - binBits;
  const buckets = new Map<number, Bucket>();
  let total = 0;
  const keyOf = (r: number, g: number, b: number) => {
    const R = Math.round(r * 255);
    const G = Math.round(g * 255);
    const B = Math.round(b * 255);
    return ((R >> shift) << (2 * binBits)) | ((G >> shift) << binBits) | (B >> shift);
  };
  const add = (key: number, r: number, g: number, b: number) => {
    let bk = buckets.get(key);
    if (!bk) {
      bk = { count: 0, sr: 0, sg: 0, sb: 0 };
      buckets.set(key, bk);
    }
    bk.count += 1;
    bk.sr += r;
    bk.sg += g;
    bk.sb += b;
    total += 1;
  };

  if (step <= 1.01) {
    // 细线、小字等小区域：逐像素精确统计（带格内覆盖权重）
    const ix0 = clamp(Math.floor(rx0), 0, W - 1);
    const ix1 = clamp(Math.ceil(rx1) - 1, 0, W - 1);
    const iy0 = clamp(Math.floor(ry0), 0, H - 1);
    const iy1 = clamp(Math.ceil(ry1) - 1, 0, H - 1);
    for (let y = iy0; y <= iy1; y++) {
      for (let x = ix0; x <= ix1; x++) {
        const wx = Math.min(x + 1, rx1) - Math.max(x, rx0);
        const wy = Math.min(y + 1, ry1) - Math.max(y, ry0);
        if (wx <= 0 || wy <= 0) continue;
        const p = (y * W + x) * 3;
        add(keyOf(d[p], d[p + 1], d[p + 2]), d[p], d[p + 1], d[p + 2]);
      }
    }
  } else {
    const nx = Math.max(1, Math.floor(bw / step));
    const ny = Math.max(1, Math.floor(bh / step));
    for (let j = 0; j < ny; j++) {
      const y = clamp(Math.floor(ry0 + (j + 0.5) * (bh / ny)), 0, H - 1);
      for (let i = 0; i < nx; i++) {
        const x = clamp(Math.floor(rx0 + (i + 0.5) * (bw / nx)), 0, W - 1);
        const p = (y * W + x) * 3;
        add(keyOf(d[p], d[p + 1], d[p + 2]), d[p], d[p + 1], d[p + 2]);
      }
    }
  }

  if (total === 0 || buckets.size === 0) return { r: 1, g: 1, b: 1 };

  let top: Bucket | null = null;
  for (const bk of buckets.values()) if (!top || bk.count > top.count) top = bk;
  const best = top!;
  if (best.count / total >= dominance || buckets.size === 1) {
    return { r: best.sr / best.count, g: best.sg / best.count, b: best.sb / best.count };
  }

  // 主导色不绝对占优：把与主导色感知接近的桶并进来一起平均（平滑渐变、抗锯齿边）
  const tr = best.sr / best.count;
  const tg = best.sg / best.count;
  const tb = best.sb / best.count;
  const tLab = rgbToLab(linearToSrgb(tr), linearToSrgb(tg), linearToSrgb(tb));
  const tol = 14;
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let cnt = 0;
  for (const bk of buckets.values()) {
    const br = bk.sr / bk.count;
    const bg = bk.sg / bk.count;
    const bb = bk.sb / bk.count;
    const lab = rgbToLab(linearToSrgb(br), linearToSrgb(bg), linearToSrgb(bb));
    if (deltaE2000v(tLab.L, tLab.a, tLab.b, lab.L, lab.a, lab.b) <= tol) {
      sr += bk.sr;
      sg += bk.sg;
      sb += bk.sb;
      cnt += bk.count;
    }
  }
  return cnt > 0 ? { r: sr / cnt, g: sg / cnt, b: sb / cnt } : { r: tr, g: tg, b: tb };
}

// ---------------------------------------------------------------------------
// 颜色调整（sRGB 空间，与常见修图软件一致）
// ---------------------------------------------------------------------------

export function adjustColor(r: number, g: number, b: number, saturation: number, contrast: number, brightness: number): RGB {
  let rr = r;
  let gg = g;
  let bb = b;
  if (saturation !== 100) {
    const hsl = rgbToHsl(rr, gg, bb);
    const s = Math.min(1, (hsl.s * saturation) / 100);
    const l = hsl.l;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = hsl.h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r1 = 0;
    let g1 = 0;
    let b1 = 0;
    if (hp < 1) [r1, g1, b1] = [c, x, 0];
    else if (hp < 2) [r1, g1, b1] = [x, c, 0];
    else if (hp < 3) [r1, g1, b1] = [0, c, x];
    else if (hp < 4) [r1, g1, b1] = [0, x, c];
    else if (hp < 5) [r1, g1, b1] = [x, 0, c];
    else [r1, g1, b1] = [c, 0, x];
    const m = l - c / 2;
    rr = (r1 + m) * 255;
    gg = (g1 + m) * 255;
    bb = (b1 + m) * 255;
  }
  if (contrast !== 100) {
    const k = contrast / 100;
    rr = (rr - 128) * k + 128;
    gg = (gg - 128) * k + 128;
    bb = (bb - 128) * k + 128;
  }
  if (brightness !== 0) {
    const off = (brightness / 100) * 255 * 0.6;
    rr += off;
    gg += off;
    bb += off;
  }
  return { r: clamp(rr, 0, 255), g: clamp(gg, 0, 255), b: clamp(bb, 0, 255) };
}

// ---------------------------------------------------------------------------
// 背景移除：从画布边界出发，把与边界主色（或指定纯色）相近的连通区域标为背景
// ---------------------------------------------------------------------------

export function detectBackground(
  cellRgb: (RGB | null)[],
  cols: number,
  rows: number,
  tolerance: number,
  extraColors: string[],
): { mask: Uint8Array; bgHex: string | null } {
  const n = cols * rows;
  const mask = new Uint8Array(n); // 1 = 背景
  const labs: ({ L: number; a: number; b: number } | null)[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const c = cellRgb[i];
    labs[i] = c ? rgbToLab(c.r, c.g, c.b) : null;
  }

  // 统计四条边上的颜色桶，出现最多的就是背景色
  const edgeIdx: number[] = [];
  for (let x = 0; x < cols; x++) {
    edgeIdx.push(x);
    if (rows > 1) edgeIdx.push((rows - 1) * cols + x);
  }
  for (let y = 1; y < rows - 1; y++) {
    edgeIdx.push(y * cols);
    if (cols > 1) edgeIdx.push(y * cols + cols - 1);
  }
  const bins = new Map<number, { count: number; L: number; a: number; b: number; r: number; g: number; bl: number }>();
  for (const idx of edgeIdx) {
    const c = cellRgb[idx];
    const lab = labs[idx];
    if (!c || !lab) continue;
    const key = ((c.r >> 4) << 8) | ((c.g >> 4) << 4) | (c.b >> 4);
    let e = bins.get(key);
    if (!e) {
      e = { count: 0, L: 0, a: 0, b: 0, r: 0, g: 0, bl: 0 };
      bins.set(key, e);
    }
    e.count++;
    e.L += lab.L;
    e.a += lab.a;
    e.b += lab.b;
    e.r += c.r;
    e.g += c.g;
    e.bl += c.b;
  }
  let top: (typeof bins extends Map<number, infer V> ? V : never) | null = null;
  for (const e of bins.values()) if (!top || e.count > top.count) top = e;
  if (!top) return { mask, bgHex: null };
  const bg = {
    L: top.L / top.count,
    a: top.a / top.count,
    b: top.b / top.count,
    hex: rgbToHex(top.r / top.count, top.g / top.count, top.bl / top.count),
  };

  // 额外指定的纯色（吸管）：同样视为背景
  const EXTRA_TOL = 4;
  const extras = extraColors
    .filter((h) => /^#[0-9a-fA-F]{6}$/.test(h))
    .map((h) => rgbToLab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)));

  const tol = Math.max(0.5, tolerance);
  const isBgLike = (i: number): boolean => {
    const lab = labs[i];
    if (!lab) return true;
    if (deltaE2000v(bg.L, bg.a, bg.b, lab.L, lab.a, lab.b) <= tol) return true;
    for (const ex of extras) {
      if (deltaE2000v(ex.L, ex.a, ex.b, lab.L, lab.a, lab.b) <= EXTRA_TOL) return true;
    }
    return false;
  };

  // BFS：种子 = 四条边上的背景候选 + 所有命中吸管纯色的格子
  const queue: number[] = [];
  const seed = (i: number) => {
    if (!mask[i] && isBgLike(i)) {
      mask[i] = 1;
      queue.push(i);
    }
  };
  for (let x = 0; x < cols; x++) {
    seed(x);
    if (rows > 1) seed((rows - 1) * cols + x);
  }
  for (let y = 1; y < rows - 1; y++) {
    seed(y * cols);
    if (cols > 1) seed(y * cols + cols - 1);
  }
  for (let i = 0; i < n; i++) {
    const lab = labs[i];
    if (!lab || mask[i]) continue;
    for (const ex of extras) {
      if (deltaE2000v(ex.L, ex.a, ex.b, lab.L, lab.a, lab.b) <= EXTRA_TOL) {
        mask[i] = 1;
        queue.push(i);
        break;
      }
    }
  }
  let head = 0;
  while (head < queue.length) {
    const i = queue[head++];
    const x = i % cols;
    const y = (i / cols) | 0;
    if (x > 0) seed(i - 1);
    if (x < cols - 1) seed(i + 1);
    if (y > 0) seed(i - cols);
    if (y < rows - 1) seed(i + cols);
  }
  return { mask, bgHex: bg.hex };
}

// ---------------------------------------------------------------------------
// 颜色合并：把一组候选色按 ΔE 从小到大贪心合并，直到没有小于阈值的色对
// （受 maxColors 限制时继续合并，直到颜色数达标）
// ---------------------------------------------------------------------------

export function mergeColors(
  colors: PaletteColor[],
  usedIdx: number[],
  threshold: number,
  maxColors: number,
): { map: Map<number, number> } {
  const map = new Map<number, number>();
  const alive = new Set(usedIdx);
  for (const i of usedIdx) map.set(i, i);
  if (alive.size <= 1) return { map };
  const dE = (i: number, j: number) => {
    const A = colors[i].lab;
    const B = colors[j].lab;
    return deltaE2000v(A.L, A.a, A.b, B.L, B.a, B.b);
  };

  // 颜色数量不大（一般 < 300），每轮 O(n²) 重算即可
  while (alive.size > 1) {
    const list = [...alive];
    let bestD = Infinity;
    let bestA = -1;
    let bestB = -1;
    for (let x = 0; x < list.length; x++) {
      for (let y = x + 1; y < list.length; y++) {
        const d = dE(list[x], list[y]);
        if (d < bestD) {
          bestD = d;
          bestA = list[x];
          bestB = list[y];
        }
      }
    }
    if (bestA < 0) break;
    const overLimit = maxColors > 0 && alive.size > maxColors;
    if (!overLimit && bestD > threshold) break;
    // 把下标较大的合并进较小的，保留色号稳定
    const keep = Math.min(bestA, bestB);
    const drop = Math.max(bestA, bestB);
    alive.delete(drop);
    for (const [k, v] of map) if (v === drop) map.set(k, keep);
  }
  return { map };
}

// ---------------------------------------------------------------------------
// 最小色块清理：把面积小于 minCluster 的同色连通块并入相邻最多的颜色
// ---------------------------------------------------------------------------

export function removeTinyClusters(cells: Int32Array, cols: number, rows: number, minCluster: number): Int32Array {
  if (minCluster <= 1) return cells;
  const out = cells.slice();
  const n = cols * rows;
  const seen = new Uint8Array(n);
  const stack: number[] = [];
  const comp: number[] = [];
  for (let pass = 0; pass < 2; pass++) {
    seen.fill(0);
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      const color = out[s];
      if (color < 0) {
        seen[s] = 1;
        continue;
      }
      comp.length = 0;
      stack.length = 0;
      stack.push(s);
      seen[s] = 1;
      while (stack.length) {
        const i = stack.pop()!;
        comp.push(i);
        const x = i % cols;
        const y = (i / cols) | 0;
        if (x > 0 && !seen[i - 1] && out[i - 1] === color) {
          seen[i - 1] = 1;
          stack.push(i - 1);
        }
        if (x < cols - 1 && !seen[i + 1] && out[i + 1] === color) {
          seen[i + 1] = 1;
          stack.push(i + 1);
        }
        if (y > 0 && !seen[i - cols] && out[i - cols] === color) {
          seen[i - cols] = 1;
          stack.push(i - cols);
        }
        if (y < rows - 1 && !seen[i + cols] && out[i + cols] === color) {
          seen[i + cols] = 1;
          stack.push(i + cols);
        }
      }
      if (comp.length >= minCluster) continue;
      const votes = new Map<number, number>();
      for (const i of comp) {
        const x = i % cols;
        const y = (i / cols) | 0;
        const nb = [x > 0 ? i - 1 : -1, x < cols - 1 ? i + 1 : -1, y > 0 ? i - cols : -1, y < rows - 1 ? i + cols : -1];
        for (const j of nb) {
          if (j < 0) continue;
          const c = out[j];
          if (c < 0 || c === color) continue;
          votes.set(c, (votes.get(c) ?? 0) + 1);
        }
      }
      let bestC = -1;
      let bestV = 0;
      for (const [c, v] of votes) {
        if (v > bestV) {
          bestV = v;
          bestC = c;
        }
      }
      if (bestC >= 0) for (const i of comp) out[i] = bestC;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 平滑降噪：把孤立的噪点格同化为邻域主色
// ---------------------------------------------------------------------------

export function smoothCells(cells: Int32Array, cols: number, rows: number, mode: SmoothMode): Int32Array {
  if (mode === 'off') return cells;
  let cur = cells.slice();
  const passes = mode === 'light' ? 1 : 2;
  const radius = mode === 'light' ? 1 : 2;
  for (let p = 0; p < passes; p++) {
    const next = cur.slice();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const c = cur[i];
        if (c < 0) continue;
        const counts = new Map<number, number>();
        let total = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= rows) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= cols) continue;
            if (dx === 0 && dy === 0) continue;
            const cc = cur[yy * cols + xx];
            if (cc < 0) continue;
            counts.set(cc, (counts.get(cc) ?? 0) + 1);
            total++;
          }
        }
        if (total === 0) continue;
        const own = counts.get(c) ?? 0;
        let domC = -1;
        let domV = 0;
        for (const [cc, v] of counts) {
          if (cc !== c && v > domV) {
            domV = v;
            domC = cc;
          }
        }
        if (domC < 0) continue;
        if (own === 0) {
          next[i] = domC;
          continue;
        }
        const need = radius === 1 ? 0.62 : 0.5;
        if (domV / total >= need && domV > own * 2) next[i] = domC;
      }
    }
    cur = next;
  }
  return cur;
}

// ---------------------------------------------------------------------------
// 抖动：在 sRGB 空间对工作色做误差扩散（Floyd–Steinberg / Atkinson），再映射到色板
// ---------------------------------------------------------------------------

function ditherCells(
  workRgb: (RGB | null)[],
  cols: number,
  rows: number,
  opts: ConvertOptions,
  matcher: Matcher,
  out: Int32Array,
): void {
  const n = cols * rows;
  const buf = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = workRgb[i];
    if (c) {
      buf[i * 3] = c.r;
      buf[i * 3 + 1] = c.g;
      buf[i * 3 + 2] = c.b;
    }
  }
  const strength = clamp(opts.ditherStrength, 0, 1);
  const atkinson = opts.dither === 'atkinson';
  const kernel: [number, number, number][] = atkinson
    ? [
        [1, 0, 1 / 8],
        [2, 0, 1 / 8],
        [-1, 1, 1 / 8],
        [0, 1, 1 / 8],
        [1, 1, 1 / 8],
        [0, 2, 1 / 8],
      ]
    : [
        [1, 0, 7 / 16],
        [-1, 1, 3 / 16],
        [0, 1, 5 / 16],
        [1, 1, 1 / 16],
      ];

  // 在感知均匀的 Lab 空间做误差扩散：色差（ΔE）才与肉眼感受一致
  const sL = new Float32Array(n);
  const sA = new Float32Array(n);
  const sB = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!workRgb[i]) continue;
    const o = i * 3;
    const lab = rgbToLab(clamp(buf[o], 0, 255), clamp(buf[o + 1], 0, 255), clamp(buf[o + 2], 0, 255));
    sL[i] = lab.L;
    sA[i] = lab.a;
    sB[i] = lab.b;
  }

  for (let y = 0; y < rows; y++) {
    const ltr = y % 2 === 0;
    const ys = ltr ? 0 : cols - 1;
    const ye = ltr ? cols - 1 : 0;
    const ystep = ltr ? 1 : -1;
    for (let x = ys; x !== ye + ystep; x += ystep) {
      const i = y * cols + x;
      if (!workRgb[i]) {
        out[i] = -1;
        continue;
      }
      const L = sL[i];
      const A = sA[i];
      const B = sB[i];
      const idx = matcher.nearest(L, A, B);
      out[i] = idx;
      const pick = matcher.colors[idx];
      if (!pick) continue;
      const eL = (L - pick.lab.L) * strength;
      const eA = (A - pick.lab.a) * strength;
      const eB = (B - pick.lab.b) * strength;
      // 误差给“接下来要处理的格子”：同行前方 + 下一行（蛇形方向）
      for (const [dx, dy, w] of kernel) {
        const nx = x + dx * ystep;
        const ny = y + dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const j = ny * cols + nx;
        if (!workRgb[j]) continue;
        sL[j] += eL * w;
        sA[j] += eA * w;
        sB[j] += eB * w;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 主转换流程
// ---------------------------------------------------------------------------

export function convertImage(img: SourceImage, paletteColors: PaletteColor[], opts: ConvertOptions): ConvertResult {
  const cols = Math.max(1, Math.round(opts.cols));
  const rows = Math.max(1, Math.round(opts.rows));
  const n = cols * rows;
  const matcher: Matcher = createMatcher(paletteColors);

  // 1) 采样 → 每格的线性光颜色
  const { xs, ys } = cellEdges(img.width, img.height, cols, rows, opts.fit);
  const outside = opts.fit === 'contain' ? outsideMask(xs, ys, cols, rows, img.width, img.height) : null;

  // 透明底图：取景范围的四角本来就是透明的，且没有任何指定背景色 → 直接按透明通道留空
  const cornerTransparent =
    img.transparentPixels > 0 &&
    opts.bgColors.length === 0 &&
    (img.alphaAt(Math.floor((xs[0] + xs[cols]) / 2), Math.floor((ys[0] + ys[rows]) / 2)) < 0.5 || img.alphaAt(Math.floor(xs[0] + 1), Math.floor(ys[0] + 1)) < 0.5);

  let cellLin: Float32Array;
  let cellEmpty: Uint8Array | null = outside ? outside.slice() : null;

  if (opts.sampleMode === 'cartoon') {
    cellLin = new Float32Array(n * 3);
    const spanArea = ((xs[cols] - xs[0]) * (ys[rows] - ys[0])) / n;
    const maxSamples = Math.round(clamp(64 * Math.max(1, 1 / Math.max(spanArea, 1e-6)), 64, 1024));
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (cellEmpty && cellEmpty[i]) continue;
        const cx0 = Math.max(xs[x], 0);
        const cy0 = Math.max(ys[y], 0);
        const cx1 = Math.min(xs[x + 1], img.width);
        const cy1 = Math.min(ys[y + 1], img.height);
        if (cx1 - cx0 <= 1e-9 || cy1 - cy0 <= 1e-9) continue;
        const rgb = dominantCell(img, cx0, cy0, cx1, cy1, maxSamples, 4, opts.cartoonDominance);
        const o = i * 3;
        cellLin[o] = rgb.r;
        cellLin[o + 1] = rgb.g;
        cellLin[o + 2] = rgb.b;
      }
    }
  } else if (cornerTransparent && img.alphaCoverage) {
    // 清晰模式 + 透明底：先按网格块统计透明占比，再只对不透明部分着色
    cellLin = new Float32Array(n * 3);
    if (!cellEmpty) cellEmpty = new Uint8Array(n);
    const cov = img.alphaCoverage(xs, ys, cols, rows); // 每格透明权重 0..1
    const W = img.width;
    const H = img.height;
    for (let y = 0; y < rows; y++) {
      const y0 = clamp(ys[y], 0, H);
      const y1 = clamp(ys[y + 1], 0, H);
      if (y1 - y0 <= 1e-9) continue;
      for (let x = 0; x < cols; x++) {
        const x0 = clamp(xs[x], 0, W);
        const x1 = clamp(xs[x + 1], 0, W);
        if (x1 - x0 <= 1e-9) continue;
        const i = y * cols + x;
        if (cov[i] <= 1e-9) {
          cellEmpty[i] = 1;
          continue;
        }
        let sr = 0, sg = 0, sb = 0, sw = 0;
        for (let iy = Math.floor(y0); iy < y1; iy++) {
          const wy = Math.min(y1, iy + 1) - Math.max(y0, iy);
          if (wy <= 0) continue;
          for (let ix = Math.floor(x0); ix < x1; ix++) {
            const wx = Math.min(x1, ix + 1) - Math.max(x0, ix);
            if (wx <= 0) continue;
            const a = img.alphaAt(ix, iy);
            if (a <= 0.02) continue;
            const w = wx * wy * a;
            const p = (iy * W + ix) * 3;
            sr += img.raw[p] * w;
            sg += img.raw[p + 1] * w;
            sb += img.raw[p + 2] * w;
            sw += w;
          }
        }
        if (sw > 0) {
          cellLin[i * 3] = sr / sw;
          cellLin[i * 3 + 1] = sg / sw;
          cellLin[i * 3 + 2] = sb / sw;
        } else {
          cellEmpty[i] = 1;
        }
      }
    }
  } else {
    // 清晰模式：按每格精确边界做面积平均（线性光）。缩小照片时最忠实、无混叠；
    // 放大像素画/线稿时每格只覆盖 1~2 个源像素，得到的就是原像素色，边缘干净。
    cellLin = resampleArea(img, xs, ys);
  }

  // 2) 转回 sRGB 并做颜色调整 → 工作色
  const work: (RGB | null)[] = new Array(n);
  const adjust = opts.saturation !== 100 || opts.contrast !== 100 || opts.brightness !== 0;
  for (let i = 0; i < n; i++) {
    if (cellEmpty && cellEmpty[i]) {
      work[i] = null;
      continue;
    }
    const o = i * 3;
    const r = linearToSrgb(cellLin[o]);
    const g = linearToSrgb(cellLin[o + 1]);
    const b = linearToSrgb(cellLin[o + 2]);
    work[i] = adjust ? adjustColor(r, g, b, opts.saturation, opts.contrast, opts.brightness) : { r, g, b };
  }

  // 3) 背景移除（在调整后的工作色上进行）；透明底图已经按透明通道留空，不再做边界色检测
  if (opts.removeBackground && !cornerTransparent) {
    const { mask } = detectBackground(work, cols, rows, opts.bgTolerance, opts.bgColors);
    for (let i = 0; i < n; i++) if (mask[i]) work[i] = null;
  }

  // 4) 映射到色板（先全色板匹配，再按阈值/数量上限合并颜色）
  const mappedAll = new Int32Array(n);
  const usedAll = new Set<number>();
  for (let i = 0; i < n; i++) {
    const c = work[i];
    if (!c) {
      mappedAll[i] = -1;
      continue;
    }
    const idx = matcher.nearestRgb(c.r, c.g, c.b);
    mappedAll[i] = idx;
    usedAll.add(idx);
  }

  const map = new Map<number, number>();
  for (const i of usedAll) map.set(i, i);
  if (opts.mergeThreshold > 0 || opts.maxColors > 0) {
    const { map: mergedMap } = mergeColors(paletteColors, [...usedAll], opts.mergeThreshold, opts.maxColors);
    for (const [k, v] of mergedMap) map.set(k, v);
  }

  let cells: Int32Array;
  if (opts.dither !== 'none' && opts.ditherStrength > 0) {
    // 抖动模式：先算出“允许使用的色板集合”（合并后的代表色），再在该集合内做误差扩散
    const allowed: PaletteColor[] = [];
    const repToAllowed = new Map<number, number>();
    for (const [orig, rep] of map) {
      if (orig === rep) {
        repToAllowed.set(rep, allowed.length);
        allowed.push(paletteColors[rep]);
      }
    }
    const dmatcher = createMatcher(allowed);
    const dOut = new Int32Array(n);
    ditherCells(work, cols, rows, opts, dmatcher, dOut);
    cells = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const k = dOut[i];
      cells[i] = k < 0 ? -1 : allowed[k].index;
    }
  } else {
    cells = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const c = mappedAll[i];
      cells[i] = c < 0 ? -1 : map.get(c) ?? c;
    }
  }

  // 5) 最小色块 & 平滑
  if (opts.minCluster > 1) cells = removeTinyClusters(cells, cols, rows, opts.minCluster);
  if (opts.smooth !== 'off') cells = smoothCells(cells, cols, rows, opts.smooth);

  // 汇总
  const usedSet = new Set<number>();
  let total = 0;
  for (let i = 0; i < n; i++) {
    const c = cells[i];
    if (c < 0) {
      cells[i] = -1;
      continue;
    }
    usedSet.add(c);
    total++;
  }
  return { cols, rows, cells, used: [...usedSet].sort((a, b) => a - b), total };
}
