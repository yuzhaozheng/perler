import { describe, expect, it } from 'vitest';
import { parsePattern } from './parser';
import { analyzePart, computeDocStats, deserializeCrochetDoc, estimateGrams, serializeCrochetDoc, type CrochetDoc } from './doc';
import { expandSteps, roundIntro } from './steps';
import { buildPartGeometry, computeRingMetrics } from './geometry3d';
import { CROCHET_SAMPLES } from './samples';
import { STITCHES } from './stitch';

describe('parser', () => {
  it('解析最基础的 6X / 6V 并算出针数', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 6V (12)');
    expect(p.rounds).toHaveLength(2);
    expect(p.rounds[0].total).toBe(6);
    expect(p.rounds[1].total).toBe(12);
    expect(p.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);
    // V 的两个成针共用同一入针孔
    const v = p.rounds[1].stitches;
    expect(v[0].targetStart).toBe(0);
    expect(v[0].targetEnd).toBe(0);
    expect(v[1].targetStart).toBe(0);
    expect(v[0].sourceLabel).toBe('R1-1');
  });

  it('支持括号重复 (X, V)*6 与组号', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)');
    expect(p.rounds[2].total).toBe(18);
    const st = p.rounds[2].stitches;
    // 一组 (X, V) 成针 3 个：X + V 的两针
    expect(st[0].key).toBe('X');
    expect(st[1].key).toBe('V');
    expect(st[2].key).toBe('V');
    expect(st[3].key).toBe('X');
    expect(st[3].repeat).toEqual({ index: 2, total: 6 });
    expect(st[1].targetStart).toBe(1);
    expect(st[3].targetStart).toBe(2);
    expect(st[4].targetStart).toBe(3);
    expect(st[5].targetStart).toBe(3); // V 两个成针仍用同一个针孔
    expect(st[17].targetStart).toBe(11);
  });

  it('支持 × 与次数前缀分组 3(X, V)×2', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 6V (12)\nR3: 3(X, V) × 2 (18)');
    expect(p.rounds[2].total).toBe(18);
    expect(p.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);
    expect(p.rounds[2].stitches[0].repeat).toEqual({ index: 1, total: 6 });
    expect(p.rounds[2].stitches[15].repeat).toEqual({ index: 6, total: 6 });
  });

  it('圆括号里的总数与算出来不一致时报错', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 6V (10)');
    expect(p.diagnostics.some((d) => d.severity === 'error')).toBe(true);
  });

  it('上一圈针数不足时报错', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 8V (16)');
    expect(p.diagnostics.some((d) => d.message.includes('找不到入针位置'))).toBe(true);
  });

  it('漏针时给 warn', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 4X (4)');
    expect(p.diagnostics.some((d) => d.severity === 'warn' && d.message.includes('还剩'))).toBe(true);
  });

  it('减针 A 吃两针并各记源针', () => {
    const p = parsePattern('R1: 4X (4)\nR2: 2A (2)');
    const st = p.rounds[1].stitches;
    expect(st).toHaveLength(2);
    expect(st[0].targetStart).toBe(0);
    expect(st[0].targetEnd).toBe(1);
    expect(st[0].sourceLabel).toBe('R1-1~2');
    expect(st[1].targetStart).toBe(2);
    expect(st[1].targetEnd).toBe(3);
  });

  it('颜色标注 [奶黄] 与 hex 解析', () => {
    const doc: CrochetDoc = { title: 't', colors: [{ name: '奶黄', hex: '#F2C75C' }, { name: '浅粉', hex: '#F2A7B8' }], parts: [{ id: 'p', name: '主体', text: 'R1: 3X[奶黄], 3X[浅粉] (6)' }] };
    const a = analyzePart(doc.parts[0], doc);
    expect(a.parsed.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);
    expect(a.parsed.rounds[0].stitches[0].color).toBe('#F2C75C');
    expect(a.parsed.rounds[0].stitches[3].color).toBe('#F2A7B8');
    expect(a.parsed.rounds[0].stitches[3].colorName).toBe('浅粉');
  });

  it('注释行被忽略', () => {
    const p = parsePattern('// 注释\nR1: 6X (6)\n# 也是注释\nR2: 6V (12)');
    expect(p.rounds).toHaveLength(2);
    expect(p.diagnostics).toHaveLength(0);
  });

  it('片钩行不做消耗检查也能解析', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 8X (8)', {}, new Set([2]));
    expect(p.rounds[1].flat).toBe(true);
    expect(p.diagnostics.filter((d) => d.severity === 'error')).toHaveLength(0);
  });

  it('未知针法给错误且不死循环', () => {
    const p = parsePattern('R1: 3Q (3)');
    expect(p.diagnostics.length).toBeGreaterThan(0);
  });
});

