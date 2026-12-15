/**
 * 图片 → 片钩图解（往返短针像素织片）。
 * 纯数据/算法，不依赖 DOM：输入 RGBA 像素，输出色块网格、配色表和图解文本。
 *
 * 思路：把图片缩成「宽 W 针 × 高 H 行」的像素网格，每个格子平均取色后量化成不超过 K 种毛线色，
 * 再按行写成 `R1: 3X[米白] 2X[粉] (5)` 这样的片钩图解（每行 W 针，行与行等宽）。
 */

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ImagePatternOptions {
  /** 成片宽度（针数 / 每行针数） */
  width: number;
  /** 最多几种毛线色（2~8） */
  maxColors: number;
  /** 透明像素替换成的底色（默认米白） */
  bgHex?: string;
  /** 把接近纯白的像素也当背景替换成底色（默认 false，白色会作为一个线色保留） */
  whiteAsBackground?: boolean;
  /** 最少行数（小图/像素画想逐像素还原时用） */
  minRows?: number;
}

export interface YarnPaletteColor {
  name: string;
  hex: string;
  /** 该颜色占的格数 */
  cells: number;
}

export interface ImagePatternResult {
  width: number;
  height: number;
  palette: YarnPaletteColor[];
  /** 每格对应 palette 下标；grid[row][col]，row 0 = 图片最上面一行 = R1 */
  grid: number[][];
  /** 片钩图解文本（含 R1..RH 与末尾总数） */
  text: string;
  /** 总针数 */
  stitches: number;
  notes: string;
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return ('#' + c(r) + c(g) + c(b)).toUpperCase();
}

function isNearWhite(r: number, g: number, b: number): boolean {
  return r >= 240 && g >= 240 && b >= 240;
}

/**
 * 把 RGBA 像素（srcW × srcH）按区域平均缩成 cols × rows 的网格。
 * 缩小：每个格子的颜色 = 覆盖区域内所有像素的 alpha 加权平均；放大：最近邻采样。
 */
export function sampleImageToGrid(pixels: Uint8ClampedArray | number[], srcW: number, srcH: number, cols: number, rows: number): RGBA[] {
  const grid: RGBA[] = [];
  const at = (x: number, y: number): RGBA => {
    const cx = Math.max(0, Math.min(srcW - 1, x));
    const cy = Math.max(0, Math.min(srcH - 1, y));
    const i = (cy * srcW + cx) * 4;
    return { r: pixels[i] ?? 0, g: pixels[i + 1] ?? 0, b: pixels[i + 2] ?? 0, a: (pixels[i + 3] ?? 255) / 255 };
  };
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x0 = (gx / cols) * srcW;
      const x1 = ((gx + 1) / cols) * srcW;
      const y0 = (gy / rows) * srcH;
      const y1 = ((gy + 1) / rows) * srcH;
      const ix0 = Math.floor(x0);
      const ix1 = Math.max(ix0 + 1, Math.ceil(x1));
      const iy0 = Math.floor(y0);
      const iy1 = Math.max(iy0 + 1, Math.ceil(y1));
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      let wsum = 0;
      for (let y = iy0; y < iy1 && y < srcH; y++) {
        for (let x = ix0; x < ix1 && x < srcW; x++) {
          // 像素与格子矩形的重叠面积作为权重，缩小尺寸时避免锯齿
          const ox = Math.max(0, Math.min(x + 1, x1) - Math.max(x, x0));
          const oy = Math.max(0, Math.min(y + 1, y1) - Math.max(y, y0));
          const w = Math.max(0.0001, ox * oy);
          const p = at(x, y);
          sr += p.r * p.a * w;
          sg += p.g * p.a * w;
          sb += p.b * p.a * w;
          sa += p.a * w;
          wsum += w;
        }
      }
      if (wsum <= 0) {
        const p = at(Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2));
        grid.push({ r: p.r, g: p.g, b: p.b, a: p.a });
      } else {
        const a = sa / wsum;
        if (a > 0.001) grid.push({ r: sr / sa, g: sg / sa, b: sb / sa, a });
        else grid.push({ r: 0, g: 0, b: 0, a: 0 });
      }
    }
  }
  return grid;
}

/** 透明像素（以及可选的近白像素）替换成底色。 */
export function normalizeBackground(grid: RGBA[], bgHex: string, whiteAsBackground: boolean): RGBA[] {
  const [br, bg, bb] = hexToRgb(bgHex);
  return grid.map((p) => {
    if (p.a < 0.5 || (whiteAsBackground && isNearWhite(p.r, p.g, p.b))) return { r: br, g: bg, b: bb, a: 1 };
    return { r: p.r, g: p.g, b: p.b, a: 1 };
  });
}

function colorDist2(a: [number, number, number], b: [number, number, number]): number {
  // 人眼对绿色更敏感，稍微加权
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.9;
}

