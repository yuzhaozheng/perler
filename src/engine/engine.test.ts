import { describe, expect, it } from 'vitest';
import { deltaE2000v, contrastInk, hexToLab, hexToRgb, labToRgb, rgbToHex, rgbToLab } from './color';
import { createMatcher, getPalette, listPalettes } from './palette';
import {
  adjustColor,
  buildSourceImage,
  convertImage,
  DEFAULT_OPTIONS,
  detectBackground,
  mergeColors,
  removeTinyClusters,
  type ConvertOptions,
  type SourceImage,
} from './convert';
import {
  computeStats,
  createDoc,
  deserializeDoc,
  mirrorCells,
  paletteOfDoc,
  resizeCells,
  rotateCells90,
  serializeDoc,
  trimToContent,
} from './pattern';

describe('色彩科学', () => {
  it('hex 与 rgb 互转', () => {
    expect(hexToRgb('#FF8000')).toEqual({ r: 255, g: 128, b: 0 });
    expect(rgbToHex(255, 128, 0)).toBe('#FF8000');
  });

  it('sRGB → Lab → sRGB 往返误差极小', () => {
    for (const hex of ['#000000', '#FFFFFF', '#D9773A', '#2F6FED', '#17A34A', '#E8D5C4']) {
      const { r, g, b } = hexToRgb(hex);
      const lab = rgbToLab(r, g, b);
      const back = labToRgb(lab.L, lab.a, lab.b);
      expect(Math.abs(back.r - r)).toBeLessThan(0.6);
      expect(Math.abs(back.g - g)).toBeLessThan(0.6);
      expect(Math.abs(back.b - b)).toBeLessThan(0.6);
    }
  });

  it('CIEDE2000 对齐 Sharma 2005 标准测试对', () => {
    // 测试对 1: (50, 2.6772, -79.7751) vs (50, 0, -82.7485) → 2.0425
    expect(deltaE2000v(50, 2.6772, -79.7751, 50, 0, -82.7485)).toBeCloseTo(2.0425, 4);
    // 测试对 7: (50, 0, 0) vs (50, -1, 2) → 2.3669
    expect(deltaE2000v(50, 0, 0, 50, -1, 2)).toBeCloseTo(2.3669, 4);
    // 测试对 25: (60.2574, -34.0099, 36.2677) vs (60.4626, -34.1751, 39.4387) → 1.2644
    expect(deltaE2000v(60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387)).toBeCloseTo(1.2644, 4);
  });

  it('同色色差为 0，黑白差异巨大', () => {
    const lab = hexToLab('#336699');
    expect(deltaE2000v(lab.L, lab.a, lab.b, lab.L, lab.a, lab.b)).toBe(0);
    expect(deltaE2000v(0, 0, 0, 100, 0, 0)).toBeGreaterThan(50);
  });

  it('contrastInk 深底用浅字、浅底用深字', () => {
    expect(contrastInk('#111111')).toBe('#FFFDF6');
    expect(contrastInk('#FFFFEE')).toBe('#241812');
  });

  it('adjustColor 边界处理', () => {
    const grey = adjustColor(128, 128, 128, 200, 100, 0);
    expect(grey).toEqual({ r: 128, g: 128, b: 128 });
    const brighter = adjustColor(100, 100, 100, 100, 100, 50);
    expect(brighter.r).toBeGreaterThan(100);
    const noisy = adjustColor(240, 240, 240, 100, 300, 0);
    expect(noisy.r).toBe(255);
  });
});