describe('steps', () => {
  it('展开成线性步骤，带重复组号', () => {
    const p = parsePattern('R1: 6X (6)\nR2: (X, V)*6 (18)');
    const steps = expandSteps(p);
    expect(steps).toHaveLength(24);
    expect(steps[6].round).toBe(2);
    expect(steps[6].key).toBe('X');
    expect(steps[7].key).toBe('V');
    expect(steps[7].repeat).toEqual({ index: 1, total: 6 });
    expect(steps[6].isRoundStart).toBe(true);
    expect(steps[23].isRoundEnd).toBe(true);
    // 新针法标记
    expect(steps[0].isNewStitch).toBe(true);
    expect(steps[7].isNewStitch).toBe(true);
    expect(steps[9].isNewStitch).toBe(false);
  });

  it('第一圈给魔术圈起头提示', () => {
    const p = parsePattern('R1: 6X (6)');
    const intro = roundIntro(p, 1);
    expect(intro.startKind).toBe('magic-ring');
    expect(intro.hints[0]).toContain('环形起针');
  });

  it('锁针起第一圈给锁针提示', () => {
    const p = parsePattern('R1: 8CH (8)');
    expect(roundIntro(p, 1).startKind).toBe('chain-start');
  });
});

describe('doc & samples', () => {
  it('所有示例作品都能零错误解析且针数衔接正确', () => {
    for (const s of CROCHET_SAMPLES) {
      const analyses = s.doc.parts.map((p) => analyzePart(p, s.doc));
      const stats = computeDocStats(s.doc, analyses);
      const errors = analyses.flatMap((a) => a.parsed.diagnostics.filter((d) => d.severity === 'error').map((d) => `${s.name}/${a.part.name}/L${d.line}: ${d.message}`));
      expect(errors, s.name).toEqual([]);
      expect(stats.errors, s.name).toBe(0);
      expect(stats.warns, s.name).toBe(0);
      expect(stats.stitches).toBeGreaterThan(0);
      expect(estimateGrams(stats)).toBeGreaterThan(0);
    }
  });

  it('序列化往返一致', () => {
    const s = CROCHET_SAMPLES[2];
    const json = JSON.parse(JSON.stringify(serializeCrochetDoc(s.doc)));
    const { doc, error } = deserializeCrochetDoc(json);
    expect(error).toBeUndefined();
    expect(doc!.title).toBe(s.doc.title);
    expect(doc!.parts).toHaveLength(s.doc.parts.length);
    expect(doc!.colors).toHaveLength(s.doc.colors.length);
  });

  it('非法工程文件报错', () => {
    expect(deserializeCrochetDoc({ foo: 1 }).error).toBeTruthy();
    expect(deserializeCrochetDoc(null).error).toBeTruthy();
  });
});

describe('geometry3d', () => {
  it('针数越多圈半径越大；球体中间粗两头细', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)\nR4: 18X (18)\nR5: (X, A)*6 (12)\nR6: 6A (6)');
    const m = computeRingMetrics(p.rounds);
    expect(m.get(3)!.rx).toBeGreaterThan(m.get(1)!.rx);
    expect(m.get(3)!.rx).toBeGreaterThan(m.get(6)!.rx);
    // 第 1 圈在顶部，逐圈向下生长
    expect(m.get(2)!.y).toBeLessThan(m.get(1)!.y);
    expect(m.get(6)!.y).toBeLessThan(m.get(5)!.y);
  });

  it('每针一根线圈，带孔位与顶部点', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 6V (12)');
    const g = buildPartGeometry(p);
    expect(g.tubes.length).toBe(6 + 12);
    // 有内芯
    expect(g.core.length).toBeGreaterThan(0);
    expect(g.holes.size).toBe(18);
    expect(g.tops.size).toBe(18);
    // 管上每个点都有有限坐标
    for (const t of g.tubes) for (const pt of t.points) expect(Number.isFinite(pt.x + pt.y + pt.z)).toBe(true);
    expect(g.bounds.maxY).toBeGreaterThan(g.bounds.minY);
    expect(g.bounds.radius).toBeGreaterThan(0);
  });

  it('片钩行生成为扁平片', () => {
    const p = parsePattern('R1: 6X (6)\nR2: 8X (8)', {}, new Set([2]));
    const m = computeRingMetrics(p.rounds);
    expect(m.get(2)!.flat).toBe(true);
    const g = buildPartGeometry(p);
    expect(g.tubes.length).toBe(14);
  });

  it('针法表声明完整', () => {
    for (const def of Object.values(STITCHES)) {
      expect(def.produces).toBeGreaterThan(0);
      expect(def.symbol.length).toBeGreaterThan(0);
      expect(def.zh.length).toBeGreaterThan(0);
    }
    expect(STITCHES.V.consumes).toBe(1);
    expect(STITCHES.V.produces).toBe(2);
    expect(STITCHES.A.consumes).toBe(2);
    expect(STITCHES.A.produces).toBe(1);
  });
});

