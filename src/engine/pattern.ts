// 图纸文档模型与基础操作（纯函数，便于测试）
import { hexToLab } from './color';
import { getPalette, type Palette, type PaletteColor } from './palette';

export const EMPTY = -1;
export const MAX_DIM = 150;
export const MIN_DIM = 4;

export interface PatternDoc {
  name: string;
  paletteId: string;
  cols: number;
  rows: number;
  /** 每格存色板下标，EMPTY(-1) 为空格 */
  cells: Int32Array;
  /** 用户自定义色（附加在色板末尾，下标 = palette.colors.length + 序号） */
  customColors: { index: number; code: string; name: string; hex: string }[];
}

export interface DocStats {
  /** 按颗数降序 */
  usage: { color: PaletteColor; count: number }[];
  totalBeads: number;
  kinds: number;
  empty: number;
}

/** 文档对应的完整色板（内置色 + 自定义色，下标连续） */
export function paletteOfDoc(doc: PatternDoc): Palette {
  if (doc.customColors.length === 0) return getPalette(doc.paletteId);
  const base = getPalette(doc.paletteId);
  const colors: PaletteColor[] = base.colors.slice();
  for (const c of doc.customColors) {
    colors.push({
      index: c.index,
      code: c.code,
      name: c.name,
      hex: c.hex,
      rgb: { r: parseInt(c.hex.slice(1, 3), 16), g: parseInt(c.hex.slice(3, 5), 16), b: parseInt(c.hex.slice(5, 7), 16) },
      lab: hexToLab(c.hex),
      finish: 'solid',
      series: '自定义',
      custom: true,
    });
  }
  return { ...base, colors };
}

export function createDoc(cols: number, rows: number, paletteId: string, name = '未命名作品', cells?: Int32Array): PatternDoc {
  const c = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.round(cols)));
  const r = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.round(rows)));
  const data = cells && cells.length === c * r ? cells : new Int32Array(c * r).fill(EMPTY);
  return { name, paletteId, cols: c, rows: r, cells: data, customColors: [] };
}

export function computeStats(doc: PatternDoc, palette: Palette): DocStats {
  const counts = new Map<number, number>();
  for (let i = 0; i < doc.cells.length; i++) {
    const c = doc.cells[i];
    if (c >= 0) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const usage: { color: PaletteColor; count: number }[] = [];
  let total = 0;
  for (const [idx, count] of counts) {
    const color = palette.colors[idx];
    if (!color) continue;
    usage.push({ color, count });
    total += count;
  }
  usage.sort((a, b) => b.count - a.count || a.color.index - b.color.index);
  return { usage, totalBeads: total, kinds: usage.length, empty: doc.cells.length - total };
}

/** 裁剪到内容的包围盒（带 1 格留白可选） */
export function trimToContent(doc: PatternDoc, padding = 0): { x: number; y: number; cols: number; rows: number } | null {
  let minX = doc.cols;
  let minY = doc.rows;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < doc.rows; y++) {
    for (let x = 0; x < doc.cols; x++) {
      if (doc.cells[y * doc.cols + x] >= 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(doc.cols - 1, maxX + padding);
  maxY = Math.min(doc.rows - 1, maxY + padding);
  return { x: minX, y: minY, cols: maxX - minX + 1, rows: maxY - minY + 1 };
}

export function cropCells(cells: Int32Array, cols: number, x: number, y: number, w: number, h: number): Int32Array {
  const out = new Int32Array(w * h);
  for (let j = 0; j < h; j++) {
    const src = (y + j) * cols + x;
    out.set(cells.subarray(src, src + w), j * w);
  }
  return out;
}

/** 调整画布尺寸：内容按锚点停在原位置（或居中），越界部分裁掉，新增区域留空 */
export function resizeCells(
  cells: Int32Array,
  cols: number,
  rows: number,
  newCols: number,
  newRows: number,
  anchor: 'tl' | 'center' | 'br',
): Int32Array {
  const out = new Int32Array(newCols * newRows).fill(EMPTY);
  let dx = 0;
  let dy = 0;
  if (anchor === 'center') {
    dx = Math.floor((newCols - cols) / 2);
    dy = Math.floor((newRows - rows) / 2);
  } else if (anchor === 'br') {
    dx = newCols - cols;
    dy = newRows - rows;
  }
  for (let y = 0; y < rows; y++) {
    const ny = y + dy;
    if (ny < 0 || ny >= newRows) continue;
    for (let x = 0; x < cols; x++) {
      const nx = x + dx;
      if (nx < 0 || nx >= newCols) continue;
      out[ny * newCols + nx] = cells[y * cols + x];
    }
  }
  return out;
}

export function mirrorCells(cells: Int32Array, cols: number, rows: number, horizontal: boolean): Int32Array {
  const out = new Int32Array(cells.length);
  if (horizontal) {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) out[y * cols + (cols - 1 - x)] = cells[y * cols + x];
  } else {
    for (let y = 0; y < rows; y++) out.set(cells.subarray(y * cols, y * cols + cols), (rows - 1 - y) * cols);
  }
  return out;
}

export function rotateCells90(cells: Int32Array, cols: number, rows: number, clockwise: boolean): { cells: Int32Array; cols: number; rows: number } {
  const nc = rows;
  const nr = cols;
  const out = new Int32Array(nc * nr);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const nx = clockwise ? rows - 1 - y : y;
      const ny = clockwise ? x : cols - 1 - x;
      out[ny * nc + nx] = cells[y * cols + x];
    }
  }
  return { cells: out, cols: nc, rows: nr };
}

