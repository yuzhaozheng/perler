import { create } from 'zustand';
import {
  analyzePart,
  computeDocStats,
  createBlankPart,
  deserializeCrochetDoc,
  docColorMap,
  serializeCrochetDoc,
  type CrochetDoc,
  type CrochetPart,
  type DocStats,
  type PartAnalysis,
  type SerializedDoc,
} from '../engine/doc';
import type { Diagnostic } from '../engine/parser';
import { expandSteps, type PracticeStep } from '../engine/steps';
import { CROCHET_SAMPLES } from '../engine/samples';
import type { Attach } from '../engine/attach';
import { loadServerArchive, pushArchiveNow, readLocalCache, saveArchive, writeLocalCache } from '../../auth/storage';

export type CrochetScreen = 'home' | 'edit' | 'practice';

export interface CrochetViewPreset {
  id: string;
  label: string;
  /** 方位角（度）与仰角（度） */
  az: number;
  el: number;
}

export const VIEW_PRESETS: CrochetViewPreset[] = [
  { id: 'front', label: '正面', az: 0, el: 8 },
  { id: 'front-right', label: '右前', az: 45, el: 12 },
  { id: 'right', label: '右侧', az: 90, el: 8 },
  { id: 'back-right', label: '右后', az: 135, el: 12 },
  { id: 'back', label: '背面', az: 180, el: 8 },
  { id: 'back-left', label: '左后', az: 225, el: 12 },
  { id: 'left', label: '左侧', az: 270, el: 8 },
  { id: 'front-left', label: '左前', az: 315, el: 12 },
  { id: 'top', label: '顶面', az: 0, el: 78 },
  { id: 'bottom', label: '底面', az: 0, el: -55 },
];

interface CrochetToast {
  id: number;
  text: string;
  kind: 'info' | 'ok' | 'warn';
}