/** 中位切分（median cut）量化：把颜色装进不超过 k 个桶，返回每个桶的平均色。 */
export function quantizeColors(pixels: [number, number, number][], k: number): [number, number, number][] {
  if (!pixels.length) return [[128, 128, 128]];
  // 先合并成直方图（按 5bit 量化去重，提升速度）
  const buckets = new Map<number, { c: [number, number, number]; n: number }>();
  const keyOf = (c: [number, number, number]) => ((c[0] >> 3) << 10) | ((c[1] >> 3) << 5) | (c[2] >> 3);
  for (const c of pixels) {
    const key = keyOf(c);
    const b = buckets.get(key);
    if (b) {
      b.c[0] += c[0];
      b.c[1] += c[1];
      b.c[2] += c[2];
      b.n++;
    } else buckets.set(key, { c: [c[0], c[1], c[2]], n: 1 });
  }
  type Entry = { c: [number, number, number]; n: number };
  const entries: Entry[] = [...buckets.values()].map((b) => ({ c: [b.c[0] / b.n, b.c[1] / b.n, b.c[2] / b.n], n: b.n }));
  let boxes: Entry[][] = [entries];
  const rangeOf = (box: Entry[], ch: 0 | 1 | 2) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const e of box) {
      lo = Math.min(lo, e.c[ch]);
      hi = Math.max(hi, e.c[ch]);
    }
    return hi - lo;
  };
  while (boxes.length < k) {
    // 挑「体积 × 像素数」最大且还能再分的桶
    let best = -1;
    let bestScore = 0;
    let bestCh: 0 | 1 | 2 = 0;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.length < 2) continue;
      let ch: 0 | 1 | 2 = 0;
      let rng = rangeOf(box, 0);
      for (const c of [1, 2] as const) {
        const r = rangeOf(box, c);
        if (r > rng) {
          rng = r;
          ch = c;
        }
      }
      const pop = box.reduce((s, e) => s + e.n, 0);
      const score = rng * Math.sqrt(pop);
      if (score > bestScore) {
        bestScore = score;
        best = i;
        bestCh = ch;
      }
    }
    if (best < 0) break;
    const box = boxes[best];
    const sorted = [...box].sort((a, b) => a.c[bestCh] - b.c[bestCh]);
    const total = sorted.reduce((s, e) => s + e.n, 0);
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      acc += sorted[i].n;
      if (acc >= total / 2) {
        cut = i + 1;
        break;
      }
      cut = i + 1;
    }
    const left = sorted.slice(0, cut);
    const right = sorted.slice(cut);
    if (!left.length || !right.length) break;
    boxes = [...boxes.slice(0, best), left, right, ...boxes.slice(best + 1)];
  }
  return boxes.map((box) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (const e of box) {
      r += e.c[0] * e.n;
      g += e.c[1] * e.n;
      b += e.c[2] * e.n;
      n += e.n;
    }
    return [r / n, g / n, b / n] as [number, number, number];
  });
}

/** 把一个 RGB 颜色按色相/明度/饱和度起一个毛线色名（中文常见叫法）。 */
export function nameYarnColor(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  if (l > 0.93 && s < 0.2) return '纯白';
  if (l < 0.1) return '墨黑';
  if (s < 0.09) {
    if (l > 0.78) return '浅灰';
    if (l > 0.5) return '中灰';
    if (l > 0.28) return '深灰';
    return '炭黑';
  }
  if (s < 0.22 && l > 0.82) return '米白';
  if (h >= 15 && h < 42) {
    if (l < 0.3) return '深咖';
    if (s < 0.45 && l < 0.68) return '驼色';
    if (l > 0.78) return '奶杏';
    return '橘棕';
  }
  if (h >= 42 && h < 68) {
    if (l > 0.82) return '奶油黄';
    if (l > 0.58) return '奶黄';
    if (l > 0.4) return '姜黄';
    return '芥末黄';
  }
  if (h >= 68 && h < 160) {
    if (l > 0.78 && s < 0.5) return '浅芽绿';
    if (l < 0.3) return '墨绿';
    if (h >= 110) return l > 0.55 ? '薄荷绿' : '草绿';
    return '牛油果绿';
  }
  if (h >= 160 && h < 200) {
    if (l < 0.32) return '深青';
    if (s < 0.4 && l > 0.68) return '灰蓝';
    return l > 0.6 ? '湖蓝' : '孔雀蓝';
  }
  if (h >= 200 && h < 255) {
    if (l < 0.3) return '藏蓝';
    if (l > 0.78) return '天蓝';
    if (s < 0.4) return '牛仔蓝';
    return '湖蓝';
  }
  if (h >= 255 && h < 290) {
    if (l > 0.78) return '薰衣草紫';
    if (l < 0.35) return '深紫';
    return '葡萄紫';
  }
  if (h >= 290 && h < 340) {
    if (l > 0.82 && s < 0.55) return '浅粉';
    if (l > 0.62) return '樱花粉';
    if (l < 0.32) return '梅子红';
    return '玫粉';
  }
  // 红 / 橘红
  if (l > 0.82 && s < 0.6) return '浅粉';
  if (l > 0.62 && s > 0.6) return '珊瑚橘';
  if (l > 0.55) return '西瓜红';
  if (l > 0.38) return '正红';
  return '酒红';
}