/** 删除或调整自定义色后调用：把自定义色下标重排为 baseCount, baseCount+1, …，并同步搬移 cells 里的引用（被删的下标用 fallback 替代） */
export function reindexCustomColors(doc: PatternDoc, nextCustom: { index: number; code: string; name: string; hex: string }[], removed?: Map<number, number>): PatternDoc {
  const baseCount = getPalette(doc.paletteId).colors.length;
  // 旧下标 → 新下标
  const remap = new Map<number, number>();
  nextCustom.forEach((c, i) => remap.set(c.index, baseCount + i));
  const cells = doc.cells.slice();
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c < baseCount) continue;
    if (removed?.has(c)) cells[i] = removed.get(c)!;
    else if (remap.has(c)) cells[i] = remap.get(c)!;
  }
  return {
    ...doc,
    cells,
    customColors: nextCustom.map((c, i) => ({ ...c, index: baseCount + i })),
  };
}

export function replaceColor(doc: PatternDoc, from: number, to: number): Int32Array {
  const out = doc.cells.slice();
  for (let i = 0; i < out.length; i++) if (out[i] === from) out[i] = to;
  return out;
}

// 导出/导入用的紧凑格式
export const PATTERN_FORMAT = 'douge-pindou@1';
export interface PatternJSON {
  format: typeof PATTERN_FORMAT;
  name: string;
  paletteId: string;
  cols: number;
  rows: number;
  /** 压缩的字符画：每个字符代表一种颜色，'.' 为空格，用 codeMap 映射到色号 */
  map: string;
  codeMap: Record<string, string>;
  customColors?: { code: string; name: string; hex: string }[];
}

export function serializeDoc(doc: PatternDoc, palette: Palette): PatternJSON {
  // 用 Base64 风格的紧凑字符集，每个颜色占 1 个字符
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const used = new Set<number>();
  for (let i = 0; i < doc.cells.length; i++) if (doc.cells[i] >= 0) used.add(doc.cells[i]);
  const list = [...used].sort((a, b) => a - b);
  const codeMap: Record<string, string> = {};
  const charOf = new Map<number, string>();
  list.forEach((idx, k) => {
    const ch = ALPHABET[k % ALPHABET.length];
    charOf.set(idx, ch);
    codeMap[ch] = palette.colors[idx].code;
  });
  let map = '';
  for (let i = 0; i < doc.cells.length; i++) {
    const c = doc.cells[i];
    map += c < 0 ? '.' : charOf.get(c)!;
  }
  return {
    format: PATTERN_FORMAT,
    name: doc.name,
    paletteId: doc.paletteId,
    cols: doc.cols,
    rows: doc.rows,
    map,
    codeMap,
    customColors: doc.customColors.length ? doc.customColors.map(({ code, name, hex }) => ({ code, name, hex })) : undefined,
  };
}

export interface PatternLoadResult {
  doc: PatternDoc;
  error?: string;
}

export function deserializeDoc(json: unknown): PatternLoadResult {
  const j = json as Partial<PatternJSON>;
  if (!j || j.format !== PATTERN_FORMAT) return { doc: createDoc(16, 16, 'mard'), error: '不是有效的玉琦图纸文件' };
  if (!Number.isInteger(j.cols) || !Number.isInteger(j.rows) || typeof j.map !== 'string') {
    return { doc: createDoc(16, 16, 'mard'), error: '图纸数据不完整' };
  }
  const cols = j.cols!;
  const rows = j.rows!;
  if (cols < 1 || rows < 1 || cols > MAX_DIM || rows > MAX_DIM) return { doc: createDoc(16, 16, 'mard'), error: '图纸尺寸超出范围' };
  if (j.map!.length !== cols * rows) return { doc: createDoc(16, 16, 'mard'), error: '图纸像素数量与尺寸不符' };
  const base = getPalette(j.paletteId ?? 'mard');
  const paletteId = base.id;
  // 重建色板（含自定义色）
  const tmpDoc: PatternDoc = { name: j.name ?? '未命名作品', paletteId, cols, rows, cells: new Int32Array(cols * rows).fill(EMPTY), customColors: [] };
  const baseCount = base.colors.length;
  (j.customColors ?? []).forEach((c, k) => {
    if (/^#[0-9a-fA-F]{6}$/.test(c.hex)) tmpDoc.customColors.push({ index: baseCount + k, code: c.code, name: c.name, hex: c.hex.toUpperCase() });
  });
  const full = paletteOfDoc(tmpDoc);
  // 色号 → 下标（同色号时优先自定义色）
  const byCode = new Map<string, number>();
  for (const c of full.colors) byCode.set(c.code.toUpperCase(), c.index);
  for (const c of full.colors) if (c.custom) byCode.set(c.code.toUpperCase(), c.index);
  const charToIdx = new Map<string, number>();
  for (const [ch, code] of Object.entries(j.codeMap ?? {})) {
    const idx = byCode.get(String(code).toUpperCase());
    if (idx === undefined) return { doc: createDoc(16, 16, paletteId), error: `色号 ${code} 不在 ${base.name} 色板中` };
    charToIdx.set(ch, idx);
  }
  const cells = new Int32Array(cols * rows).fill(EMPTY);
  for (let i = 0; i < cells.length; i++) {
    const ch = j.map![i];
    if (ch === '.' || ch === ' ') continue;
    const idx = charToIdx.get(ch);
    if (idx === undefined) return { doc: createDoc(16, 16, paletteId), error: '图纸数据引用了未定义的字符' };
    cells[i] = idx;
  }
  tmpDoc.cells = cells;
  return { doc: tmpDoc };
}