describe('色板数据', () => {
  it('内置 7 套色板且索引连续', () => {
    const all = listPalettes();
    expect(all.length).toBe(7);
    for (const p of all) {
      expect(p.colors.length).toBeGreaterThan(20);
      p.colors.forEach((c, i) => {
        expect(c.index).toBe(i);
        expect(c.hex).toMatch(/^#[0-9A-F]{6}$/);
      });
    }
    expect(getPalette('mard').colors.length).toBe(291);
    expect(getPalette('hama').colors.length).toBe(92);
    expect(getPalette('不存在的ID').id).toBe('mard');
  });

  it('最近色匹配：明显颜色命中同色系', () => {
    const p = getPalette('mard-221');
    const m = createMatcher(p.colors);
    const idx = m.nearestRgb(250, 250, 250);
    expect(p.colors[idx].hex).toBe('#FFFFFF');
    const black = m.nearestRgb(0, 0, 0);
    expect(p.colors[black].hex).toBe('#000000');
    // 纯红应匹配到红色系（R 明显大于 G/B）
    const red = m.nearestRgb(230, 20, 30);
    const lab = p.colors[red].lab;
    expect(lab.a).toBeGreaterThan(40);
  });

  it('MARD 291 的 221 个经典色与 MARD 221 完全一致', () => {
    const a = getPalette('mard').colors.slice(0, 221);
    const b = getPalette('mard-221').colors;
    for (let i = 0; i < 221; i++) {
      expect(a[i].code).toBe(b[i].code);
      expect(a[i].hex).toBe(b[i].hex);
    }
  });
});

// 构造一张合成测试图：纯色背景 + 一个居中的方块
function makeTestImage(size = 64): SourceImage {
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const inSquare = x >= size * 0.25 && x < size * 0.75 && y >= size * 0.25 && y < size * 0.75;
      const inDot = x >= size * 0.375 && x < size * 0.625 && y >= size * 0.375 && y < size * 0.625;
      if (inDot) {
        rgba[i] = 20;
        rgba[i + 1] = 20;
        rgba[i + 2] = 20;
      } else if (inSquare) {
        rgba[i] = 230;
        rgba[i + 1] = 40;
        rgba[i + 2] = 50;
      } else {
        rgba[i] = 245;
        rgba[i + 1] = 245;
        rgba[i + 2] = 245;
      }
      rgba[i + 3] = 255;
    }
  }
  return buildSourceImage(rgba, size, size);
}

function opts(partial: Partial<ConvertOptions>): ConvertOptions {
  return { ...DEFAULT_OPTIONS, cols: 16, rows: 16, ...partial };
}

