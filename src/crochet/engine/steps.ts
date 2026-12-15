/**
 * 跟练步骤展开：把任意图解（含括号重复）展开成一针一针的线性步骤 + 每圈开工提示。
 * 零基础用户只需要关心"当前这一针"。
 */
import { STITCHES, type StitchKey } from './stitch';
import type { ParsedPart, Round, Stitch } from './parser';

export interface PracticeStep {
  /** 全局序号（部件内） */
  stepIndex: number;
  round: number;
  /** 本圈第几针（0 起） */
  index: number;
  key: StitchKey;
  color: string;
  colorName: string;
  targetStart: number;
  targetEnd: number;
  sourceRound: number | null;
  sourceLabel: string;
  repeat: { index: number; total: number } | null;
  /** 本圈总针数 */
  roundTotal: number;
  /** 是否本圈起点 */
  isRoundStart: boolean;
  /** 是否本圈终点 */
  isRoundEnd: boolean;
  /** 该针法在该部件中第一次出现 */
  isNewStitch: boolean;
  flat: boolean;
}

export interface RoundIntro {
  round: number;
  /** 开工提示（可能多条） */
  hints: string[];
  /** 是否需要先钩起立针/引拔结圈 */
  startKind: 'magic-ring' | 'chain-start' | 'turn' | 'chain-turn' | 'continue' | 'working-in-round';
}

export function expandSteps(parsed: ParsedPart): PracticeStep[] {
  const steps: PracticeStep[] = [];
  const seen = new Set<StitchKey>();
  let counter = 0;
  const sorted = [...parsed.rounds].sort((a, b) => a.n - b.n);
  for (const r of sorted) {
    const total = r.stitches.length;
    r.stitches.forEach((s, idx) => {
      const isNew = !seen.has(s.key);
      if (isNew) seen.add(s.key);
      steps.push({
        stepIndex: counter++,
        round: r.n,
        index: idx,
        key: s.key,
        color: s.color,
        colorName: s.colorName,
        targetStart: s.targetStart,
        targetEnd: s.targetEnd,
        sourceRound: s.targetStart >= 0 ? r.n - 1 : null,
        sourceLabel: s.sourceLabel,
        repeat: s.repeat,
        roundTotal: total,
        isRoundStart: idx === 0,
        isRoundEnd: idx === total - 1,
        isNewStitch: isNew,
        flat: r.flat,
      });
    });
  }
  return steps;
}

/** 每圈开工提示：起针教学 / 立针 / 引拔结圈 / 翻面。 */
export function roundIntro(parsed: ParsedPart, round: number): RoundIntro {
  const r = parsed.byRound[round];
  const prev = parsed.byRound[round - 1];
  const hints: string[] = [];
  if (!r) return { round, hints: [], startKind: 'continue' };

  const first = r.stitches[0];
  const allChain = r.stitches.every((s) => s.key === 'CH');
  const hasChain = first?.key === 'CH';

  if (round === 1 || !prev) {
    if (allChain) {
      hints.push(`锁针起针：先钩 ${r.total} 个锁针（CH），再翻到背面从倒数第 2 个锁针开始钩`);
      if (r.flat) hints.push('这是片钩的第 1 行，每行结束要翻面');
      return { round, hints, startKind: 'chain-start' };
    }
    if (hasChain) {
      hints.push(`锁针起针：先钩 ${r.stitches.filter((s) => s.key === 'CH').length} 个锁针打底`);
      return { round, hints, startKind: 'chain-start' };
    }
    if (r.flat) {
      hints.push('片钩：先钩锁针起针，再按本行针目钩');
      return { round, hints, startKind: 'chain-start' };
    }
    hints.push(`环形起针（魔术圈）：在手指上的线圈里钩 ${r.total} 针，钩完拉紧线头收成小圈`);
    hints.push('小提示：环起比锁针起针更不容易留洞，新手推荐先看针法卡里的「魔术圈」演示');
    return { round, hints, startKind: 'magic-ring' };
  }

  if (r.flat) {
    if (hasChain) {
      hints.push(`翻面片钩：先钩 ${r.stitches.filter((s) => s.key === 'CH').length} 个锁针作为起立针`);
      return { round, hints, startKind: 'chain-turn' };
    }
    if (prev.flat) {
      hints.push('翻面：把织片翻到背面，准备钩这一行');
      return { round, hints, startKind: 'turn' };
    }
  }
  if (hasChain && prev && !prev.flat) {
    hints.push(`先钩 ${r.stitches.filter((s) => s.key === 'CH').length} 个锁针作为起立针，再继续钩`);
    return { round, hints, startKind: 'chain-turn' };
  }
  if (prev.total !== prev.stitches.length) {
    // noop
  }
  return { round, hints, startKind: 'continue' };
}

