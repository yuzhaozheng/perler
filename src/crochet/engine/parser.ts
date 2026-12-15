/**
 * 文本图解解析器。
 * 支持：R1: 6X (6) / R2: 6V (12) / R3: (X, V)*6 (18) / (X, V) × 6 / 3(X,V) / X*6 / 一针多色 X[粉]
 * 逐行解析，错误给出行列；锚点（入针到上一圈哪几针）在这里一次性算好，供逐针面板、3D、跟练共用。
 */
import { STITCHES, STITCH_ALIASES, type StitchKey } from './stitch';

export interface Diagnostic {
  line: number;
  col: number;
  message: string;
  severity: 'error' | 'warn';
}

export interface RepeatRef {
  /** 当前是第几组（1 起） */
  index: number;
  /** 这一组一共重复几次 */
  total: number;
}

export interface Stitch {
  key: StitchKey;
  /** 解析到的颜色名（或 #hex），无则空串 */
  colorName: string;
  color: string;
  round: number;
  /** 在本圈中的第几针（0 起，按"成针"计） */
  index: number;
  /** 入针的上一圈起始针 index（0 起；-1 = 无上一圈，如环起） */
  targetStart: number;
  /** 入针跨度结束的上一圈针 index（单孔则为同一个值） */
  targetEnd: number;
  /** 生成这一针的来源针 key，如 "R11-21"；空 = 无来源 */
  sourceLabel: string;
  repeat: RepeatRef | null;
  /** 文本里从哪一列开始（高亮定位用） */
  col: number;
}

export interface Round {
  n: number;
  line: number;
  /** 行首文案（去掉 R 编号） */
  raw: string;
  stitches: Stitch[];
  /** 本圈成针总数 */
  total: number;
  /** 手写声明的总数，若写了的话 */
  claimed: number | null;
  /** 往返片钩：本圈是翻转面钩的行 */
  flat: boolean;
}

export interface ParsedPart {
  rounds: Round[];
  diagnostics: Diagnostic[];
  /** 以圈号索引（1 起，0 位空） */
  byRound: (Round | undefined)[];
  /** 总成针数 */
  totalStitches: number;
}

export interface ParseOptions {
  /** 颜色名 → hex */
  colorMap?: Record<string, string>;
  /** 默认颜色 hex（无颜色标注时） */
  defaultColor?: string;
}

interface RawToken {
  key: StitchKey;
  colorName: string;
  col: number;
  /** 该 token 被展开后属于哪个重复组 */
  repeat: RepeatRef | null;
}

function closeFor(open: string): string {
  if (open === '(' || open === '（') return ')';
  if (open === '[' || open === '【') return ']';
  return ']';
}

function isClose(ch: string, close: string): boolean {
  return ch === close || (close === ')' && ch === '）') || (close === ']' && ch === '】');
}

function isOpen(ch: string): boolean {
  return ch === '(' || ch === '（' || ch === '[' || ch === '【';
}

function isSep(ch: string): boolean {
  return ch === ',' || ch === '，' || ch === '、' || ch === ';' || ch === '；' || ch === '·';
}

class LineParser {
  private i = 0;
  private readonly src: string;
  private readonly lineNo: number;
  readonly errors: Diagnostic[] = [];
  readonly tokens: RawToken[] = [];

  constructor(src: string, lineNo: number) {
    this.src = src;
    this.lineNo = lineNo;
  }

  private err(col: number, message: string) {
    this.errors.push({ line: this.lineNo, col, message, severity: 'error' });
  }

  private peek(off = 0): string {
    return this.src[this.i + off] ?? '';
  }

  private skipSpace() {
    while (this.i < this.src.length && /\s/.test(this.src[this.i])) this.i++;
  }