describe('attach 自动缝合摆位', () => {
  it('子部件缝在父圈上：顶部 / 侧面 / 正面 / 套在外面都有正确的相对位置', async () => {
    const { computePlacements, describeAttach } = await import('./attach');
    const body = parsePattern('R1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)\nR4: 18X (18)\nR5: 18X (18)\nR6: (X, A)*6 (12)\nR7: 6A (6)');
    const arm = parsePattern('R1: 6X (6)\nR2: 6V (12)\nR3: 18X (18)\nR4: (X, A)*6 (12)\nR5: 6A (6)');
    const cap = parsePattern('R1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)\nR4: (2X, V)*6 (24)');
    const parts = [
      { id: 'body', parsed: body },
      { id: 'armL', parsed: arm },
      { id: 'armR', parsed: arm },
      { id: 'beak', parsed: arm },
      { id: 'cap', parsed: cap },
    ];
    const attaches = [
      { partId: 'armL', toPartId: 'body', toRound: 4, place: 'side-l' as const },
      { partId: 'armR', toPartId: 'body', toRound: 4, place: 'side-r' as const },
      { partId: 'beak', toPartId: 'body', toRound: 3, place: 'front' as const },
      { partId: 'cap', toPartId: 'body', toRound: 1, place: 'cover' as const },
    ];
    const pl = computePlacements(parts, attaches);
    const b = pl.get('body')!.offset;
    const l = pl.get('armL')!.offset;
    const r = pl.get('armR')!.offset;
    const f = pl.get('beak')!.offset;
    const c = pl.get('cap')!.offset;
    expect(l.x).toBeLessThan(b.x);
    expect(r.x).toBeGreaterThan(b.x);
    expect(Math.abs(l.x - b.x)).toBeGreaterThan(1);
    // 左右臂与主体同心轴高度（挂在第 4 圈）
    expect(l.y).toBeCloseTo(r.y, 5);
    expect(f.z).toBeGreaterThan(b.z + 1);
    // 帽子与主体同心（顶部对齐套在外面）
    expect(c.y).toBeCloseTo(b.y, 5);
    expect(c.x).toBeCloseTo(b.x, 5);
    expect(c.z).toBeCloseTo(b.z, 5);
    // 挂在第 4 圈：接合点低于主体顶部，左右臂接合点高度一致
    const jL = pl.get('armL')!.joinPoint!;
    const jR = pl.get('armR')!.joinPoint!;
    expect(jL.y).toBeLessThan(b.y);
    expect(jL.y).toBeCloseTo(jR.y, 5);
    const d = describeAttach(attaches[0], [{ id: 'body', name: '身体' }, { id: 'armL', name: '左臂' }]);
    expect(d).toContain('左臂');
    expect(d).toContain('身体');
    expect(d).toContain('左侧');
    expect(d).toContain('第 4 圈');
  });

  it('没有 attach 的多个根部件横向排开互不重叠；循环连接不死循环', async () => {
    const { computePlacements } = await import('./attach');
    const p = parsePattern('R1: 6X (6)\nR2: 6V (12)');
    const parts = [
      { id: 'a', parsed: p },
      { id: 'b', parsed: p },
    ];
    const pl = computePlacements(parts, undefined);
    expect(Math.abs(pl.get('a')!.offset.x - pl.get('b')!.offset.x)).toBeGreaterThan(1);
    const cyclic = computePlacements(parts, [
      { partId: 'a', toPartId: 'b', toRound: 1, place: 'top' },
      { partId: 'b', toPartId: 'a', toRound: 1, place: 'bottom' },
    ]);
    for (const id of ['a', 'b']) {
      const o = cyclic.get(id)!.offset;
      expect(Number.isFinite(o.x + o.y + o.z)).toBe(true);
    }
  });

  it('示例作品的 attach 都能落到对应父部件上且不悬空', async () => {
    const { computePlacements } = await import('./attach');
    for (const s of CROCHET_SAMPLES) {
      const analyses = s.doc.parts.map((p) => analyzePart(p, s.doc));
      const parts = s.doc.parts.map((p, i) => ({ id: p.id, parsed: analyses[i].parsed }));
      const pl = computePlacements(parts, s.doc.attaches);
      for (const p of s.doc.parts) {
        const o = pl.get(p.id)!.offset;
        expect(Number.isFinite(o.x + o.y + o.z), `${s.name}/${p.name}`).toBe(true);
      }
    }
  });

  it('序列化保留 attaches，非法方位被过滤', () => {
    const base = CROCHET_SAMPLES[2].doc;
    const json = JSON.parse(JSON.stringify(serializeCrochetDoc(base)));
    expect(json.attaches).toHaveLength(2);
    const { doc } = deserializeCrochetDoc({
      ...json,
      attaches: [
        ...json.attaches,
        { partId: 'duck-head', toPartId: 'duck-body', toRound: 1, place: 'diagonal' },
        { partId: 'nope', toPartId: 'duck-body', toRound: 1, place: 'top' },
      ],
    });
    expect(doc!.attaches).toHaveLength(2);
    expect(doc!.attaches![0].place).toBe('top');
  });
});