export interface CrochetState {
  screen: CrochetScreen;
  doc: CrochetDoc;
  /** 当前选中的部件索引 */
  partIndex: number;
  /** 当前查看的圈号 */
  round: number;
  /** 当前选中的针（圈内 index），null = 未选 */
  selected: number | null;
  /** 跟练进度：第几个步骤（相对当前部件） */
  stepIndex: number;
  /** 已学过的针法（全局，弹过卡的不再自动弹） */
  seenStitches: string[];
  /** 针法卡弹窗（手动打开时） */
  cardKey: string | null;
  /** 起头教学弹窗 */
  guideOpen: boolean;
  /** 3D 视角预设 */
  viewPreset: string;
  /** 视角请求序号：每次点击预设 +1，通知 3D 组件切换 */
  viewTick: number;
  /** 选中针变化序号：每次选中/取消选中 +1，通知 3D 重建后重新应用高亮 */
  highlightTick: number;
  /** 计数/检查点弹窗 */
  checkpointRound: number | null;
  toasts: CrochetToast[];
  hasSaved: boolean;
  savedTitle: string;
  /** 导出弹窗 */
  exportOpen: boolean;
  // actions
  goHome: () => void;
  openSample: (id: string) => void;
  newBlank: () => void;
  loadDoc: (doc: CrochetDoc) => void;
  loadProjectJson: (json: unknown) => string | null;
  setTitle: (title: string) => void;
  selectPart: (i: number) => void;
  addPart: () => void;
  removePart: (i: number) => void;
  renamePart: (i: number, name: string) => void;
  setPartText: (i: number, text: string) => void;
  setPartFlatFrom: (i: number, flatFrom: number | null) => void;
  setNotes: (notes: string) => void;
  setColors: (colors: { name: string; hex: string }[]) => void;
  setMaterial: (patch: { hook?: string; yarnSpec?: string }) => void;
  /** 设置某个部件的缝合摆位（追加或覆盖） */
  setAttach: (a: Attach) => void;
  removeAttach: (partId: string) => void;
  selectRound: (n: number) => void;
  selectStitch: (round: number, index: number | null) => void;
  setViewPreset: (id: string) => void;
  enterEdit: () => void;
  enterPractice: (opts?: { round?: number; index?: number }) => void;
  setStep: (i: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  restartRound: () => void;
  openCard: (key: string) => void;
  closeCard: () => void;
  markStitchSeen: (key: string) => void;
  setGuideOpen: (open: boolean) => void;
  setCheckpoint: (round: number | null) => void;
  setExportOpen: (open: boolean) => void;
  toast: (text: string, kind?: CrochetToast['kind']) => void;
  dismissToast: (id: number) => void;
  persist: () => void;
  restore: () => boolean;
  /** 从服务端 SQLite 拉取当前秘钥的存档（本地较旧或本地为空时应用） */
  hydrateFromServer: () => Promise<boolean>;
  saveProjectFile: () => string;
}

const STORAGE_KEY = 'yuzaki-crochet-v1';

interface CrochetArchive {
  doc?: unknown;
  partIndex?: number;
  round?: number;
  stepIndex?: number;
  seenStitches?: string[];
  savedAt?: number;
}

function parseCrochetArchive(
  data: CrochetArchive | null,
): { doc: CrochetDoc; partIndex: number; round: number; stepIndex: number; seenStitches: string[] } | null {
  if (!data || !data.doc) return null;
  const { doc, error } = deserializeCrochetDoc(data.doc);
  if (error || !doc) return null;
  return {
    doc,
    partIndex: Math.max(0, Math.min(data.partIndex ?? 0, doc.parts.length - 1)),
    round: data.round ?? 1,
    stepIndex: data.stepIndex ?? 0,
    seenStitches: Array.isArray(data.seenStitches) ? data.seenStitches : [],
  };
}
let toastSeq = 1;

function freshDoc(): CrochetDoc {
  return {
    title: '未命名作品',
    colors: [
      { name: '奶黄', hex: '#F2C75C' },
      { name: '米白', hex: '#F4EBDD' },
      { name: '浅粉', hex: '#F2A7B8' },
    ],
    parts: [createBlankPart(0)],
  };
}

function cloneDoc(doc: CrochetDoc): CrochetDoc {
  return {
    ...doc,
    colors: doc.colors.map((c) => ({ ...c })),
    parts: doc.parts.map((p) => ({ ...p })),
  };
}

export const useCrochet = create<CrochetState>((set, get) => ({
  screen: 'home',
  doc: freshDoc(),
  partIndex: 0,
  round: 1,
  selected: null,
  stepIndex: 0,
  seenStitches: [],
  cardKey: null,
  guideOpen: false,
  viewPreset: 'front-right',
  viewTick: 0,
  highlightTick: 0,
  checkpointRound: null,
  toasts: [],
  hasSaved: false,
  savedTitle: '',
  exportOpen: false,

  goHome: () => {
    get().persist();
    set({ screen: 'home' });
  },
  openSample: (id) => {
    const s = CROCHET_SAMPLES.find((x) => x.id === id);
    if (!s) return;
    set({
      doc: cloneDoc(s.doc),
      screen: 'edit',
      partIndex: 0,
      round: 1,
      selected: null,
      stepIndex: 0,
      seenStitches: [],
      cardKey: null,
      guideOpen: false,
      exportOpen: false,
    });
  },
  newBlank: () => {
    set({
      doc: freshDoc(),
      screen: 'edit',
      partIndex: 0,
      round: 1,
      selected: null,
      stepIndex: 0,
      seenStitches: [],
      cardKey: null,
      guideOpen: false,
      exportOpen: false,
    });
  },
  loadDoc: (doc) => {
    set({
      doc: cloneDoc(doc),
      screen: 'edit',
      partIndex: 0,
      round: 1,
      selected: null,
      stepIndex: 0,
      seenStitches: [],
      cardKey: null,
      guideOpen: false,
      exportOpen: false,
    });
  },
  loadProjectJson: (json) => {
    const { doc, error } = deserializeCrochetDoc(json);
    if (error || !doc) return error ?? '无法读取工程文件';
    get().loadDoc(doc);
    return null;
  },
  setTitle: (title) => set((s) => ({ doc: { ...s.doc, title } })),
  selectPart: (i) =>
    set((s) => {
      if (i < 0 || i >= s.doc.parts.length) return {};
      return { partIndex: i, round: 1, selected: null, stepIndex: 0 };
    }),
  addPart: () =>
    set((s) => {
      const part = createBlankPart(s.doc.parts.length);
      return { doc: { ...s.doc, parts: [...s.doc.parts, part] }, partIndex: s.doc.parts.length, round: 1, selected: null, stepIndex: 0 };
    }),
  removePart: (i) =>
    set((s) => {
      if (s.doc.parts.length <= 1) return {};
      const parts = s.doc.parts.filter((_, k) => k !== i);
      return {
        doc: { ...s.doc, parts },
        partIndex: Math.min(s.partIndex, parts.length - 1),
        round: 1,
        selected: null,
        stepIndex: 0,
      };
    }),
  renamePart: (i, name) =>
    set((s) => ({ doc: { ...s.doc, parts: s.doc.parts.map((p, k) => (k === i ? { ...p, name } : p)) } })),
  setPartText: (i, text) =>
    set((s) => ({ doc: { ...s.doc, parts: s.doc.parts.map((p, k) => (k === i ? { ...p, text } : p)) } })),
  setPartFlatFrom: (i, flatFrom) =>
    set((s) => ({ doc: { ...s.doc, parts: s.doc.parts.map((p, k) => (k === i ? { ...p, flatFrom } : p)) } })),
  setNotes: (notes) => set((s) => ({ doc: { ...s.doc, notes } })),
  setColors: (colors) => set((s) => ({ doc: { ...s.doc, colors } })),
  setMaterial: (patch) => set((s) => ({ doc: { ...s.doc, ...patch } })),
  setAttach: (a) =>
    set((s) => {
      const rest = (s.doc.attaches ?? []).filter((x) => x.partId !== a.partId);
      return { doc: { ...s.doc, attaches: [...rest, a] } };
    }),
  removeAttach: (partId) =>
    set((s) => {
      const rest = (s.doc.attaches ?? []).filter((x) => x.partId !== partId);
      return { doc: { ...s.doc, attaches: rest.length ? rest : undefined } };
    }),

  selectRound: (n) => set((s) => ({ round: n, selected: null, highlightTick: s.highlightTick + 1 })),
  selectStitch: (round, index) => set((s) => ({ round, selected: index, highlightTick: s.highlightTick + 1 })),
  setViewPreset: (id) => set((s) => ({ viewPreset: id, viewTick: s.viewTick + 1 })),
  enterEdit: () => set({ screen: 'edit' }),
  enterPractice: (opts) => {
    const s = get();
    const analysis = analyzePart(s.doc.parts[s.partIndex], s.doc);
    const steps = expandSteps(analysis.parsed);
    let idx = 0;
    if (opts?.round !== undefined && opts?.index !== undefined) {
      idx = steps.findIndex((st) => st.round === opts.round && st.index === opts.index);
      if (idx < 0) idx = 0;
    } else {
      // 从上次停下的地方继续：clamp 到当前步骤数
      idx = Math.max(0, Math.min(s.stepIndex, Math.max(0, steps.length - 1)));
    }
    const step = steps[idx];
    set({ screen: 'practice', stepIndex: idx, round: step?.round ?? 1, selected: step?.index ?? null });
  },
  setStep: (i) =>
    set((s) => {
      const analysis = analyzePart(s.doc.parts[s.partIndex], s.doc);
      const steps = expandSteps(analysis.parsed);
      const idx = Math.max(0, Math.min(i, Math.max(0, steps.length - 1)));
      const st = steps[idx];
      return { stepIndex: idx, round: st?.round ?? s.round, selected: st ? st.index : null };
    }),
  nextStep: () => get().setStep(get().stepIndex + 1),
  prevStep: () => get().setStep(get().stepIndex - 1),
  restartRound: () => {
    const s = get();
    const analysis = analyzePart(s.doc.parts[s.partIndex], s.doc);
    const steps = expandSteps(analysis.parsed);
    const first = steps.findIndex((st) => st.round === s.round);
    if (first >= 0) get().setStep(first);
  },
  openCard: (key) => set({ cardKey: key }),
  closeCard: () => set({ cardKey: null }),
  markStitchSeen: (key) =>
    set((s) => (s.seenStitches.includes(key) ? {} : { seenStitches: [...s.seenStitches, key] })),
  setGuideOpen: (open) => set({ guideOpen: open }),
  setCheckpoint: (round) => set({ checkpointRound: round }),
  setExportOpen: (open) => set({ exportOpen: open }),

  toast: (text, kind = 'info') => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  persist: () => {
    try {
      const s = get();
      const data = {
        doc: serializeCrochetDoc(s.doc),
        partIndex: s.partIndex,
        round: s.round,
        stepIndex: s.stepIndex,
        seenStitches: s.seenStitches,
        savedAt: Date.now(),
      };
      saveArchive(STORAGE_KEY, data);
    } catch {
      // 忽略存储失败
    }
  },
  restore: () => {
    try {
      const parsed = parseCrochetArchive(readLocalCache(STORAGE_KEY) as CrochetArchive | null);
      if (!parsed) return false;
      set({ ...parsed, hasSaved: true, savedTitle: parsed.doc.title });
      return true;
    } catch {
      return false;
    }
  },
  hydrateFromServer: async () => {
    try {
      const local = readLocalCache(STORAGE_KEY) as CrochetArchive | null;
      const server = (await loadServerArchive(STORAGE_KEY)) as CrochetArchive | null;
      const localAt = Number(local?.savedAt) || 0;
      const serverAt = Number(server?.savedAt) || 0;
      if (server && serverAt > localAt) {
        const parsed = parseCrochetArchive(server);
        if (!parsed) return false;
        writeLocalCache(STORAGE_KEY, server);
        set({ ...parsed, hasSaved: true, savedTitle: parsed.doc.title });
        return true;
      }
      if (local && localAt > serverAt) pushArchiveNow(STORAGE_KEY, local);
      return false;
    } catch {
      return false;
    }
  },
  saveProjectFile: () => {
    const s = get();
    return JSON.stringify(serializeCrochetDoc(s.doc), null, 1);
  },
}));

// ---------- 派生数据（带缓存） ----------

let cacheDoc: CrochetDoc | null = null;
let cacheAnalyses: PartAnalysis[] | null = null;
let cacheStats: DocStats | null = null;

export function getAnalyses(doc: CrochetDoc): PartAnalysis[] {
  if (cacheDoc === doc && cacheAnalyses) return cacheAnalyses;
  const analyses = doc.parts.map((p) => analyzePart(p, doc));
  cacheDoc = doc;
  cacheAnalyses = analyses;
  cacheStats = null;
  return analyses;
}

export function getStats(doc: CrochetDoc): DocStats {
  const analyses = getAnalyses(doc);
  if (cacheDoc === doc && cacheStats) return cacheStats;
  cacheStats = computeDocStats(doc, analyses);
  return cacheStats;
}

export function getPartAnalysis(doc: CrochetDoc, partIndex: number): PartAnalysis {
  return getAnalyses(doc)[partIndex] ?? getAnalyses(doc)[0];
}

export function getDiagnosticsByLine(analysis: PartAnalysis): Map<number, Diagnostic[]> {
  const map = new Map<number, Diagnostic[]>();
  for (const d of analysis.parsed.diagnostics) {
    const arr = map.get(d.line) ?? [];
    arr.push(d);
    map.set(d.line, arr);
  }
  return map;
}

let stepCacheKey = '';
let stepCacheSteps: PracticeStep[] = [];
export function getSteps(analysis: PartAnalysis): PracticeStep[] {
  const key = analysis.part.id + ':' + analysis.part.text + ':' + (analysis.part.flatFrom ?? '');
  if (stepCacheKey === key) return stepCacheSteps;
  stepCacheSteps = expandSteps(analysis.parsed);
  stepCacheKey = key;
  return stepCacheSteps;
}

export { docColorMap };
export type { CrochetPart, SerializedDoc };
