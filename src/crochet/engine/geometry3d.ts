/**
 * 3D 线圈几何：把「圈针数 + 每针颜色/针法」变成参数化线条数据（不依赖 three，纯数据，可单测）。
 * 由 Preview3D 组件喂给 three 生成 TubeGeometry、内芯圆柱、封顶圆帽与片钩底板。
 *
 * 建模约定：
 *  - 钩织从起针处（第 1 圈）向下生长：第 1 圈在最上方（y≈0），后续每圈依次往下（y 递减）。
 *    这样玩偶的头身、脑袋都是"头顶圆、向下变宽再收口"，不再倒立。
 *  - 每圈围度 = 针数 × 针距 → 半径 = 围度 / 2π；圈高约 0.8 针距（短针）。
 *  - 每针一根粗毛线曲线（倒 V 形小环）：脚扎在上一圈的毛线里，顶鼓出在本圈表面。
 *  - 内芯：逐圈圆柱填住缝隙 + 顶部/底部封口圆帽，整体像实心毛线团，不会露出空壳。
 *  - 片钩行（flat）：每行针目沿 x 排开，逐行向 -z 排开；下面铺一块按色块分区的底板。
 */
import type { ParsedPart, Round } from './parser';
import { STITCHES, type StitchKey } from './stitch';

export interface GeoPoint {
  x: number;
  y: number;
  z: number;
}

export interface TubeSpec {
  /** 中心线控制点（Catmull-Rom 会穿过它们） */
  points: GeoPoint[];
  radius: number;
  color: string;
  round: number;
  index: number;
  key: StitchKey;
}

export interface CoreRing {
  rTop: number;
  rBottom: number;
  y: number;
  h: number;
  color: string;
}

export interface CapSpec {
  /** 底边所在高度 */
  y: number;
  r: number;
  up: boolean;
  /** 圆帽压扁比例（1 = 半球） */
  squash: number;
  color: string;
}

export interface SlabSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
}

export interface PartGeometryOptions {
  offset?: GeoPoint;
  /** 基准针距（每针沿周向弧长），默认 1 */
  stitchSpacing?: number;
  /** 基准圈高，默认 0.8 */
  roundHeight?: number;
  /** 部件缩放，默认 1 */
  scale?: number;
}

export interface PartGeometry {
  tubes: TubeSpec[];
  core: CoreRing[];
  caps: CapSpec[];
  slabs: SlabSpec[];
  /** 每针的入针孔位置（局部坐标），用于高亮「入针孔」 */
  holes: Map<string, GeoPoint>;
  /** 每针的顶部中心点（局部坐标） */
  tops: Map<string, GeoPoint>;
  bounds: { minY: number; maxY: number; radius: number; cx: number; cy: number; cz: number };
}

export interface RingMetrics {
  n: number;
  /** x 方向半宽（环钩 = 半径；片钩 = 行半长） */
  rx: number;
  rz: number;
  /** 圈中心高度（环钩；片钩为 0） */
  y: number;
  /** 行中心 z（片钩；环钩为 0） */
  z: number;
  h: number;
  flat: boolean;
}

const TAU = Math.PI * 2;
const ROUND_H_BASE = 0.8;
const ROW_GAP = 0.92;

