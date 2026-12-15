/** 钩织文档模型：作品 = 多个部件，每个部件是一段文本图解；颜色表全局共用。 */
import { STITCHES, type StitchKey } from './stitch';
import { parsePattern, type ParsedPart, type Round } from './parser';
import type { Attach } from './attach';

export interface YarnColor {
  name: string;
  hex: string;
}

export interface CrochetPart {
  id: string;
  name: string;
  /** 文本图解 */
  text: string;
  /** 从第几圈起是往返片钩（可选） */
  flatFrom?: number | null;
}

export interface CrochetDoc {
  title: string;
  colors: YarnColor[];
  parts: CrochetPart[];
  /** 部件之间的缝合/连接关系（决定 3D 自动摆位） */
  attaches?: Attach[];
  notes?: string;
  /** 预计材料 */
  hook?: string;
  yarnSpec?: string;
}

export const DEFAULT_COLORS: YarnColor[] = [
  { name: '奶黄', hex: '#F2C75C' },
  { name: '米白', hex: '#F4EBDD' },
  { name: '浅粉', hex: '#F2A7B8' },
  { name: '薄荷', hex: '#8FCBB0' },
  { name: '天蓝', hex: '#8FB8E8' },
  { name: '可可', hex: '#8B5E3C' },
];

export function docColorMap(doc: CrochetDoc): Record<string, string> {
  const m: Record<string, string> = {};
  for (const c of doc.colors) m[c.name.trim().toLowerCase()] = c.hex;
  return m;
}

export function docDefaultColor(doc: CrochetDoc): string {
  return doc.colors[0]?.hex ?? '#E3C27A';
}

export interface PartAnalysis {
  part: CrochetPart;
  parsed: ParsedPart;
}

export function analyzePart(part: CrochetPart, doc: CrochetDoc): PartAnalysis {
  const flatSet = part.flatFrom ? new Set<number>() : undefined;
  if (flatSet && part.flatFrom) {
    for (let n = part.flatFrom; n < part.flatFrom + 400; n++) flatSet.add(n);
  }
  const parsed = parsePattern(part.text, { colorMap: docColorMap(doc), defaultColor: docDefaultColor(doc) }, flatSet);
  return { part, parsed };
}

export interface DocStats {
  rounds: number;
  stitches: number;
  errors: number;
  warns: number;
  /** hex → 用量（针数） */
  usage: { hex: string; count: number }[];
  /** 每种针法出现次数 */
  stitchCount: Record<string, number>;
  totalRounds: number;
}

export function computeDocStats(_doc: CrochetDoc, analyses: PartAnalysis[]): DocStats {
  let rounds = 0;
  let stitches = 0;
  let errors = 0;
  let warns = 0;
  const hexCount = new Map<string, number>();
  const stitchCount: Record<string, number> = {};
  for (const a of analyses) {
    rounds += a.parsed.rounds.length;
    stitches += a.parsed.totalStitches;
    for (const d of a.parsed.diagnostics) {
      if (d.severity === 'error') errors++;
      else warns++;
    }
    for (const r of a.parsed.rounds) {
      for (const s of r.stitches) {
        hexCount.set(s.color, (hexCount.get(s.color) ?? 0) + 1);
        stitchCount[s.key] = (stitchCount[s.key] ?? 0) + 1;
      }
    }
  }
  const usage = [...hexCount.entries()].map(([hex, count]) => ({ hex, count })).sort((a, b) => b.count - a.count);
  return { rounds, stitches, errors, warns, usage, stitchCount, totalRounds: rounds };
}

/** 估算用线克数：以短针 4 股牛奶棉粗线为基准，每针约 0.11g（长针等按 loops 放大）。 */
export function estimateGrams(stats: DocStats): number {
  let g = 0;
  for (const [key, count] of Object.entries(stats.stitchCount)) {
    const def = STITCHES[key as StitchKey];
    g += count * 0.1 * (def ? 0.65 + 0.35 * def.loops : 1);
  }
  return Math.round(g);
}

export function createBlankPart(idx: number): CrochetPart {
  return {
    id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    name: idx === 0 ? '主体' : `部件${idx + 1}`,
    text: 'R1: 6X (6)\nR2: 6V (12)\nR3: (X, V)*6 (18)\nR4: (2X, V)*6 (24)\nR5: (3X, V)*6 (30)',
    flatFrom: null,
  };
}

// ---------- 序列化 ----------

export interface SerializedDoc {
  v: 1;
  kind: 'yuzaki-crochet';
  title: string;
  colors: YarnColor[];
  parts: CrochetPart[];
  attaches?: Attach[];
  notes?: string;
  hook?: string;
  yarnSpec?: string;
}