describe('图片转图纸', () => {
  const palette = getPalette('mard-221').colors;

  it('缩小采样：纯色方格区域分别映射到红/黑/白，色数很少', () => {
    const img = makeTestImage(64);
    const res = convertImage(img, palette, opts({}));
    expect(res.cols).toBe(16);
    expect(res.total).toBe(256);
    expect(res.used.length).toBeLessThanOrEqual(3);
    // 16 格对应 64px，每格 4px；方块占 4..11 格，中央黑点占 6..7 格
    const idxAt = (x: number, y: number) => res.cells[y * 16 + x];
    const redLab = palette[idxAt(5, 5)].lab;
    expect(redLab.a).toBeGreaterThan(40); // 红
    const bgLab = palette[idxAt(0, 0)].lab;
    expect(bgLab.L).toBeGreaterThan(95); // 白
    const dotLab = palette[idxAt(6, 6)].lab;
    expect(dotLab.L).toBeLessThan(25); // 黑
  });

  it('放大采样（Lanczos）同样保持三色', () => {
    const small = makeTestImage(8); // 8px 放大到 16 格
    const res = convertImage(small, palette, opts({}));
    expect(res.used.length).toBeLessThanOrEqual(3);
    const c = res.cells[11 * 16 + 11];
    expect(palette[c].lab.a).toBeGreaterThan(40); // 中心偏右下是红色
    const dot = res.cells[7 * 16 + 7];
    expect(palette[dot].lab.L).toBeLessThan(15); // 黑点
  });

  it('自动抠背景：边界白色被移除，内部红色保留', () => {
    const img = makeTestImage(64);
    const res = convertImage(img, palette, opts({ removeBackground: true, bgTolerance: 8 }));
    expect(res.cells[0]).toBe(-1); // 角落为空白
    expect(res.cells[8 * 16 + 8]).toBeGreaterThanOrEqual(0); // 中心仍是红色
    expect(res.total).toBeLessThan(256);
    expect(res.total).toBeGreaterThan(40);
    // 白色不应再出现在使用的颜色中
    for (const u of res.used) expect(palette[u].lab.L).toBeLessThan(95);
  });

  it('颜色合并：阈值越大颜色越少', () => {
    const img = makeTestImage(64);
    const base = convertImage(img, palette, opts({}));
    const merged = convertImage(img, palette, opts({ mergeThreshold: 25 }));
    expect(merged.used.length).toBeLessThanOrEqual(base.used.length);
    const limit = convertImage(img, palette, opts({ maxColors: 2 }));
    expect(limit.used.length).toBeLessThanOrEqual(2);
  });

  it('抖动：渐变图在开启抖动后使用更多颜色，误差更小', () => {
    // 水平渐变
    const W = 64;
    const H = 16;
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = x / (W - 1);
        const i = (y * W + x) * 4;
        rgba[i] = 30 + t * 200;
        rgba[i + 1] = 60 + t * 120;
        rgba[i + 2] = 180 - t * 100;
        rgba[i + 3] = 255;
      }
    }
    const img = buildSourceImage(rgba, W, H);
    const plain = convertImage(img, palette, opts({ cols: 32, rows: 8 }));
    const dithered = convertImage(img, palette, opts({ cols: 32, rows: 8, dither: 'fs', ditherStrength: 1 }));
    // 原图平均色（与采样一致）：只在 8x8 的低分辨率网格上衡量“平均起来像不像原图”
    const meanErr = (res: { cells: Int32Array; cols: number; rows: number }) => {
      let sum = 0;
      let n = 0;
      for (let y = 0; y < res.rows; y++) {
        for (let x = 0; x < res.cols; x++) {
          const t = (x + 0.5) / res.cols;
          const target = rgbToLab(30 + t * 200, 60 + t * 120, 180 - t * 100);
          const lab = palette[res.cells[y * res.cols + x]].lab;
          sum += deltaE2000v(target.L, target.a, target.b, lab.L, lab.a, lab.b);
          n++;
        }
      }
      return sum / n;
    };
    const plainErr = meanErr(plain);
    const dithErr = meanErr(dithered);
    // 抖动把量化误差分散到邻格：整图色调更接近原图（用 2x2 盒平均衡量）
    const boxErr = (res: { cells: Int32Array; cols: number; rows: number }) => {
      let sum = 0;
      let n = 0;
      for (let y = 0; y + 1 < res.rows; y += 2) {
        for (let x = 0; x + 1 < res.cols; x += 2) {
          let L = 0, A = 0, B = 0;
          for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
            const lab = palette[res.cells[(y + dy) * res.cols + x + dx]].lab;
            L += lab.L / 4; A += lab.a / 4; B += lab.b / 4;
          }
          const t = (x + 0.5) / res.cols;
          const target = rgbToLab(30 + t * 200, 60 + t * 120, 180 - t * 100);
          sum += deltaE2000v(target.L, target.a, target.b, L, A, B);
          n++;
        }
      }
      return sum / n;
    };
    expect(dithErr).toBeGreaterThan(plainErr); // 单格误差本就应更大（用对比色换取平均准确）
    expect(boxErr(dithered)).toBeLessThan(boxErr(plain) * 0.7);
  });

  it('卡通（主导色）模式：抗锯齿边缘不被混成中间色', () => {
    // 左半白、右半黑，中间有一条 1px 灰边（模拟抗锯齿）
    const W = 32;
    const H = 32;
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const v = x < 15 ? 255 : x === 15 ? 128 : 0;
        rgba[i] = rgba[i + 1] = rgba[i + 2] = v;
        rgba[i + 3] = 255;
      }
    }
    const img = buildSourceImage(rgba, W, H);
    const clearRes = convertImage(img, palette, opts({ cols: 4, rows: 4 }));
    const cartoonRes = convertImage(img, palette, opts({ cols: 4, rows: 4, sampleMode: 'cartoon', cartoonDominance: 0.5 }));
    // 卡通模式只应该有黑白两色
    expect(cartoonRes.used.length).toBe(2);
    const ls = cartoonRes.used.map((u) => palette[u].lab.L);
    expect(Math.max(...ls)).toBeGreaterThan(95);
    expect(Math.min(...ls)).toBeLessThan(15);
    expect(clearRes.used.length).toBeGreaterThanOrEqual(2);
  });

  it('平滑与最小色块能清掉孤立噪点', () => {
    const cells = new Int32Array(25).fill(0);
    cells[12] = 5; // 中心一个孤立色
    const cleaned = removeTinyClusters(cells, 5, 5, 2);
    expect(cleaned[12]).toBe(0);
    const img = makeTestImage(64);
    const res = convertImage(img, palette, opts({ smooth: 'strong' }));
    expect(res.total).toBe(256);
  });

  it('contain 模式在非等比网格里留白', () => {
    const img = makeTestImage(64); // 1:1
    const res = convertImage(img, palette, opts({ cols: 16, rows: 8, fit: 'contain' }));
    expect(res.cells[0]).toBe(-1); // 顶部留白
    expect(res.cells[7 * 16 + 8]).toBeGreaterThanOrEqual(0);
    expect(res.total).toBeLessThan(128);
  });

  it('detectBackground 不会越过颜色边界', () => {
    const rgb = [
      { r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 },
      { r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 },
      { r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 },
    ];
    const { mask } = detectBackground(rgb, 3, 3, 8, []);
    expect([...mask]).toEqual([1, 1, 1, 1, 0, 1, 1, 1, 1]);
  });

  it('mergeColors 合并到上限', () => {
    const colors = getPalette('mard-221').colors;
    const { map } = mergeColors(colors, [0, 1, 2, 3, 4, 5], 0, 3);
    const kept = new Set(map.values());
    expect(kept.size).toBe(3);
  });
});