  /** 解析整行（已去掉圈号前缀）。返回声明的总数（若有）。 */
  parseLine(): number | null {
    let claimed: number | null = null;
    const len = this.src.length;
    while (this.i < len) {
      this.skipSpace();
      if (this.i >= len) break;
      const c = this.peek();
      if (isSep(c)) {
        this.i++;
        continue;
      }
      // 纯数字括号 = 圈末声明总数
      const decl = /^[(（\[【]\s*(\d+)\s*(?:针)?\s*[)）\]】]/.exec(this.src.slice(this.i));
      if (decl) {
        claimed = Number(decl[1]);
        this.i += decl[0].length;
        continue;
      }
      if (isOpen(c)) {
        const grp = this.readGroup(false);
        for (const t of grp.tokens) this.tokens.push(t);
        continue;
      }
      const start = this.i;
      const count = this.readCount();
      this.skipSpace();
      if (isOpen(this.peek())) {
        // 3(X, V) 这种"次数 + 分组"写法
        const grp = this.readGroup(false);
        this.expandGroup(grp.tokens, count ?? 1);
        continue;
      }
      const key = this.readStitch();
      if (!key) {
        this.err(start, `看不懂这里的「${this.src.slice(start, start + 6).trim()}」`);
        this.i = Math.max(this.i, start + 1);
        while (this.i < len && !isSep(this.peek()) && !isOpen(this.peek()) && !/[\s)）\]】]/.test(this.peek())) this.i++;
        continue;
      }
      const colorName = this.readColorTag();
      const rep = this.readRepeat();
      const times = rep ?? count ?? 1;
      for (let k = 0; k < times; k++) {
        this.tokens.push({ key, colorName, col: start, repeat: rep !== null ? { index: k + 1, total: rep } : null });
      }
    }
    this.skipSpace();
    if (this.i < len) {
      this.err(this.i, `多余的字符「${this.src.slice(this.i, this.i + 8)}」`);
    }
    return claimed;
  }

  /** 读取一个 ( ... )[*n] 分组。 */
  private readGroup(expectCount: boolean): { tokens: RawToken[]; start: number } {
    const start = this.i;
    const open = this.peek();
    this.i++;
    const inner = this.parseInner(closeFor(open));
    if (!isClose(this.peek(), closeFor(open))) {
      this.err(start, '括号没有配对');
      return { tokens: [], start };
    }
    this.i++;
    const rep = this.readRepeat();
    let total = rep ?? 1;
    if (expectCount) {
      const cnt = this.readCount();
      if (cnt !== null) total = cnt;
    }
    // 自己已经带重复组的 token（内联的 X*3 等）只原样复制，不再叠一层分组
    const hasInnerRepeat = inner.some((t) => t.repeat !== null);
    if (hasInnerRepeat || total <= 1) return { tokens: inner.map((t) => ({ ...t })), start };
    return { tokens: this.expandList(inner, total), start };
  }

  private expandList(list: RawToken[], total: number): RawToken[] {
    if (total <= 1) return list;
    const out: RawToken[] = [];
    for (let r = 1; r <= total; r++) {
      for (const t of list) out.push({ ...t, repeat: { index: r, total } });
    }
    return out;
  }

  private expandGroup(tokens: RawToken[], total: number) {
    if (total <= 1) {
      for (const t of tokens) this.tokens.push(t);
      return;
    }
    // 3(X, V)×2：外层次数 × 内层重复次数，合成连续组号
    const innerTotal = tokens.find((t) => t.repeat !== null)?.repeat?.total ?? 1;
    const grand = total * innerTotal;
    for (let k = 0; k < total; k++) {
      for (const t of tokens) {
        const r = t.repeat ? k * innerTotal + t.repeat.index : k + 1;
        this.tokens.push({ ...t, repeat: { index: r, total: grand } });
      }
    }
  }

  /** 解析括号内部序列（支持嵌套括号）。 */
  private parseInner(close: string): RawToken[] {
    const out: RawToken[] = [];
    const len = this.src.length;
    while (this.i < len) {
      this.skipSpace();
      if (this.i >= len) break;
      const c = this.peek();
      if (isClose(c, close)) break;
      if (isSep(c)) {
        this.i++;
        continue;
      }
      if (isOpen(c)) {
        // 嵌套分组 ( (X, V)*2, W )*3
        const start = this.i;
        const open = c;
        this.i++;
        const inner = this.parseInner(closeFor(open));
        if (!isClose(this.peek(), closeFor(open))) {
          this.err(start, '括号没有配对');
          break;
        }
        this.i++;
        const rep = this.readRepeat() ?? 1;
        const hasInnerRepeat = inner.some((t) => t.repeat !== null);
        out.push(...(hasInnerRepeat ? inner : this.expandList(inner, rep)));
        continue;
      }
      const start = this.i;
      const count = this.readCount();
      this.skipSpace();
      const key = this.readStitch();
      if (!key) {
        this.err(start, `看不懂括号里的「${this.src.slice(start, start + 6).trim()}」`);
        this.i = Math.max(this.i, start + 1);
        while (this.i < len && !isSep(this.peek()) && !isOpen(this.peek()) && !/[\s)）\]】]/.test(this.peek())) this.i++;
        continue;
      }
      const colorName = this.readColorTag();
      const rep = this.readRepeat();
      const times = rep ?? count ?? 1;
      for (let k = 0; k < times; k++) {
        out.push({ key, colorName, col: start, repeat: rep !== null ? { index: k + 1, total: rep } : null });
      }
    }
    return out;
  }

  private readCount(): number | null {
    this.skipSpace();
    let j = this.i;
    while (j < this.src.length && /\d/.test(this.src[j])) j++;
    if (j === this.i) return null;
    const n = Number(this.src.slice(this.i, j));
    this.i = j;
    return n;
  }

  private readStitch(): StitchKey | null {
    const m = /^[A-Za-z]+/.exec(this.src.slice(this.i));
    if (!m) return null;
    const word = m[0];
    const full = STITCH_ALIASES[word.toLowerCase()];
    if (full) {
      this.i += word.length;
      return full;
    }
    // 连写的单字母针法：XV → X, V
    const first = STITCH_ALIASES[word[0].toLowerCase()];
    if (first) {
      this.i += 1;
      return first;
    }
    return null;
  }

  private readColorTag(): string {
    this.skipSpace();
    const c = this.peek();
    if (c === '[' || c === '{' || c === '【') {
      const close = c === '[' ? ']' : c === '{' ? '}' : '】';
      const end = this.src.indexOf(close, this.i + 1);
      if (end < 0) return '';
      const inner = this.src.slice(this.i + 1, end).trim();
      if (/^#[0-9a-fA-F]{3,8}$/.test(inner) || (inner && inner.length <= 12 && !/^\d+$/.test(inner))) {
        this.i = end + 1;
        return inner;
      }
    }
    return '';
  }

  private readRepeat(): number | null {
    this.skipSpace();
    const rest = this.src.slice(this.i);
    let m = /^[*＊×xX]\s*(\d+)/.exec(rest);
    if (m) {
      this.i += m[0].length;
      return Math.max(1, Number(m[1]));
    }
    m = /^重复\s*(\d+)\s*次/.exec(rest);
    if (m) {
      this.i += m[0].length;
      return Math.max(1, Number(m[1]));
    }
    return null;
  }
}