export function stitchId(round: number, index: number): string {
  return `${round}-${index}`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 计算每一圈的截面指标（局部坐标：第 1 圈在顶部 y≈0，向下递减）。 */
export function computeRingMetrics(rounds: Round[], opt: PartGeometryOptions = {}): Map<number, RingMetrics> {
  const spacing = opt.stitchSpacing ?? 1;
  const rh = opt.roundHeight ?? ROUND_H_BASE;
  const sorted = [...rounds].sort((a, b) => a.n - b.n);
  const out = new Map<number, RingMetrics>();

  // 平面圆片（杯垫、圆片花边）：针数只增不减 → 压扁成圆盘，否则会堆成漏斗
  let flatFactor = 1;
  const hasFlat = sorted.some((r) => r.flat);
  if (!hasFlat && sorted.length > 1) {
    const totals = sorted.map((r) => r.stitches.length);
    let mono = true;
    for (let i = 1; i < totals.length; i++) {
      if (totals[i] < totals[i - 1]) {
        mono = false;
        break;
      }
    }
    if (mono && totals[totals.length - 1] > totals[0]) flatFactor = 0.28;
  }

  // 先按针数算出「原始半径」，再做轻度平滑：毛线有弹性，受力后一圈的直径会向相邻圈过渡，
  // 这样加针/减针的台阶感会变成圆润的弧线（头部更圆、脖子不平切、腰身不掐断）。
  const rawRx = new Map<number, number>();
  const hMap = new Map<number, number>();
  let y = 0;
  let flatIdx = 0;
  for (const r of sorted) {
    const n = r.stitches.length;
    if (r.flat) {
      const len = Math.max(2, n) * spacing;
      const h = rh * 0.8;
      out.set(r.n, { n, rx: len / 2, rz: 0.15, y: 0, z: -flatIdx * ROW_GAP * spacing, h, flat: true });
      flatIdx++;
      continue;
    }
    rawRx.set(r.n, (Math.max(1, n) * spacing) / (2 * Math.PI));
    // 长针/中长针一圈更「鼓」、更高；短针圈为标准高度
    const loopsAvg = n > 0 ? r.stitches.reduce((s, x) => s + STITCHES[x.key].loops, 0) / n : 1;
    hMap.set(r.n, rh * (0.8 + 0.2 * loopsAvg) * flatFactor);
  }
  const ringKeys = sorted.filter((r) => !r.flat).map((r) => r.n);
  const smoothSigma = Math.max(0.5, 1.3 / Math.sqrt(spacing));
  for (let i = 0; i < ringKeys.length; i++) {
    const k = ringKeys[i];
    const R = Math.ceil(smoothSigma * 3);
    let s = 0;
    let ws = 0;
    for (let d = -R; d <= R; d++) {
      const j = Math.min(ringKeys.length - 1, Math.max(0, i + d));
      const w = Math.exp(-(d * d) / (2 * smoothSigma * smoothSigma));
      s += rawRx.get(ringKeys[j])! * w;
      ws += w;
    }
    const rx = s / ws;
    const h = hMap.get(k)!;
    out.set(k, { n: sorted.find((r) => r.n === k)!.stitches.length, rx, rz: rx, y: y - h / 2, z: 0, h, flat: false });
    y -= h;
  }
  return out;
}

/** 每圈的主色：取该圈出现最多的颜色（内芯 / 封顶用） */
function dominantColor(r: Round): string {
  if (!r.stitches.length) return '#E3C27A';
  const m = new Map<string, number>();
  for (const s of r.stitches) m.set(s.color, (m.get(s.color) ?? 0) + 1);
  let best = r.stitches[0].color;
  let bc = 0;
  for (const [c, k] of m) {
    if (k > bc) {
      bc = k;
      best = c;
    }
  }
  return best;
}

export function buildPartGeometry(parsed: ParsedPart, opt: PartGeometryOptions = {}): PartGeometry {
  const spacing = opt.stitchSpacing ?? 1;
  const scale = opt.scale ?? 1;
  const offset = opt.offset ?? { x: 0, y: 0, z: 0 };
  const metrics = computeRingMetrics(parsed.rounds, opt);
  const sorted = [...parsed.rounds].sort((a, b) => a.n - b.n);
  const tubes: TubeSpec[] = [];
  const core: CoreRing[] = [];
  const caps: CapSpec[] = [];
  const slabs: SlabSpec[] = [];
  const holes = new Map<string, GeoPoint>();
  const tops = new Map<string, GeoPoint>();
  let minY = Infinity;
  let maxY = -Infinity;
  let maxR = 0;

  const tubeRadius = 0.4 * spacing * scale;
  const P = (x: number, y: number, z: number): GeoPoint => ({ x: offset.x + x * scale, y: offset.y + y * scale, z: offset.z + z * scale });
  const ringRadius = (m: RingMetrics) => (m.flat ? m.rx : Math.max(m.rx, m.rz));
  const track = (p: GeoPoint) => {
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
    maxR = Math.max(maxR, Math.hypot(p.x - offset.x, p.z - offset.z));
  };

  const hasFlat = sorted.some((r) => r.flat);

  if (hasFlat) {
    // ---------- 片钩：每行一条横向针目带，逐行向 -z 排开；底板按同色段拼色 ----------
    let prevM: RingMetrics | undefined;
    let rowIdx = 0;
    for (const r of sorted) {
      const n = r.stitches.length;
      if (!n) continue;
      // 片钩部件里所有圈都按「行」处理（第 1 行也是片钩行）
      const rowM: RingMetrics = { n, rx: (Math.max(2, n) * spacing) / 2, rz: 0.15, y: 0, z: -rowIdx * ROW_GAP * spacing, h: (opt.roundHeight ?? ROUND_H_BASE) * 0.8, flat: true };
      const m = rowM;
      rowIdx++;
      // 底板色块（同色连续段合并成一块）
      let i0 = 0;
      while (i0 < n) {
        let j = i0;
        while (j + 1 < n && r.stitches[j + 1].color === r.stitches[i0].color) j++;
        const runLen = j - i0 + 1;
        const cx = ((i0 + j) / 2 - (n - 1) / 2) * spacing;
        slabs.push({
          x: offset.x + cx * scale,
          y: offset.y + 0.04 * scale,
          z: offset.z + m.z * scale,
          w: runLen * spacing * scale * 1.02,
          d: ROW_GAP * spacing * scale * 0.96,
          h: 0.32 * scale,
          color: r.stitches[i0].color,
        });
        i0 = j + 1;
      }
      // 本行线圈
      for (let i = 0; i < n; i++) {
        const s = r.stitches[i];
        const def = STITCHES[s.key];
        const x = (i - (n - 1) / 2) * spacing;
        const crest = P(x, 0.46 + (def.loops - 1) * 0.16, m.z);
        let aA: GeoPoint;
        let aB: GeoPoint;
        if (prevM) {
          const nPrev = prevM.n;
          const tS = clamp(s.targetStart >= 0 ? s.targetStart : i, 0, nPrev - 1);
          const tE = clamp(s.targetEnd >= 0 ? s.targetEnd : tS, 0, nPrev - 1);
          const xS = (tS - (nPrev - 1) / 2) * spacing;
          const xE = (tE - (nPrev - 1) / 2) * spacing;
          const anchorZ = prevM.z + ROW_GAP * spacing * 0.38;
          aA = P(xS, 0.05, anchorZ);
          aB = def.consumes > 1 ? P(xE, 0.05, anchorZ) : { ...aA };
        } else {
          aA = P(x, 0.03, m.z + ROW_GAP * spacing * 0.45);
          aB = { ...aA };
        }
        const midY = offset.y + 0.3 * scale;
        const sA: GeoPoint = { x: (aA.x + crest.x) / 2 - 0.24 * spacing * scale, y: midY, z: (aA.z + crest.z) / 2 };
        const sB: GeoPoint = { x: (aB.x + crest.x) / 2 + 0.24 * spacing * scale, y: midY, z: (aB.z + crest.z) / 2 };
        const points: GeoPoint[] = [aA, sA, crest, sB, aB];
        tubes.push({ points, radius: tubeRadius, color: s.color, round: r.n, index: i, key: s.key });
        const id = stitchId(r.n, i);
        holes.set(id, aA);
        tops.set(id, crest);
        for (const p of points) track(p);
      }
      prevM = m;
      void metrics;
    }
    for (const sl of slabs) {
      maxR = Math.max(maxR, Math.hypot(sl.x - offset.x, sl.z - offset.z) + sl.w / 2);
      minY = Math.min(minY, sl.y - sl.h / 2);
      maxY = Math.max(maxY, sl.y + sl.h / 2);
    }
  } else {
    // ---------- 环钩：从上往下逐圈生长 ----------
    let prevM: RingMetrics | undefined;
    for (const r of sorted) {
      const m = metrics.get(r.n);
      const n = r.stitches.length;
      if (!m || !n) continue;

      // 内芯圆柱：按平滑后的半径走，把线圈之间的缝填实
      if (n >= 3) {
        const rr = Math.max(0.06, ringRadius(m) - tubeRadius * 0.5) * scale;
        core.push({
          rTop: rr,
          rBottom: rr,
          y: offset.y + m.y * scale,
          h: m.h * scale * 1.04,
          color: dominantColor(r),
        });
      }

      for (let i = 0; i < n; i++) {
        const s = r.stitches[i];
        const def = STITCHES[s.key];
        const a = (i / n) * TAU;
        const ringR = ringRadius(m);
        const crestR = ringR + 0.3;
        const lift = def.loops > 1 ? (def.loops - 1) * 0.16 : 0;
        // 凸点（crest）落在本圈偏上的位置；脚扎在上一圈偏下的位置，形成「人」字形叠瓦感
        const crest = P(Math.cos(a) * crestR, m.y + m.h * 0.16 + lift, Math.sin(a) * crestR * (m.rz / Math.max(0.001, m.rx)));

        let aA: GeoPoint;
        let aB: GeoPoint;
        if (prevM) {
          const nPrev = prevM.n;
          const tS = clamp(s.targetStart >= 0 ? s.targetStart : i, 0, nPrev - 1);
          const tE = clamp(s.targetEnd >= 0 ? s.targetEnd : tS, 0, nPrev - 1);
          const angS = (tS / nPrev) * TAU;
          const angE = (tE / nPrev) * TAU;
          const anchorR = ringRadius(prevM) - 0.12;
          const anchorY = prevM.y - prevM.h * 0.3;
          const zs = prevM.flat ? prevM.rz / Math.max(0.001, prevM.rx) : 1;
          aA = P(Math.cos(angS) * anchorR, anchorY, Math.sin(angS) * anchorR * zs);
          aB = def.consumes > 1 ? P(Math.cos(angE) * anchorR, anchorY, Math.sin(angE) * anchorR * zs) : { ...aA };
        } else {
          // 第 1 圈（环起）：针脚从顶部中心向四周发散
          aA = P(Math.cos(a) * 0.1, m.y + m.h * 0.46, Math.sin(a) * 0.1);
          aB = { ...aA };
        }

        // 肩点：在脚与顶之间，沿切线向两侧张开，形成倒 V 形的两根腿
        const tx = -Math.sin(a);
        const tz = Math.cos(a);
        const spread = 0.24 * spacing * scale;
        const midAx = (aA.x + crest.x) / 2;
        const midAy = (aA.y + crest.y) / 2 + 0.04 * scale;
        const midAz = (aA.z + crest.z) / 2;
        const midBx = (aB.x + crest.x) / 2;
        const midBy = (aB.y + crest.y) / 2 + 0.04 * scale;
        const midBz = (aB.z + crest.z) / 2;
        const sA: GeoPoint = { x: midAx + tx * spread, y: midAy, z: midAz + tz * spread };
        const sB: GeoPoint = { x: midBx - tx * spread, y: midBy, z: midBz - tz * spread };

        const points: GeoPoint[] = [aA, sA, crest, sB, aB];
        tubes.push({ points, radius: tubeRadius, color: s.color, round: r.n, index: i, key: s.key });
        const id = stitchId(r.n, i);
        holes.set(id, aA);
        tops.set(id, crest);
        for (const p of points) track(p);
      }
      prevM = m;
    }

    // 顶部 / 底部封口圆帽：只盖住首尾收口留下的小孔（用首/尾圈自己的半径），
    // 不盖大口（比如浴巾帽的帽檐开口要保持中空，不然会像倒扣的碗）
    if (sorted.length) {
      const rings = sorted.filter((r) => !r.flat);
      if (rings.length) {
        const first = rings[0];
        const fm = metrics.get(first.n);
        if (fm && fm.n > 0) {
          caps.push({
            y: offset.y + (fm.y + fm.h * 0.42) * scale,
            r: Math.max(0.3, fm.rx * 1.12) * scale,
            up: true,
            squash: 0.62,
            color: dominantColor(first),
          });
        }
        const last = rings[rings.length - 1];
        const lm = metrics.get(last.n);
        if (lm && lm.n > 0) {
          caps.push({
            y: offset.y + (lm.y - lm.h * 0.42) * scale,
            r: Math.max(0.3, lm.rx * 1.12) * scale,
            up: false,
            squash: 0.55,
            color: dominantColor(last),
          });
        }
      }
    }
  }

  if (!isFinite(minY)) {
    minY = 0;
    maxY = 1;
  }
  const cy = (minY + maxY) / 2;
  return { tubes, core, caps, slabs, holes, tops, bounds: { minY, maxY, radius: Math.max(0.5, maxR), cx: offset.x, cy, cz: offset.z } };
}

/** 部件在局部坐标里的高度与最大半径（摆位与取景用） */
export function partExtent(parsed: ParsedPart, opt: PartGeometryOptions = {}): { height: number; radius: number; top: number; bottom: number } {
  const metrics = computeRingMetrics(parsed.rounds, opt);
  let minY = Infinity;
  let maxY = -Infinity;
  let maxR = 0;
  for (const m of metrics.values()) {
    if (m.flat) {
      minY = Math.min(minY, 0);
      maxY = Math.max(maxY, 0.8);
      maxR = Math.max(maxR, m.rx, Math.abs(m.z));
      continue;
    }
    minY = Math.min(minY, m.y - m.h / 2);
    maxY = Math.max(maxY, m.y + m.h / 2);
    maxR = Math.max(maxR, m.rx);
  }
  if (!isFinite(minY)) {
    minY = 0;
    maxY = 1;
  }
  const scale = opt.scale ?? 1;
  return { height: (maxY - minY) * scale, radius: maxR * scale, top: maxY * scale, bottom: minY * scale };
}

export { clamp };