/** 给一组颜色起不重复的中文名 */
export function namePalette(rgbs: [number, number, number][]): string[] {
  const used = new Map<string, number>();
  return rgbs.map(([r, g, b]) => {
    const base = nameYarnColor(r, g, b);
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base}${n}`;
  });
}

/** 由网格高度推算行数：保持图片宽高比，限制在 2~120 行。 */
export function rowsForWidth(srcW: number, srcH: number, cols: number): number {
  const ratio = srcH / Math.max(1, srcW);
  return Math.max(2, Math.min(120, Math.round(cols * ratio)));
}

/**
 * 主入口：像素 → 片钩图解。
 * `pixels` 是 srcW × srcH 的 RGBA（每像素 4 字节，行优先）。
 */
export function imageToFlatPattern(pixels: Uint8ClampedArray | number[], srcW: number, srcH: number, opts: ImagePatternOptions): ImagePatternResult {
  const cols = Math.max(4, Math.min(80, Math.round(opts.width)));
  const minRows = opts.minRows ?? 1;
  const maxColors = Math.max(2, Math.min(10, Math.round(opts.maxColors)));
  const bgHex = opts.bgHex ?? '#F4EBDD';
  const rows = Math.max(minRows, rowsForWidth(srcW, srcH, cols));
  const raw = normalizeBackground(sampleImageToGrid(pixels, srcW, srcH, cols, rows), bgHex, !!opts.whiteAsBackground);
  const rgbs: [number, number, number][] = raw.map((p) => [p.r, p.g, p.b]);

  // 先看实际出现了多少种颜色（粗量化去重），不超过上限就不必合并
  const coarse = new Map<number, [number, number, number]>();
  for (const c of rgbs) {
    const key = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
    if (!coarse.has(key)) coarse.set(key, c);
  }
  const centers = coarse.size <= maxColors ? [...coarse.values()] : quantizeColors(rgbs, maxColors);
  // 按面积从大到小排序，让主色排第一（= 默认线色，文本里不用标颜色）
  const counts = centers.map(() => 0);
  const grid = raw.map((p) => {
    let best = 0;
    let bd = Infinity;
    const c: [number, number, number] = [p.r, p.g, p.b];
    for (let i = 0; i < centers.length; i++) {
      const d = colorDist2(c, centers[i]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    counts[best]++;
    return best;
  });
  const order = centers.map((_, i) => i).sort((a, b) => counts[b] - counts[a]);
  // 重排调色板 & 重映射网格
  const remap = new Map<number, number>();
  order.forEach((oldIdx, newIdx) => remap.set(oldIdx, newIdx));
  const hexes = order.map((i) => centers[i]);
  const names = namePalette(hexes);
  const palette: YarnPaletteColor[] = hexes.map((c, i) => ({ name: names[i], hex: rgbToHex(c[0], c[1], c[2]), cells: counts[order[i]] }));
  const finalGrid: number[][] = [];
  for (let y = 0; y < rows; y++) {
    const row: number[] = [];
    for (let x = 0; x < cols; x++) row.push(remap.get(grid[y * cols + x]) ?? 0);
    finalGrid.push(row);
  }
  const text = gridToFlatText(finalGrid, palette);
  const stitches = cols * rows;
  const notes = [
    `往返片钩像素织片：每行 ${cols} 针，共 ${rows} 行。`,
    '每行钩完钩 1 个锁针起立针、翻面，再钩下一行；每行的每一针都钩进上一行对应位置的一针里（一一对应，不加不减）。',
    '同一颜色连续的针可以按「3X」一次钩完；换色时在最后一针的收针前换上新颜色。',
    '整片钩完后，四周用引拔针或短针钩一圈边会更平整；藏好线头，按喜好熨平或装框。',
  ].join('\n');
  return { width: cols, height: rows, palette, grid: finalGrid, text, stitches, notes };
}

/** 把色块网格写成片钩图解文本：`R1: 3X[米白] 2X[粉] (5)`（默认色不标色名）。 */
export function gridToFlatText(grid: number[][], palette: { name: string }[]): string {
  const lines: string[] = [];
  lines.push('// 图片转片钩图解：每行宽度相同，行尾翻面');
  grid.forEach((row, ri) => {
    const parts: string[] = [];
    let i = 0;
    while (i < row.length) {
      let j = i;
      while (j + 1 < row.length && row[j + 1] === row[i]) j++;
      const n = j - i + 1;
      const idx = row[i];
      const tag = idx === 0 ? '' : `[${palette[idx]?.name ?? '色'}]`;
      parts.push(`${n}X${tag}`);
      i = j + 1;
    }
    lines.push(`R${ri + 1}: ${parts.join(' ')} (${row.length})`);
  });
  return lines.join('\n');
}