describe('imagePattern 图片转片钩图解', () => {
  /** 用纯色矩形拼一张合成图：上半红、下半蓝，中间留一块白 */
  function makeSynthetic(w: number, h: number) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let c: [number, number, number] = y < h / 2 ? [230, 60, 60] : [40, 90, 220];
        if (x > w * 0.4 && x < w * 0.6 && y > h * 0.3 && y < h * 0.7) c = [250, 250, 250];
        px[i] = c[0];
        px[i + 1] = c[1];
        px[i + 2] = c[2];
        px[i + 3] = 255;
      }
    }
    return px;
  }

  it('量化成不超过上限的线色，按行写出片钩图解且能被解析器零错误解析', async () => {
    const { imageToFlatPattern } = await import('./imagePattern');
    const px = makeSynthetic(40, 40);
    const res = imageToFlatPattern(px, 40, 40, { width: 10, maxColors: 3, whiteAsBackground: true, bgHex: '#F4EBDD' });
    expect(res.width).toBe(10);
    expect(res.height).toBe(10);
    expect(res.palette.length).toBeLessThanOrEqual(3);
    expect(res.palette.length).toBeGreaterThanOrEqual(2);
    expect(res.grid).toHaveLength(10);
    for (const row of res.grid) expect(row).toHaveLength(10);
    // 面积最大的颜色排第一（默认色，不标色名）
    expect(res.palette[0].cells).toBeGreaterThan(0);
    expect(res.text).toContain('R1:');
    expect(res.text).toContain('R10:');
    // 生成的文本能被解析器正确解析为片钩行（每行 10 针）
    const flatSet = new Set<number>();
    for (let i = 1; i <= 40; i++) flatSet.add(i);
    const colorMap: Record<string, string> = {};
    res.palette.forEach((c) => (colorMap[c.name] = c.hex));
    const parsed = parsePattern(res.text, { colorMap, defaultColor: res.palette[0].hex }, flatSet);
    expect(parsed.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(parsed.diagnostics.filter((d) => d.severity === 'warn')).toEqual([]);
    expect(parsed.rounds).toHaveLength(10);
    for (const r of parsed.rounds) {
      expect(r.total).toBe(10);
      expect(r.flat).toBe(true);
    }
    // 上半部分应多为第一/第二色，与下半部分不同
    const topColors = new Set(res.grid.slice(0, 3).flat());
    const bottomColors = new Set(res.grid.slice(-3).flat());
    expect([...topColors].some((c) => !bottomColors.has(c))).toBe(true);
  });

  it('透明像素替换成底色；限制最大颜色数', async () => {
    const { imageToFlatPattern } = await import('./imagePattern');
    const w = 8;
    const h = 8;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (x < 4) {
          px[i] = 20;
          px[i + 1] = 200;
          px[i + 2] = 60;
          px[i + 3] = 255;
        } else {
          px[i + 3] = 0; // 透明
        }
      }
    }
    const res = imageToFlatPattern(px, w, h, { width: 4, maxColors: 4, bgHex: '#F4EBDD' });
    expect(res.width).toBe(4);
    expect(res.palette.length).toBe(2);
    const bottomRow = res.grid[res.height - 1];
    expect(bottomRow.slice(0, 2).every((c) => c !== bottomRow[2])).toBe(true);
    expect(bottomRow[2]).toBe(bottomRow[3]);
    const text = res.text;
    expect(text).toMatch(/R1: 2X 2X\[[^\]]+\] \(4\)/);
  });

  it('颜色命名合理且不重复', async () => {
    const { namePalette, nameYarnColor, rowsForWidth } = await import('./imagePattern');
    const names = namePalette([
      [242, 199, 92],
      [244, 235, 221],
      [139, 94, 60],
      [242, 167, 184],
      [20, 20, 20],
    ]);
    expect(new Set(names).size).toBe(5);
    expect(nameYarnColor(250, 250, 250)).toBe('纯白');
    expect(nameYarnColor(20, 20, 20)).toBe('墨黑');
    expect(rowsForWidth(100, 50, 20)).toBe(10);
    expect(rowsForWidth(100, 400, 20)).toBe(80);
  });
});