/** 去掉行首圈号前缀，返回 { n | null, body, offset }。 */
function stripRoundPrefix(line: string): { n: number | null; body: string; offset: number } {
  const m = /^\s*(?:R|r|第)?\s*(\d+)\s*(?:圈|行)?\s*[:：\-—]?\s*/.exec(line);
  if (m && (/(?:R|r|第)/.test(m[0]) || /[:：]/.test(m[0]))) {
    return { n: Number(m[1]), body: line.slice(m[0].length), offset: m[0].length };
  }
  return { n: null, body: line, offset: 0 };
}

/**
 * 解析单部件文本。
 * `flatRoundNums`: 哪些圈按往返片钩（默认不片钩）。
 */
export function parsePattern(text: string, opts: ParseOptions = {}, flatRoundNums?: Set<number>): ParsedPart {
  const colorMap = normalizeColorMap(opts.colorMap ?? {});
  const defaultColor = opts.defaultColor ?? '#E3C27A';
  const lines = text.split(/\r?\n/);
  const diagnostics: Diagnostic[] = [];
  const rounds: Round[] = [];
  let totalStitches = 0;
  let flatMode = false;

  lines.forEach((line, li) => {
    const lineNo = li + 1;
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#')) {
      if (/^#\s*翻面|^#\s*flat/i.test(trimmed)) flatMode = true;
      return;
    }
    let { n, body, offset } = stripRoundPrefix(trimmed);
    if (n === null) {
      n = rounds.length ? Math.max(...rounds.map((r) => r.n)) + 1 : 1;
      offset = 0;
      body = trimmed;
    }
    const prevSame = rounds.find((r) => r.n === n);
    if (prevSame) {
      diagnostics.push({ line: lineNo, col: 1, message: `第 ${n} 圈重复出现（上一次在第 ${prevSame.line} 行）`, severity: 'error' });
      return;
    }
    const lp = new LineParser(body, lineNo);
    const claimed = lp.parseLine();
    for (const e of lp.errors) diagnostics.push({ ...e, col: e.col + offset });
    const prev = rounds.length ? rounds[rounds.length - 1] : null;
    if (prev && n !== prev.n + 1) {
      diagnostics.push({
        line: lineNo,
        col: 1,
        message: n > prev.n + 1 ? `圈号从 ${prev.n} 跳到了 ${n}，中间缺了第 ${prev.n + 1} 圈` : `圈号 ${n} 比上一圈 ${prev.n} 还小，顺序乱了`,
        severity: 'warn',
      });
    }

    const flat = flatMode || (flatRoundNums?.has(n) ?? false);
    const stitches: Stitch[] = [];
    let cursor = 0;
    const prevCount = prev ? prev.stitches.length : 0;
    let outOfRange = false;
    let warnedColor = new Set<string>();

    for (const t of lp.tokens) {
      const def = STITCHES[t.key];
      const colorHex = resolveColor(t.colorName, colorMap, defaultColor);
      if (t.colorName && !colorMap[t.colorName.trim().toLowerCase()] && !/^#/.test(t.colorName) && !warnedColor.has(t.colorName)) {
        warnedColor.add(t.colorName);
        diagnostics.push({ line: lineNo, col: t.col + offset, message: `不认识的颜色「${t.colorName}」，先用默认色代替（可在颜色表里添加）`, severity: 'warn' });
      }
      let targetStart = -1;
      let targetEnd = -1;
      let sourceLabel = '';
      if (prev && prevCount > 0) {
        if (def.consumes === 0) {
          targetStart = Math.min(cursor, prevCount - 1);
          targetEnd = targetStart;
        } else {
          if (cursor + def.consumes - 1 < prevCount) {
            targetStart = cursor;
            targetEnd = cursor + def.consumes - 1;
          } else {
            outOfRange = true;
            targetStart = Math.min(cursor, prevCount - 1);
            targetEnd = prevCount - 1;
          }
          const fromIdx = targetStart + 1;
          const toIdx = targetEnd + 1;
          sourceLabel = def.consumes > 1 ? `R${prev.n}-${fromIdx}~${toIdx}` : `R${prev.n}-${fromIdx}`;
          cursor += def.consumes;
        }
      }
      for (let k = 0; k < def.produces; k++) {
        stitches.push({
          key: t.key,
          colorName: t.colorName,
          color: colorHex,
          round: n,
          index: stitches.length,
          targetStart,
          targetEnd,
          sourceLabel,
          repeat: t.repeat,
          col: t.col + offset,
        });
      }
    }

    if (prev && !flat && lp.tokens.length > 0) {
      if (outOfRange) {
        diagnostics.push({
          line: lineNo,
          col: 1,
          message: `本圈有针找不到入针位置：上一圈只有 ${prevCount} 针，这里却用到了第 ${cursor} 针（多半是少钩了一圈或加针写多了）`,
          severity: 'error',
        });
      } else if (cursor < prevCount) {
        diagnostics.push({
          line: lineNo,
          col: 1,
          message: `上一圈有 ${prevCount} 针，这一圈只用了 ${cursor} 针——还剩 ${prevCount - cursor} 针没用上（漏针了？）`,
          severity: 'warn',
        });
      }
    }

    const total = stitches.length;
    if (claimed !== null && claimed !== total) {
      diagnostics.push({
        line: lineNo,
        col: 1,
        message: `括号里写的是 ${claimed} 针，按这个写法算出来是 ${total} 针`,
        severity: 'error',
      });
    }
    rounds.push({ n, line: lineNo, raw: body.trim(), stitches, total, claimed, flat });
    totalStitches += total;
  });

  rounds.sort((a, b) => a.n - b.n);
  const byRound: (Round | undefined)[] = [];
  for (const r of rounds) byRound[r.n] = r;
  return { rounds, diagnostics, byRound, totalStitches };
}

export function normalizeColorMap(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(map)) out[k.trim().toLowerCase()] = v;
  return out;
}

export function resolveColor(name: string, colorMap: Record<string, string>, defaultColor: string): string {
  if (!name) return defaultColor;
  if (/^#/.test(name)) return name;
  return colorMap[name.trim().toLowerCase()] ?? defaultColor;
}