describe('图纸文档', () => {
  it('统计颗数与颜色数', () => {
    const doc = createDoc(4, 4, 'mard-221');
    doc.cells[0] = 1;
    doc.cells[1] = 1;
    doc.cells[2] = 5;
    const stats = computeStats(doc, paletteOfDoc(doc));
    expect(stats.totalBeads).toBe(3);
    expect(stats.kinds).toBe(2);
    expect(stats.usage[0].count).toBe(2);
  });

  it('序列化往返一致', () => {
    const doc = createDoc(6, 5, 'mard-221', '测试作品');
    for (let i = 0; i < doc.cells.length; i++) doc.cells[i] = i % 7 === 0 ? -1 : i % 13;
    const pal = paletteOfDoc(doc);
    const json = serializeDoc(doc, pal);
    const { doc: back, error } = deserializeDoc(JSON.parse(JSON.stringify(json)));
    expect(error).toBeUndefined();
    expect(back.name).toBe('测试作品');
    expect(back.cols).toBe(6);
    expect(back.rows).toBe(5);
    expect([...back.cells]).toEqual([...doc.cells]);
  });

  it('反序列化拒绝非法数据', () => {
    expect(deserializeDoc({ format: 'x' }).error).toBeTruthy();
    expect(deserializeDoc({ format: 'douge-pindou@1', cols: 2, rows: 2, map: 'AB', codeMap: {} }).error).toBeTruthy();
    expect(deserializeDoc({ format: 'douge-pindou@1', cols: 2, rows: 2, map: 'AB..', codeMap: { A: 'NOPE' } }).error).toBeTruthy();
  });

  it('自定义色往返', () => {
    const doc = createDoc(4, 4, 'hama');
    const pal = paletteOfDoc(doc);
    const customIndex = pal.colors.length;
    doc.customColors.push({ index: customIndex, code: 'C1', name: '自定义色', hex: '#123456' });
    doc.cells[0] = customIndex;
    const full = paletteOfDoc(doc);
    expect(full.colors[customIndex].hex).toBe('#123456');
    const json = serializeDoc(doc, full);
    const { doc: back, error } = deserializeDoc(json);
    expect(error).toBeUndefined();
    expect(back.customColors.length).toBe(1);
    expect(paletteOfDoc(back).colors[back.cells[0]].hex).toBe('#123456');
  });

  it('裁剪包围盒、镜像、旋转、缩放', () => {
    const doc = createDoc(6, 6, 'mard-221');
    doc.cells[2 * 6 + 2] = 3;
    doc.cells[4 * 6 + 4] = 4;
    const box = trimToContent(doc, 0)!;
    expect(box).toEqual({ x: 2, y: 2, cols: 3, rows: 3 });
    const m = mirrorCells(doc.cells, 6, 6, true);
    expect(m[2 * 6 + 3]).toBe(3);
    const r = rotateCells90(doc.cells, 6, 6, true);
    expect(r.cells[2 * 6 + 3]).toBe(3); // (2,2) 顺时针 → (4,2)... 6x6: (x,y)->(rows-1-y, x) = (3,2)
    const resized = resizeCells(doc.cells, 6, 6, 8, 8, 'tl');
    expect(resized[2 * 8 + 2]).toBe(3);
    const centered = resizeCells(doc.cells, 6, 6, 8, 8, 'center');
    expect(centered[3 * 8 + 3]).toBe(3);
  });
});

describe('自定义色重排', () => {
  it('删除中间的自定义色后引用整体前移且不串色', async () => {
    const { reindexCustomColors } = await import('./pattern');
    const doc = createDoc(4, 1, 'hama');
    const base = paletteOfDoc(doc).colors.length;
    doc.customColors = [
      { index: base, code: 'C1', name: 'A', hex: '#111111' },
      { index: base + 1, code: 'C2', name: 'B', hex: '#222222' },
      { index: base + 2, code: 'C3', name: 'C', hex: '#333333' },
    ];
    doc.cells[0] = base;
    doc.cells[1] = base + 1;
    doc.cells[2] = base + 2;
    doc.cells[3] = 3;
    const nextCustom = doc.customColors.filter((c) => c.code !== 'C1');
    const removed = new Map([[base, 3]]);
    const next = reindexCustomColors(doc, nextCustom, removed);
    expect(next.customColors.map((c) => [c.code, c.index])).toEqual([
      ['C2', base],
      ['C3', base + 1],
    ]);
    const pal = paletteOfDoc(next);
    // C1 的格子变成内置色 3；C2、C3 前移一格且颜色不变
    expect(next.cells[0]).toBe(3);
    expect(pal.colors[next.cells[1]].hex).toBe('#222222');
    expect(pal.colors[next.cells[2]].hex).toBe('#333333');
    expect(next.cells[3]).toBe(3);
  });
});