/** 把一针的目标描述成零基础能懂的话 */
export function describeStep(step: PracticeStep): { title: string; lines: string[] } {
  const def = STITCHES[step.key];
  const title = `${def.symbol} ${def.zh}`;
  const lines: string[] = [];
  const prevRound = step.sourceRound;
  if (step.key === 'CH') {
    lines.push('绕线拉出，形成一个小辫子（锁针）');
    return { title, lines };
  }
  if (prevRound === null || step.targetStart < 0) {
    lines.push(step.round === 1 ? '在起针的线圈里入针' : '在第一圈的锁针里入针');
  } else if (step.targetStart === step.targetEnd) {
    lines.push(`插入上一圈（第 ${prevRound} 圈）的第 ${step.targetStart + 1} 针——从针目上方的两条辫子下面穿过去`);
  } else {
    lines.push(`依次插入上一圈的 ${step.targetStart + 1}～${step.targetEnd + 1} 针（共 ${step.targetEnd - step.targetStart + 1} 针）`);
  }
  if (step.key === 'V') {
    lines.push('同一个针孔里钩 2 个短针：先正常钩 1 个短针，再在同一个针孔里再钩 1 个短针');
  } else if (step.key === 'W') {
    lines.push('同一个针孔里钩 3 个短针');
  } else if (step.key === 'A') {
    lines.push('两针并一针：在第 1 针里拉出线圈不完成，在第 2 针里再拉出线圈，最后绕线一次收掉 3 个线圈');
  } else if (step.key === 'M') {
    lines.push('三针并一针：三针各拉出一个线圈，最后绕线一次收掉 4 个线圈');
  } else if (step.key === 'T') {
    lines.push('钩针先绕线，入针拉出线圈（钩针上 3 个线圈），绕线一次收掉全部 3 个线圈');
  } else if (step.key === 'F') {
    lines.push('钩针先绕线，入针拉出线圈（钩针上 3 个线圈），绕线收掉 2 个，再绕线收掉剩下 2 个');
  } else if (step.key === 'E') {
    lines.push('钩针绕两次线，入针拉出后分三次收掉线圈');
  } else if (step.key === 'SS') {
    lines.push('入针，绕线拉出，直接穿过钩针上原有的线圈（不绕线收针）');
  } else if (step.key === 'PUFF' || step.key === 'BOB' || step.key === 'POP') {
    lines.push('同一个针孔里反复绕线拉出几次长线圈，最后一次绕线收掉全部线圈，形成一个立体小鼓包');
  } else {
    lines.push('正常钩 1 个短针：入针、绕线拉出（钩针上 2 个线圈）、绕线一次收掉这 2 个线圈');
  }
  return { title, lines };
}

/** 从文本里找到当前步骤所在的圈/列，用于编辑器高亮 */
export function stepToTextRange(parsed: ParsedPart, round: number, index: number): { line: number; col: number; length: number } | null {
  const r = parsed.byRound[round];
  if (!r) return null;
  const s: Stitch | undefined = r.stitches[index];
  if (!s) return null;
  return { line: r.line - 1, col: s.col, length: 1 };
}

/** 某圈里每种针法的说明（图例用） */
export function roundLegend(r: Round): { key: StitchKey; count: number }[] {
  const map = new Map<StitchKey, number>();
  for (const s of r.stitches) map.set(s.key, (map.get(s.key) ?? 0) + 1);
  return [...map.entries()].map(([key, count]) => ({ key, count }));
}
