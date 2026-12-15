/**
 * 部件之间的缝合/连接关系：记录「哪个部件接在另一个部件的哪一圈」，
 * 供 3D 自动摆位、逐针面板和跟练提示使用。
 *
 * 局部坐标约定：部件几何从第 1 圈（y≈0，顶部）向下生长（y 递减）。
 * place 语义（子部件相对父部件指定圈的位置）：
 *  - 'top'    子部件坐在父圈上方（子部件的底部贴在父圈顶部）
 *  - 'bottom' 子部件挂在父圈正下方（子部件顶部接父圈底部）
 *  - 'front' / 'back'  子部件挂在父圈正面(+z) / 背面(-z)
 *  - 'side-l' / 'side-r' 子部件挂在父圈左侧(-x) / 右侧(+x)
 *  - 'cover'  子部件与父部件同心套在上面（帽子、外罩）
 */
import type { ParsedPart } from './parser';
import { computeRingMetrics, type GeoPoint, type RingMetrics } from './geometry3d';

export type AttachPlace = 'top' | 'bottom' | 'front' | 'back' | 'side-l' | 'side-r' | 'cover';

export interface Attach {
  partId: string;
  toPartId: string;
  toRound: number;
  place: AttachPlace;
  /** 位置微调（局部单位：1 ≈ 一针宽） */
  dx?: number;
  dy?: number;
  dz?: number;
  label?: string;
}

const PLACE_ZH: Record<AttachPlace, string> = {
  top: '顶部',
  bottom: '底部',
  front: '正面',
  back: '背面',
  'side-l': '左侧',
  'side-r': '右侧',
  cover: '外侧',
};

export function placeLabel(place: AttachPlace): string {
  return PLACE_ZH[place] ?? place;
}

export function attachPlace(attaches: Attach[] | undefined, partId: string): Attach | undefined {
  return attaches?.find((a) => a.partId === partId);
}

/** 由起止圈号与方位生成一句人话 */
export function describeAttach(a: Attach, parts: { id: string; name: string }[]): string {
  const toName = parts.find((p) => p.id === a.toPartId)?.name ?? a.toPartId;
  const fromName = parts.find((p) => p.id === a.partId)?.name ?? a.partId;
  return `${fromName} 接在「${toName}」第 ${a.toRound} 圈的${PLACE_ZH[a.place]}`;
}

export interface Placement {
  offset: GeoPoint;
  attach?: Attach;
  /** 接合处中心（世界坐标） */
  joinPoint?: GeoPoint;
}

function partMaxRadius(metrics: Map<number, RingMetrics>): number {
  let r = 0;
  for (const m of metrics.values()) r = Math.max(r, m.rx, Math.abs(m.z) + 0.5);
  return Math.max(0.4, r);
}

/**
 * 由 attach 关系链计算每个部件的摆放偏移。
 * 没有 attach 的「根部件」放在原点；多个根部件横向排开互不重叠。
 */