export function serializeCrochetDoc(doc: CrochetDoc): SerializedDoc {
  return {
    v: 1,
    kind: 'yuzaki-crochet',
    title: doc.title,
    colors: doc.colors,
    parts: doc.parts,
    attaches: doc.attaches && doc.attaches.length ? doc.attaches : undefined,
    notes: doc.notes,
    hook: doc.hook,
    yarnSpec: doc.yarnSpec,
  };
}

export function deserializeCrochetDoc(json: unknown): { doc?: CrochetDoc; error?: string } {
  if (!json || typeof json !== 'object') return { error: '文件内容不是有效的工程文件' };
  const o = json as Partial<SerializedDoc>;
  if (o.kind !== 'yuzaki-crochet' || !Array.isArray(o.parts)) return { error: '这不是玉琦钩织工作台导出的 .json 工程文件' };
  const parts: CrochetPart[] = o.parts
    .filter((p) => p && typeof p === 'object')
    .map((p, i) => ({
      id: typeof p.id === 'string' ? p.id : 'p' + i,
      name: typeof p.name === 'string' ? p.name : `部件${i + 1}`,
      text: typeof p.text === 'string' ? p.text : '',
      flatFrom: typeof p.flatFrom === 'number' ? p.flatFrom : null,
    }));
  if (!parts.length) return { error: '工程文件里没有部件' };
  const colors: YarnColor[] = Array.isArray(o.colors) && o.colors.length ? o.colors.filter((c) => c && typeof c.hex === 'string').map((c) => ({ name: String(c.name ?? ''), hex: c.hex })) : DEFAULT_COLORS;
  const partIds = new Set(parts.map((p) => p.id));
  const validPlaces = new Set(['top', 'bottom', 'front', 'back', 'side-l', 'side-r', 'cover']);
  const attaches: Attach[] = Array.isArray(o.attaches)
    ? o.attaches
        .filter((a) => a && typeof a === 'object' && partIds.has(a.partId) && partIds.has(a.toPartId) && validPlaces.has(a.place) && typeof a.toRound === 'number')
        .map((a) => ({
          partId: a.partId,
          toPartId: a.toPartId,
          toRound: Math.max(1, Math.round(a.toRound)),
          place: a.place,
          dx: typeof a.dx === 'number' ? a.dx : undefined,
          dy: typeof a.dy === 'number' ? a.dy : undefined,
          dz: typeof a.dz === 'number' ? a.dz : undefined,
          label: typeof a.label === 'string' ? a.label : undefined,
        }))
    : [];
  return {
    doc: {
      title: typeof o.title === 'string' ? o.title : '未命名作品',
      colors,
      parts,
      attaches: attaches.length ? attaches : undefined,
      notes: typeof o.notes === 'string' ? o.notes : undefined,
      hook: typeof o.hook === 'string' ? o.hook : undefined,
      yarnSpec: typeof o.yarnSpec === 'string' ? o.yarnSpec : undefined,
    },
  };
}

// ---------- 文本 ↔ 结构化（导出用） ----------

/** 把一圈的针目重新写成文本（压缩连续相同针法为 6X / 3(X,V) 形式，保持可读）。 */
export function roundToText(round: Round): string {
  const tokens: string[] = [];
  for (const s of round.stitches) {
    const sym = STITCHES[s.key].symbol;
    const color = s.colorName ? `[${s.colorName}]` : '';
    const t = sym + color;
    if (tokens.length && tokens[tokens.length - 1] === t) continue;
    tokens.push(t);
  }
  // 简单压缩连续相同
  const parts: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    let j = i;
    while (j < tokens.length && tokens[j] === tokens[i]) j++;
    const n = j - i;
    parts.push(n > 1 ? `${n}${tokens[i]}` : tokens[i]);
    i = j;
  }
  return parts.join(', ');
}

export function exportPatternText(doc: CrochetDoc, analyses: PartAnalysis[]): string {
  const out: string[] = [];
  out.push(`# ${doc.title}`);
  if (doc.hook || doc.yarnSpec) out.push([doc.hook && `钩针 ${doc.hook}`, doc.yarnSpec && `线材 ${doc.yarnSpec}`].filter(Boolean).join(' · '));
  out.push('');
  for (const a of analyses) {
    out.push(`## ${a.part.name}`);
    for (const r of a.parsed.rounds) {
      const flat = r.flat ? '（片钩）' : '';
      out.push(`R${r.n}: ${r.raw} (${r.total})${flat}`);
    }
    out.push('');
  }
  if (doc.notes) {
    out.push('## 备注');
    out.push(doc.notes);
    out.push('');
  }
  return out.join('\n');
}
