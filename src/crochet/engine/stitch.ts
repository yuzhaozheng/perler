/** 针法定义表：文本图解、跟练步骤、3D 渲染、针法卡共用同一份声明。 */

export type StitchKey = 'X' | 'V' | 'A' | 'W' | 'M' | 'T' | 'F' | 'E' | 'SS' | 'CH' | 'PUFF' | 'POP' | 'BOB';

export interface StitchDef {
  key: StitchKey;
  /** 中文圈图解记法符号 */
  symbol: string;
  zh: string;
  /** 英文名 */
  en: string;
  /** US 英文缩写 */
  us: string;
  /** 图解显示色 */
  color: string;
  /** 吃进上一圈几针（入针孔数） */
  consumes: number;
  /** 计入成针数的针数（V 记 2 针） */
  produces: number;
  /** 3D 线圈绕的圈数（用于视觉高度/大小） */
  loops: number;
  /** 是否属于加/减针（统计与 3D 形态用） */
  kind: 'basic' | 'inc' | 'dec' | 'chain' | 'texture';
  /** 针法卡一句话口诀 */
  mantra: string;
}

export const STITCHES: Record<StitchKey, StitchDef> = {
  X: { key: 'X', symbol: 'X', zh: '短针', en: 'single crochet', us: 'sc', color: '#5B9A68', consumes: 1, produces: 1, loops: 1, kind: 'basic', mantra: '入针、绕线拉出、绕线收掉两个线圈' },
  V: { key: 'V', symbol: 'V', zh: '短针加针', en: 'single crochet increase', us: 'inc', color: '#2F9C95', consumes: 1, produces: 2, loops: 2, kind: 'inc', mantra: '同一个针孔里钩 2 个短针' },
  A: { key: 'A', symbol: 'A', zh: '短针减针', en: 'single crochet decrease', us: 'dec', color: '#E07A3C', consumes: 2, produces: 1, loops: 1, kind: 'dec', mantra: '两针并一针：各拉出一个线圈，再一起收掉' },
  W: { key: 'W', symbol: 'W', zh: '一孔三短针', en: '3 sc in one stitch', us: '3sc', color: '#3E8FB0', consumes: 1, produces: 3, loops: 3, kind: 'inc', mantra: '同一个针孔里钩 3 个短针' },
  M: { key: 'M', symbol: 'M', zh: '三针并一针', en: '3 sc decrease', us: 'sc3tog', color: '#C9594E', consumes: 3, produces: 1, loops: 1, kind: 'dec', mantra: '三针各拉出一个线圈，再一起收掉' },
  T: { key: 'T', symbol: 'T', zh: '中长针', en: 'half double crochet', us: 'hdc', color: '#8A74C9', consumes: 1, produces: 1, loops: 2, kind: 'basic', mantra: '先绕线入针，拉出后一次收掉 3 个线圈' },
  F: { key: 'F', symbol: 'F', zh: '长针', en: 'double crochet', us: 'dc', color: '#4A78C2', consumes: 1, produces: 1, loops: 3, kind: 'basic', mantra: '绕线入针，分两次收掉线圈' },
  E: { key: 'E', symbol: 'E', zh: '长长针', en: 'treble crochet', us: 'tr', color: '#35609E', consumes: 1, produces: 1, loops: 4, kind: 'basic', mantra: '绕两次线入针，分三次收掉线圈' },
  SS: { key: 'SS', symbol: 'SS', zh: '引拔针', en: 'slip stitch', us: 'sl st', color: '#A08C7A', consumes: 1, produces: 1, loops: 1, kind: 'basic', mantra: '入针绕线拉出，直接穿过钩针上的线圈' },
  CH: { key: 'CH', symbol: 'CH', zh: '锁针', en: 'chain', us: 'ch', color: '#C9A227', consumes: 0, produces: 1, loops: 1, kind: 'chain', mantra: '绕线拉出，形成一个小辫子' },
  PUFF: { key: 'PUFF', symbol: '泡芙', zh: '泡芙针', en: 'puff stitch', us: 'puff', color: '#D0679A', consumes: 1, produces: 1, loops: 4, kind: 'texture', mantra: '同一针孔反复绕线拉出几次，最后一次收掉全部线圈' },
  POP: { key: 'POP', symbol: '爆米花', zh: '爆米花针', en: 'popcorn stitch', us: 'pc', color: '#D0679A', consumes: 1, produces: 1, loops: 5, kind: 'texture', mantra: '同一针孔钩几针长针，再在顶上一针引拔收拢成球' },
  BOB: { key: 'BOB', symbol: '枣形', zh: '枣形针', en: 'bobble stitch', us: 'bobble', color: '#D0679A', consumes: 1, produces: 1, loops: 4, kind: 'texture', mantra: '同一针孔钩几针未完成长针，最后一次收掉全部线圈' },
};

export const STITCH_KEYS = Object.keys(STITCHES) as StitchKey[];

/** 文本里可识别的符号别名（大小写不敏感）。 */
export const STITCH_ALIASES: Record<string, StitchKey> = {
  x: 'X',
  sc: 'X',
  v: 'V',
  inc: 'V',
  a: 'A',
  dec: 'A',
  w: 'W',
  m: 'M',
  t: 'T',
  hdc: 'T',
  f: 'F',
  dc: 'F',
  e: 'E',
  tr: 'E',
  ss: 'SS',
  sl: 'SS',
  ch: 'CH',
  puff: 'PUFF',
  pop: 'POP',
  pc: 'POP',
  bobble: 'BOB',
  bob: 'BOB',
};

export function defOf(key: StitchKey): StitchDef {
  return STITCHES[key];
}