export function computePlacements(
  parts: { id: string; parsed: ParsedPart }[],
  attaches: Attach[] | undefined,
  scaleOf: (i: number) => number = () => 1,
): Map<string, Placement> {
  const out = new Map<string, Placement>();
  const byId = new Map(parts.map((p) => [p.id, p]));
  const indexOf = new Map(parts.map((p, i) => [p.id, i]));
  const metricsCache = new Map<string, Map<number, RingMetrics>>();
  const getMetrics = (id: string) => {
    if (!metricsCache.has(id)) metricsCache.set(id, computeRingMetrics(byId.get(id)!.parsed.rounds));
    return metricsCache.get(id)!;
  };
  const attachByPart = new Map<string, Attach>();
  for (const a of attaches ?? []) attachByPart.set(a.partId, a);

  // 根部件横向排开
  const attachedIds = new Set((attaches ?? []).map((a) => a.partId));
  const rootOffsets = new Map<string, GeoPoint>();
  const roots = parts.filter((p) => !attachedIds.has(p.id));
  if (roots.length <= 1) {
    if (roots[0]) rootOffsets.set(roots[0].id, { x: 0, y: 0, z: 0 });
  } else {
    const ext = roots.map((p) => {
      const s = scaleOf(indexOf.get(p.id)!);
      return { id: p.id, r: Math.max(0.6, partMaxRadius(getMetrics(p.id)) * s) };
    });
    const total = ext.reduce((sum, e) => sum + e.r * 2, 0) + (ext.length - 1) * 1.2;
    let x = -total / 2;
    for (const e of ext) {
      rootOffsets.set(e.id, { x: x + e.r, y: 0, z: 0 });
      x += e.r * 2 + 1.2;
    }
  }

  const resolving = new Set<string>();
  const resolve = (id: string): Placement => {
    const cached = out.get(id);
    if (cached) return cached;
    const part = byId.get(id);
    if (!part) return { offset: { x: 0, y: 0, z: 0 } };
    const att = attachByPart.get(id);
    if (!att || !byId.has(att.toPartId) || att.toPartId === id || resolving.has(id)) {
      const placement: Placement = { offset: rootOffsets.get(id) ?? { x: 0, y: 0, z: 0 } };
      out.set(id, placement);
      return placement;
    }
    resolving.add(id);
    const parent = resolve(att.toPartId);
    const parentMetrics = getMetrics(att.toPartId);
    const parentScale = scaleOf(indexOf.get(att.toPartId)!);
    const childMetrics = getMetrics(id);
    const childScale = scaleOf(indexOf.get(id)!);
    let pm = parentMetrics.get(att.toRound);
    if (!pm) {
      // 圈号超出范围兜底：取父部件最接近底部的圈
      let best: RingMetrics | undefined;
      for (const m of parentMetrics.values()) if (!best || m.y < best.y) best = m;
      pm = best;
    }
    if (!pm) {
      resolving.delete(id);
      const placement: Placement = { offset: parent.offset, attach: att };
      out.set(id, placement);
      return placement;
    }
    const ringWorldY = parent.offset.y + pm.y * parentScale;
    const ringR = pm.rx * parentScale;
    const ringH = pm.h * parentScale;
    // 子部件尺寸：顶部（第 1 圈）半径用于贴合，最大半径用于侧面/正面挂件的伸出量
    const firstM = childMetrics.get(Math.min(...childMetrics.keys()));
    const topR = (firstM?.rx ?? 0.5) * childScale;
    let childMaxR = 0;
    for (const m of childMetrics.values()) childMaxR = Math.max(childMaxR, m.rx, m.flat ? Math.abs(m.z) + 0.5 : 0);
    childMaxR *= childScale;
    childMaxR = Math.max(childMaxR, topR);

    // 每个部件的局部坐标：第 1 圈（起针处）在 y≈0，向下生长到 y≈-childH。
    const firstKey = Math.min(...childMetrics.keys());
    const lastKey = Math.max(...childMetrics.keys());
    const firstRing = childMetrics.get(firstKey)!;
    const lastRing = childMetrics.get(lastKey)!;
    const childTopLocal = (firstRing.y + firstRing.h / 2) * childScale;
    const childBottomLocal = (lastRing.y - lastRing.h * 0.5) * childScale;
    // 侧面/正面挂件：子部件的竖向中点对齐到父圈高度，缝在第几圈就挂在第几圈
    const childCenterLocal = (childTopLocal + childBottomLocal) / 2;
    let offset: GeoPoint = { x: parent.offset.x, y: parent.offset.y, z: parent.offset.z };
    switch (att.place) {
      case 'top': {
        // 子部件底部（收口处）落在父圈上方：让子部件最底部的 y 贴到父圈顶部
        const targetY = ringWorldY + ringH * 0.42;
        offset = {
          x: parent.offset.x,
          y: targetY - childBottomLocal,
          z: parent.offset.z,
        };
        break;
      }
      case 'bottom': {
        // 子部件顶部（第 1 圈）接在父圈下方
        offset = {
          x: parent.offset.x,
          y: ringWorldY - ringH * 0.42 - childTopLocal,
          z: parent.offset.z,
        };
        break;
      }
      case 'front': {
        offset = {
          x: parent.offset.x,
          y: ringWorldY - childCenterLocal,
          z: parent.offset.z + ringR * 0.92 + childMaxR * 0.55,
        };
        break;
      }
      case 'back': {
        offset = {
          x: parent.offset.x,
          y: ringWorldY - childCenterLocal,
          z: parent.offset.z - ringR * 0.92 - childMaxR * 0.55,
        };
        break;
      }
      case 'side-l':
      case 'side-r': {
        const dir = att.place === 'side-l' ? -1 : 1;
        offset = {
          x: parent.offset.x + dir * (ringR * 0.88 + childMaxR * 0.62),
          y: ringWorldY - childCenterLocal,
          z: parent.offset.z,
        };
        break;
      }
      case 'cover': {
        // 外罩（帽子/浴巾帽）：默认让罩子的顶部和父部件顶部对齐（同心套上），可再 dy 微调
        offset = {
          x: parent.offset.x,
          y: parent.offset.y,
          z: parent.offset.z,
        };
        break;
      }
    }
    offset = {
      x: offset.x + (att.dx ?? 0),
      y: offset.y + (att.dy ?? 0),
      z: offset.z + (att.dz ?? 0),
    };
    resolving.delete(id);
    const placement: Placement = {
      offset,
      attach: att,
      joinPoint: { x: parent.offset.x, y: ringWorldY, z: parent.offset.z },
    };
    out.set(id, placement);
    return placement;
  };

  for (const p of parts) resolve(p.id);
  return out;
}
