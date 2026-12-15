// 色板：读取内置色卡数据，提供带缓存加速的最近色匹配器
import raw from '../data/palettes.json';
import { deltaE2000v, hexToRgb, normalizeHex, rgbToLab, type Lab, type RGB } from './color';

export type Finish = 'solid' | 'effect' | 'transparent';

export interface PaletteColor {
  /** 在所属色板 colors 数组中的下标（文档格子中存储的就是它，-1 表示空格） */
  index: number;
  code: string;
  name: string;
  hex: string;
  rgb: RGB;
  lab: Lab;
  finish: Finish;
  series: string;
  custom?: boolean;
}

export interface Palette {
  id: string;
  name: string;
  short: string;
  group: string;
  brand: string;
  series: string;
  sizeMm: number;
  notes: string;
  colors: PaletteColor[];
  byCode: Map<string, PaletteColor>;
}

export interface RawPaletteColor {
  code: string;
  name: string;
  hex: string | null;
  finish: string;
}

export interface RawPalette {
  id: string;
  name: string;
  short: string;
  group: string;
  brand: string;
  series: string;
  sizeMm: number;
  notes: string;
  colors: RawPaletteColor[];
}

function seriesOf(code: string): string {
  const s = code.replace(/[0-9]+$/, '').replace(/-$/, '');
  return s || code;
}

export function makeColor(index: number, raw: { code: string; name: string; hex: string | null; finish?: string }, custom = false): PaletteColor | null {
  const hex = raw.hex ? normalizeHex(raw.hex) : null;
  if (!hex) return null;
  const rgb = hexToRgb(hex);
  return {
    index,
    code: raw.code,
    name: raw.name || raw.code,
    hex,
    rgb,
    lab: rgbToLab(rgb.r, rgb.g, rgb.b),
    finish: (raw.finish as Finish) ?? 'solid',
    series: seriesOf(raw.code),
    custom,
  };
}

function buildPalette(rp: RawPalette): Palette {
  const colors: PaletteColor[] = [];
  for (const c of rp.colors) {
    const pc = makeColor(colors.length, c);
    if (pc) colors.push(pc);
  }
  const byCode = new Map<string, PaletteColor>();
  for (const c of colors) byCode.set(c.code.toUpperCase(), c);
  return {
    id: rp.id,
    name: rp.name,
    short: rp.short,
    group: rp.group,
    brand: rp.brand,
    series: rp.series,
    sizeMm: rp.sizeMm,
    notes: rp.notes,
    colors,
    byCode,
  };
}

const RAW = (raw as unknown as { palettes: RawPalette[] }).palettes;
const PALETTES: Palette[] = RAW.map(buildPalette);
const PALETTE_MAP = new Map(PALETTES.map((p) => [p.id, p]));

export function listPalettes(): Palette[] {
  return PALETTES;
}

/** 下拉/文案里用的完整显示名：中文品牌说明 + 色数，如「Artkal M 迷你豆（2.6mm）· 220 色」 */
export function paletteLabel(p: Palette): string {
  return `${p.name} · ${p.colors.length} 色`;
}

export function getPalette(id: string): Palette {
  return PALETTE_MAP.get(id) ?? PALETTES[0];
}

export const DEFAULT_PALETTE_ID = 'mard';

// ---------------------------------------------------------------------------
// 匹配器：把任意 RGB 映射到候选拼豆色中 ΔE2000 最近的一个
// 先用廉价的 ΔE76 粗筛出前 K 个，再做精确的 CIEDE2000，保证速度与精度
// ---------------------------------------------------------------------------

const TOP_K = 8;

export interface Matcher {
  colors: PaletteColor[];
  n: number;
  L: Float32Array;
  A: Float32Array;
  B: Float32Array;
  R: Float32Array;
  G: Float32Array;
  Bl: Float32Array;
  /** 返回在 colors 数组中的下标 */
  nearest(l: number, a: number, b: number): number;
  nearestRgb(r: number, g: number, b: number): number;
}

export function createMatcher(colors: PaletteColor[]): Matcher {
  const n = colors.length;
  const L = new Float32Array(n);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  const R = new Float32Array(n);
  const G = new Float32Array(n);
  const Bl = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = colors[i];
    L[i] = c.lab.L;
    A[i] = c.lab.a;
    B[i] = c.lab.b;
    R[i] = c.rgb.r;
    G[i] = c.rgb.g;
    Bl[i] = c.rgb.b;
  }
  const topIdx = new Int32Array(TOP_K);
  const topDist = new Float32Array(TOP_K);

  function nearest(l: number, a: number, b: number): number {
    if (n === 0) return -1;
    let count = 0;
    let worst = Infinity;
    let worstPos = 0;
    for (let i = 0; i < n; i++) {
      const dL = l - L[i];
      const da = a - A[i];
      const db = b - B[i];
      const d = dL * dL + da * da + db * db;
      if (count < TOP_K) {
        topIdx[count] = i;
        topDist[count] = d;
        count++;
        if (count === TOP_K) {
          worst = -1;
          for (let k = 0; k < TOP_K; k++) {
            if (topDist[k] > worst) {
              worst = topDist[k];
              worstPos = k;
            }
          }
        }
      } else if (d < worst) {
        topIdx[worstPos] = i;
        topDist[worstPos] = d;
        worst = -1;
        for (let k = 0; k < TOP_K; k++) {
          if (topDist[k] > worst) {
            worst = topDist[k];
            worstPos = k;
          }
        }
      }
    }
    let best = topIdx[0];
    let bestDe = Infinity;
    for (let k = 0; k < count; k++) {
      const i = topIdx[k];
      const de = deltaE2000v(l, a, b, L[i], A[i], B[i]);
      if (de < bestDe) {
        bestDe = de;
        best = i;
      }
    }
    return best;
  }

  function nearestRgb(r: number, g: number, b: number): number {
    const lab = rgbToLab(r, g, b);
    return nearest(lab.L, lab.a, lab.b);
  }

  return { colors, n, L, A, B, R, G, Bl, nearest, nearestRgb };
}
