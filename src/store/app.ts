import { create } from 'zustand';
import { deltaE2000v, hexToLab, normalizeHex } from '../engine/color';
import { buildSourceImage, convertImage, DEFAULT_OPTIONS, type ConvertOptions, type SourceImage } from '../engine/convert';
import {
  computeStats,
  createDoc,
  cropCells,
  deserializeDoc,
  EMPTY,
  MAX_DIM,
  MIN_DIM,
  mirrorCells,
  paletteOfDoc,
  resizeCells,
  rotateCells90,
  serializeDoc,
  reindexCustomColors,
  trimToContent,
  type DocStats,
  type PatternDoc,
} from '../engine/pattern';
import { getPalette, type Palette } from '../engine/palette';
import { DEFAULT_SHEET_OPTIONS, type SheetOptions } from '../engine/export';
import { loadServerArchive, pushArchiveNow, readLocalCache, saveArchive, writeLocalCache } from '../auth/storage';

export type Tool = 'pencil' | 'eraser' | 'bucket' | 'picker' | 'line' | 'rect' | 'select' | 'bgpick';

export interface SourceInfo {
  canvas: HTMLCanvasElement;
  image: SourceImage;
  name: string;
}

export interface Selection {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ClipboardData {
  cells: Int32Array;
  w: number;
  h: number;
  /** 取色：粘贴时按当前色板重新映射 */
  colors: string[];
}

interface HistoryEntry {
  cells: Int32Array;
  cols: number;
  rows: number;
}

export interface ViewState {
  cellSize: number;
  showCode: boolean;
  showGrid: boolean;
  gridEvery: number;
  showCoords: boolean;
  beadStyle: 'bead' | 'pixel';
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'ok' | 'warn';
}

export interface AppState {
  // 页面
  screen: 'home' | 'workspace';
  // 文档
  doc: PatternDoc;
  past: HistoryEntry[];
  future: HistoryEntry[];
  // 工具
  tool: Tool;
  colorIndex: number;
  selection: Selection | null;
  clipboard: ClipboardData | null;
  /** 撤销/重做/清空等“整图替换”的版本号，用于通知画布重绘 */
  rev: number;
  // 生成
  source: SourceInfo | null;
  sourceVersion: number;
  opts: ConvertOptions;
  /** 上次生成后是否有手动编辑（有则改参数时需确认） */
  manualEdits: boolean;
  /** 参数已改但尚未重新生成 */
  staleOptions: boolean;
  generating: boolean;
  // 视图
  view: ViewState;
  // 导出
  sheet: SheetOptions;
  // 其他
  toasts: Toast[];
  hasSaved: boolean;
}

export interface AppActions {
  goHome: () => void;
  enterWorkspace: () => void;
  newBlank: (cols: number, rows: number, paletteId?: string) => void;
  loadDoc: (doc: PatternDoc) => void;
  setDocName: (name: string) => void;

  // 生成
  setSource: (canvas: HTMLCanvasElement, name: string, image?: SourceImage, size?: { cols: number; rows: number }) => void;
  clearSource: () => void;
  updateOptions: (patch: Partial<ConvertOptions>) => void;
  resetOptions: () => void;
  regenerate: () => void;
  /** 换色板（按最近色重映射已有图纸） */
  changePalette: (paletteId: string) => void;
  addCustomColor: (hex: string, name: string) => number;
  removeCustomColor: (index: number) => void;

  // 工具
  setTool: (t: Tool) => void;
  setColorIndex: (i: number) => void;
  setSelection: (s: Selection | null) => void;

  // 编辑
  pushHistory: () => void;
  commitCells: (cells: Int32Array, pushPast?: boolean) => void;
  beginPaint: () => void;
  paintCells: (indices: number[], colorIndex: number) => void;
  endPaint: () => void;
  floodFill: (x: number, y: number, colorIndex: number) => void;
  replaceColor: (from: number, to: number) => void;
  eraseColorEverywhere: (from: number) => void;
  clearAll: () => void;
  undo: () => void;
  redo: () => void;
  popLastHistory: () => void;
  copySelection: () => void;
  cutSelection: () => void;
  deleteSelection: () => void;
  pasteAt: (x: number, y: number) => void;
  cancelClipboard: () => void;
  setCellsLive: (cells: Int32Array, selection?: Selection | null) => void;
  liftSelection: () => void;

  // 画布操作
  resizeCanvas: (cols: number, rows: number, anchor: 'tl' | 'center' | 'br') => void;
  rotateCanvas: (clockwise: boolean) => void;
  mirrorCanvas: (horizontal: boolean) => void;
  trimCanvas: () => void;

  // 视图
  setView: (patch: Partial<ViewState>) => void;
  fitView: (containerW: number, containerH: number) => void;

  // 导出
  setSheet: (patch: Partial<SheetOptions>) => void;

  // 提示 & 持久化
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  saveProjectFile: () => string;
  loadProjectJson: (json: unknown) => string | null;
  persist: () => void;
  restore: () => boolean;
  /** 从服务端 SQLite 拉取当前秘钥的存档（本地较旧或本地为空时应用） */
  hydrateFromServer: () => Promise<boolean>;
}

const STORAGE_KEY = 'douge.pindou.autosave.v1';

interface PindouArchive {
  doc?: unknown;
  view?: Partial<ViewState>;
  sheet?: Partial<SheetOptions>;
  savedAt?: number;
}

function parsePindouArchive(data: PindouArchive | null): { doc: PatternDoc; view: ViewState; sheet: SheetOptions } | null {
  if (!data || !data.doc) return null;
  const { doc, error } = deserializeDoc(data.doc);
  if (error) return null;
  return {
    doc,
    view: { ...DEFAULT_VIEW, ...(data.view ?? {}) },
    sheet: { ...DEFAULT_SHEET_OPTIONS, ...(data.sheet ?? {}) },
  };
}
function snapshot(doc: PatternDoc): HistoryEntry {
  return { cells: doc.cells.slice(), cols: doc.cols, rows: doc.rows };
}

const MAX_HISTORY = 60;

const DEFAULT_VIEW: ViewState = {
  cellSize: 28,
  showCode: true,
  showGrid: true,
  gridEvery: 5,
  showCoords: true,
  beadStyle: 'bead',
};

let toastSeq = 1;

export const useApp = create<AppState & AppActions>((set, get) => {
  /** 内部：应用文档变更并记录历史 */
  const applyDoc = (mutator: (doc: PatternDoc) => PatternDoc | void, opts?: { history?: boolean }) => {
    const state = get();
    const before = snapshot(state.doc);
    const draft: PatternDoc = { ...state.doc, cells: state.doc.cells.slice(), customColors: state.doc.customColors.slice() };
    const result = mutator(draft);
    const next = result ?? draft;
    const history = opts?.history !== false;
    set({
      doc: next,
      past: history ? [...state.past.slice(-(MAX_HISTORY - 1)), before] : state.past,
      future: history ? [] : state.future,
      rev: state.rev + 1,
    });
  };

  /** 内部：用当前源图与参数重新生成 cells */
  const runGenerate = (optsOverride?: Partial<ConvertOptions>, pushPast = true) => {
    const state = get();
    if (!state.source) return;
    const opts: ConvertOptions = { ...state.opts, ...optsOverride, cols: state.doc.cols, rows: state.doc.rows };
    const img = state.source.image;
    const palette = paletteOfDoc(state.doc);
    set({ generating: true });
    try {
      const res = convertImage(img, palette.colors, opts);
      const before = snapshot(state.doc);
      set({
        doc: { ...state.doc, cells: res.cells },
        past: pushPast ? [...state.past.slice(-(MAX_HISTORY - 1)), before] : state.past,
        future: [],
        manualEdits: false,
        staleOptions: false,
        opts: { ...state.opts, ...optsOverride, cols: state.doc.cols, rows: state.doc.rows },
        rev: state.rev + 1,
        generating: false,
      });
    } catch (e) {
      console.error(e);
      set({ generating: false });
      get().toast('生成失败：' + (e instanceof Error ? e.message : String(e)), 'warn');
    }
  };

  return {
    screen: 'home',
    doc: createDoc(32, 32, 'mard'),
    past: [],
    future: [],
    tool: 'pencil',
    colorIndex: 0,
    selection: null,
    clipboard: null,
    rev: 0,
    source: null,
    sourceVersion: 0,
    opts: { ...DEFAULT_OPTIONS },
    manualEdits: false,
    staleOptions: false,
    generating: false,
    view: { ...DEFAULT_VIEW },
    sheet: { ...DEFAULT_SHEET_OPTIONS },
    toasts: [],
    hasSaved: false,

    goHome: () => {
      get().persist();
      set({ screen: 'home' });
    },
    enterWorkspace: () => set({ screen: 'workspace' }),

    newBlank: (cols, rows, paletteId = 'mard') => {
      const c = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.round(cols)));
      const r = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.round(rows)));
      const palette = getPalette(paletteId);
      set((s) => ({
        doc: createDoc(c, r, palette.id),
        past: [],
        future: [],
        selection: null,
        clipboard: null,
        source: null,
        manualEdits: false,
        staleOptions: false,
        colorIndex: palette.colors.findIndex((x) => x.code === 'H7') >= 0 ? palette.colors.findIndex((x) => x.code === 'H7') : 0,
        screen: 'workspace',
        rev: s.rev + 1,
      }));
    },

    loadDoc: (doc) => {
      set((s) => ({
        doc: { ...doc, cells: doc.cells.slice(), customColors: doc.customColors.slice() },
        past: [],
        future: [],
        selection: null,
        clipboard: null,
        manualEdits: false,
        staleOptions: false,
        colorIndex: 0,
        screen: 'workspace',
        rev: s.rev + 1,
      }));
    },

    setDocName: (name) => set((s) => ({ doc: { ...s.doc, name } })),

    // ---------- 生成 ----------
    setSource: (canvas, name, image, size) => {
      const state = get();
      const img: SourceImage = image ?? buildSourceImage(canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      set((s) => ({ source: { canvas, image: img, name }, sourceVersion: s.sourceVersion + 1 }));
      // 根据图片比例自动挑一个合适的网格尺寸（长边约 48 格）
      const aspect = canvas.width / canvas.height;
      let cols = state.doc.cols;
      let rows = state.doc.rows;
      // 默认从 48 格长边起步
      const base = 48;
      if (aspect >= 1) {
        cols = base;
        rows = Math.max(8, Math.round(base / aspect));
      } else {
        rows = base;
        cols = Math.max(8, Math.round(base * aspect));
      }
      // 取整到偶数更顺手
      cols = Math.max(8, cols + (cols % 2));
      rows = Math.max(8, rows + (rows % 2));
      if (size) {
        cols = Math.max(MIN_DIM, Math.min(MAX_DIM, size.cols));
        rows = Math.max(MIN_DIM, Math.min(MAX_DIM, size.rows));
      }
      const doc: PatternDoc = { ...state.doc, cols, rows, cells: new Int32Array(cols * rows).fill(EMPTY) };
      set({
        doc,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), snapshot(state.doc)],
        future: [],
        opts: { ...state.opts, cols, rows },
        manualEdits: false,
      });
      runGenerate({ cols, rows }, false);
    },

    clearSource: () => set({ source: null, staleOptions: false }),

    updateOptions: (patch) => {
      const state = get();
      const opts = { ...state.opts, ...patch };
      set({ opts });
      if (!state.source) return;
      if (state.manualEdits) {
        set({ staleOptions: true });
      } else {
        runGenerate(patch, true);
      }
    },

    resetOptions: () => {
      const state = get();
      const fresh: ConvertOptions = { ...DEFAULT_OPTIONS, cols: state.doc.cols, rows: state.doc.rows };
      set({ opts: fresh });
      if (state.source && !state.manualEdits) runGenerate(fresh, true);
      else if (state.source) set({ staleOptions: true });
    },

    regenerate: () => {
      runGenerate(undefined, true);
      get().toast('已按当前参数重新生成', 'ok');
    },

    changePalette: (paletteId) => {
      const state = get();
      const target = getPalette(paletteId);
      if (target.id === state.doc.paletteId) return;
      const oldPalette = paletteOfDoc(state.doc);
      // 新色板 = 目标内置色 + 原自定义色（下标重排）
      const baseCount = target.colors.length;
      const customColors = state.doc.customColors.map((c, i) => ({ ...c, index: baseCount + i }));
      const newDoc: PatternDoc = { ...state.doc, paletteId: target.id, customColors, cells: new Int32Array(state.doc.cells.length) };
      const newPalette = paletteOfDoc(newDoc);
      // 旧下标 → 新下标（ΔE2000 最近色）
      const map = new Map<number, number>();
      const used = new Set<number>();
      for (const c of state.doc.cells) if (c >= 0) used.add(c);
      for (const idx of used) {
        const old = oldPalette.colors[idx];
        if (!old) continue;
        let best = 0;
        let bestD = Infinity;
        for (const nc of newPalette.colors) {
          const d = deltaE2000v(old.lab.L, old.lab.a, old.lab.b, nc.lab.L, nc.lab.a, nc.lab.b);
          if (d < bestD) {
            bestD = d;
            best = nc.index;
          }
        }
        // 自定义色按 code 优先对齐
        if (old.custom) {
          const exact = newPalette.colors.find((nc) => nc.custom && nc.code === old.code);
          if (exact) best = exact.index;
        }
        map.set(idx, best);
      }
      for (let i = 0; i < state.doc.cells.length; i++) {
        const c = state.doc.cells[i];
        newDoc.cells[i] = c < 0 ? EMPTY : map.get(c) ?? 0;
      }
      const before = snapshot(state.doc);
      set({
        doc: newDoc,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), before],
        future: [],
        colorIndex: Math.min(state.colorIndex, newPalette.colors.length - 1),
        selection: null,
        rev: state.rev + 1,
      });
      if (state.source) {
        set({ opts: { ...state.opts, cols: newDoc.cols, rows: newDoc.rows } });
        if (state.manualEdits) set({ staleOptions: true });
        else runGenerate(undefined, false);
      }
      get().toast(`已切换到 ${target.name}，颜色按最接近的色号自动替换`, 'info');
    },

    addCustomColor: (hex, name) => {
      const norm = normalizeHex(hex);
      if (!norm) return -1;
      const state = get();
      const palette = paletteOfDoc(state.doc);
      // 已有同色同码？直接复用
      const existing = palette.colors.find((c) => c.custom && c.hex === norm && c.name === (name || '自定义'));
      if (existing) return existing.index;
      const nextIndex = palette.colors.length;
      const code = `C${state.doc.customColors.length + 1}`;
      const entry = { index: nextIndex, code, name: name || '自定义色', hex: norm };
      applyDoc((d) => {
        d.customColors.push(entry);
      });
      set({ colorIndex: nextIndex });
      return nextIndex;
    },

    removeCustomColor: (index) => {
      const state = get();
      const palette = paletteOfDoc(state.doc);
      const custom = palette.colors[index];
      if (!custom?.custom) return;
      const base = getPalette(state.doc.paletteId);
      const baseCount = base.colors.length;
      // 该自定义色的替代：最接近的内置色
      let best = 0;
      let bestD = Infinity;
      for (const c of base.colors) {
        const dd = deltaE2000v(custom.lab.L, custom.lab.a, custom.lab.b, c.lab.L, c.lab.a, c.lab.b);
        if (dd < bestD) {
          bestD = dd;
          best = c.index;
        }
      }
      const removed = new Map<number, number>([[index, best]]);
      const nextCustom = state.doc.customColors.filter((c) => c.index !== index);
      const before = snapshot(state.doc);
      const next = reindexCustomColors(state.doc, nextCustom, removed);
      // 当前画笔颜色也跟着搬迁
      let nextColor = state.colorIndex;
      if (nextColor === index) nextColor = best;
      else if (nextColor >= baseCount && nextColor > index) nextColor -= 1;
      nextColor = Math.max(0, Math.min(nextColor, baseCount + nextCustom.length - 1));
      set({
        doc: next,
        colorIndex: nextColor,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), before],
        future: [],
        rev: state.rev + 1,
      });
      get().toast('已删除自定义色，用到的格子已换成最接近的内置色', 'info');
    },

    // ---------- 工具 ----------
    setTool: (tool) => set((s) => ({ tool, selection: tool === 'select' ? s.selection : null })),
    setColorIndex: (i) => set({ colorIndex: i, tool: get().tool === 'eraser' || get().tool === 'picker' ? 'pencil' : get().tool }),
    setSelection: (selection) => set({ selection }),

    // ---------- 编辑 ----------
    pushHistory: () => {
      const state = get();
      set({ past: [...state.past.slice(-(MAX_HISTORY - 1)), snapshot(state.doc)], future: [] });
    },

    commitCells: (cells, pushPast = true) => {
      const state = get();
      const before = snapshot(state.doc);
      set({
        doc: { ...state.doc, cells },
        past: pushPast ? [...state.past.slice(-(MAX_HISTORY - 1)), before] : state.past,
        future: pushPast ? [] : state.future,
        manualEdits: state.source ? true : state.manualEdits,
        rev: state.rev + 1,
      });
    },

    beginPaint: () => {
      get().pushHistory();
    },

    paintCells: (indices, colorIndex) => {
      const state = get();
      const { cols, rows } = state.doc;
      let changed = false;
      const cells = state.doc.cells.slice();
      for (const i of indices) {
        if (i < 0 || i >= cols * rows) continue;
        if (cells[i] !== colorIndex) {
          cells[i] = colorIndex;
          changed = true;
        }
      }
      if (!changed) return;
      set({
        doc: { ...state.doc, cells },
        manualEdits: state.source ? true : state.manualEdits,
        rev: state.rev + 1,
      });
    },

    endPaint: () => {
      // 若这次笔画什么都没改动，历史里会多一条空快照——按需清理
      // （简单起见保留，对使用无感；这里只确保 future 已清空）
    },

    floodFill: (x, y, colorIndex) => {
      const state = get();
      const { cols, rows, cells } = state.doc;
      if (x < 0 || y < 0 || x >= cols || y >= rows) return;
      const start = y * cols + x;
      const target = cells[start];
      if (target === colorIndex) return;
      const out = cells.slice();
      const stack = [start];
      out[start] = colorIndex;
      while (stack.length) {
        const i = stack.pop()!;
        const cx = i % cols;
        const cy = (i / cols) | 0;
        if (cx > 0 && out[i - 1] === target) {
          out[i - 1] = colorIndex;
          stack.push(i - 1);
        }
        if (cx < cols - 1 && out[i + 1] === target) {
          out[i + 1] = colorIndex;
          stack.push(i + 1);
        }
        if (cy > 0 && out[i - cols] === target) {
          out[i - cols] = colorIndex;
          stack.push(i - cols);
        }
        if (cy < rows - 1 && out[i + cols] === target) {
          out[i + cols] = colorIndex;
          stack.push(i + cols);
        }
      }
      get().commitCells(out);
    },

    replaceColor: (from, to) => {
      if (from === to) return;
      const state = get();
      const cells = state.doc.cells.slice();
      let n = 0;
      for (let i = 0; i < cells.length; i++) {
        if (cells[i] === from) {
          cells[i] = to;
          n++;
        }
      }
      if (!n) return;
      get().commitCells(cells);
      get().toast(`已将 ${n} 颗替换为新颜色`, 'ok');
    },

    eraseColorEverywhere: (from) => {
      const state = get();
      const cells = state.doc.cells.slice();
      let n = 0;
      for (let i = 0; i < cells.length; i++) {
        if (cells[i] === from) {
          cells[i] = EMPTY;
          n++;
        }
      }
      if (!n) return;
      get().commitCells(cells);
      get().toast(`已清除 ${n} 颗`, 'ok');
    },

    clearAll: () => {
      const state = get();
      if (!state.doc.cells.some((c) => c >= 0)) return;
      get().commitCells(new Int32Array(state.doc.cells.length).fill(EMPTY));
    },

    undo: () => {
      const state = get();
      const prev = state.past[state.past.length - 1];
      if (!prev) return;
      const cur = snapshot(state.doc);
      set({
        doc: { ...state.doc, cols: prev.cols, rows: prev.rows, cells: prev.cells },
        past: state.past.slice(0, -1),
        future: [cur, ...state.future].slice(0, MAX_HISTORY),
        selection: null,
        rev: state.rev + 1,
      });
    },

    popLastHistory: () => {
      const state = get();
      if (state.past.length === 0) return;
      set({ past: state.past.slice(0, -1) });
    },

    redo: () => {
      const state = get();
      const next = state.future[0];
      if (!next) return;
      const cur = snapshot(state.doc);
      set({
        doc: { ...state.doc, cols: next.cols, rows: next.rows, cells: next.cells },
        past: [...state.past.slice(-(MAX_HISTORY - 1)), cur],
        future: state.future.slice(1),
        selection: null,
        rev: state.rev + 1,
      });
    },

    copySelection: () => {
      const state = get();
      const sel = state.selection;
      if (!sel) return;
      const palette = paletteOfDoc(state.doc);
      const cells = cropCells(state.doc.cells, state.doc.cols, sel.x, sel.y, sel.w, sel.h);
      const colors = palette.colors.map((c) => c.hex);
      set({ clipboard: { cells, w: sel.w, h: sel.h, colors } });
      get().toast(`已复制 ${sel.w}×${sel.h} 区域，点击画布放置`, 'info');
    },

    cutSelection: () => {
      const state = get();
      const sel = state.selection;
      if (!sel) return;
      const palette = paletteOfDoc(state.doc);
      const clipped = cropCells(state.doc.cells, state.doc.cols, sel.x, sel.y, sel.w, sel.h);
      const colors = palette.colors.map((c) => c.hex);
      const cells = state.doc.cells.slice();
      for (let j = 0; j < sel.h; j++) {
        for (let i = 0; i < sel.w; i++) {
          const x = sel.x + i;
          const y = sel.y + j;
          if (x >= 0 && y >= 0 && x < state.doc.cols && y < state.doc.rows) cells[y * state.doc.cols + x] = EMPTY;
        }
      }
      get().commitCells(cells);
      set({ clipboard: { cells: clipped, w: sel.w, h: sel.h, colors }, selection: null });
      get().toast(`已剪切，点击画布放置`, 'info');
    },

    deleteSelection: () => {
      const state = get();
      const sel = state.selection;
      if (!sel) return;
      const cells = state.doc.cells.slice();
      for (let j = 0; j < sel.h; j++) {
        for (let i = 0; i < sel.w; i++) {
          const x = sel.x + i;
          const y = sel.y + j;
          if (x >= 0 && y >= 0 && x < state.doc.cols && y < state.doc.rows) cells[y * state.doc.cols + x] = EMPTY;
        }
      }
      get().commitCells(cells);
    },

    pasteAt: (x, y) => {
      const state = get();
      const clip = state.clipboard;
      if (!clip) return;
      const palette = paletteOfDoc(state.doc);
      const cells = state.doc.cells.slice();
      const { cols, rows } = state.doc;
      for (let j = 0; j < clip.h; j++) {
        for (let i = 0; i < clip.w; i++) {
          const c = clip.cells[j * clip.w + i];
          if (c < 0) continue;
          const tx = x + i;
          const ty = y + j;
          if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
          // 原色 → 当前色板最近色
          const hex = clip.colors[c];
          let idx = 0;
          if (hex) {
            const lab = hexToLab(hex);
            let bestD = Infinity;
            for (const pc of palette.colors) {
              const d = deltaE2000v(lab.L, lab.a, lab.b, pc.lab.L, pc.lab.a, pc.lab.b);
              if (d < bestD) {
                bestD = d;
                idx = pc.index;
              }
            }
          }
          cells[ty * cols + tx] = idx;
        }
      }
      get().commitCells(cells);
      set({ selection: { x, y, w: clip.w, h: clip.h } });
    },

    cancelClipboard: () => set({ clipboard: null }),

    liftSelection: () => {
      get().pushHistory();
    },

    /** 拖拽移动选区等实时编辑：不入历史（历史在开始时已通过 liftSelection 记录） */
    setCellsLive: (cells, selection) => {
      const state = get();
      set({
        doc: { ...state.doc, cells },
        selection: selection ?? state.selection,
        manualEdits: state.source ? true : state.manualEdits,
        rev: state.rev + 1,
      });
    },

    // ---------- 画布操作 ----------
    resizeCanvas: (cols, rows, anchor) => {
      const state = get();
      const nc = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.round(cols)));
      const nr = Math.max(MIN_DIM, Math.min(MAX_DIM, Math.round(rows)));
      if (nc === state.doc.cols && nr === state.doc.rows) return;
      // 有原图时：保持原图比例、直接以新尺寸重新生成（避免“只扩画布不重算”导致的步调不一致）
      if (state.source) {
        const before = snapshot(state.doc);
        const opts = { ...state.opts, cols: nc, rows: nr };
        const res = convertImage(state.source.image, paletteOfDoc({ ...state.doc, cols: nc, rows: nr }).colors, { ...opts, fit: state.opts.fit === 'contain' || state.opts.fit === 'stretch' ? state.opts.fit : 'cover' });
        set({
          doc: { ...state.doc, cols: nc, rows: nr, cells: res.cells },
          past: [...state.past.slice(-(MAX_HISTORY - 1)), before],
          future: [],
          opts,
          selection: null,
          manualEdits: false,
          staleOptions: false,
          rev: state.rev + 1,
        });
        get().toast(`画布已调整为 ${nc} × ${nr}，并按新尺寸重新生成`, 'ok');
        return;
      }
      const cells = resizeCells(state.doc.cells, state.doc.cols, state.doc.rows, nc, nr, anchor);
      applyDoc((d) => {
        d.cols = nc;
        d.rows = nr;
        d.cells = cells;
      });
      set({ selection: null, opts: { ...state.opts, cols: nc, rows: nr } });
      get().toast(`画布已调整为 ${nc} × ${nr}`, 'ok');
    },

    rotateCanvas: (clockwise) => {
      const state = get();
      const r = rotateCells90(state.doc.cells, state.doc.cols, state.doc.rows, clockwise);
      applyDoc((d) => {
        d.cells = r.cells;
        d.cols = r.cols;
        d.rows = r.rows;
      });
      set({ selection: null, clipboard: null, opts: { ...state.opts, cols: r.cols, rows: r.rows } });
    },

    mirrorCanvas: (horizontal) => {
      const state = get();
      const cells = mirrorCells(state.doc.cells, state.doc.cols, state.doc.rows, horizontal);
      applyDoc((d) => {
        d.cells = cells;
      });
      set({ selection: null, clipboard: null });
    },

    trimCanvas: () => {
      const state = get();
      const box = trimToContent(state.doc, 0);
      if (!box) {
        get().toast('画布上还没有豆子', 'warn');
        return;
      }
      if (box.cols === state.doc.cols && box.rows === state.doc.rows && box.x === 0 && box.y === 0) {
        get().toast('已经是最紧凑的尺寸了', 'info');
        return;
      }
      const cells = cropCells(state.doc.cells, state.doc.cols, box.x, box.y, box.cols, box.rows);
      applyDoc((d) => {
        d.cells = cells;
        d.cols = box.cols;
        d.rows = box.rows;
      });
      set({ selection: null, opts: { ...state.opts, cols: box.cols, rows: box.rows } });
      get().toast(`已裁剪为 ${box.cols} × ${box.rows}`, 'ok');
    },

    // ---------- 视图 ----------
    setView: (patch) => set((s) => ({ view: { ...s.view, ...patch } })),

    fitView: (containerW, containerH) => {
      const { cols, rows } = get().doc;
      const pad = 72;
      const size = Math.floor(Math.min((containerW - pad) / cols, (containerH - pad) / rows));
      set((s) => ({ view: { ...s.view, cellSize: Math.max(6, Math.min(48, size)) } }));
    },

    setSheet: (patch) => set((s) => ({ sheet: { ...s.sheet, ...patch } })),

    // ---------- 提示 ----------
    toast: (text, kind = 'info') => {
      const id = toastSeq++;
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 3200);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    // ---------- 工程文件 ----------
    saveProjectFile: () => {
      const state = get();
      const palette = paletteOfDoc(state.doc);
      const data = serializeDoc(state.doc, palette);
      return JSON.stringify(data, null, 1);
    },

    loadProjectJson: (json) => {
      const { doc, error } = deserializeDoc(json);
      if (error) return error;
      set((s) => ({
        doc,
        past: [],
        future: [],
        selection: null,
        clipboard: null,
        source: null,
        manualEdits: false,
        staleOptions: false,
        colorIndex: 0,
        screen: 'workspace',
        rev: s.rev + 1,
      }));
      return null;
    },

    // ---------- 自动保存 ----------
    persist: () => {
      try {
        const state = get();
        const palette = paletteOfDoc(state.doc);
        const data = {
          doc: serializeDoc(state.doc, palette),
          view: state.view,
          sheet: state.sheet,
          savedAt: Date.now(),
        };
        saveArchive(STORAGE_KEY, data);
      } catch {
        // 存储空间不足等情况：静默忽略，不打断使用
      }
    },

    restore: () => {
      try {
        const parsed = parsePindouArchive(readLocalCache(STORAGE_KEY) as PindouArchive | null);
        if (!parsed) return false;
        set({ ...parsed, hasSaved: true });
        return true;
      } catch {
        return false;
      }
    },

    hydrateFromServer: async () => {
      try {
        const local = readLocalCache(STORAGE_KEY) as PindouArchive | null;
        const server = (await loadServerArchive(STORAGE_KEY)) as PindouArchive | null;
        const localAt = Number(local?.savedAt) || 0;
        const serverAt = Number(server?.savedAt) || 0;
        if (server && serverAt > localAt) {
          const parsed = parsePindouArchive(server);
          if (!parsed) return false;
          writeLocalCache(STORAGE_KEY, server);
          set({ ...parsed, hasSaved: true });
          return true;
        }
        if (local && localAt > serverAt) pushArchiveNow(STORAGE_KEY, local);
        return false;
      } catch {
        return false;
      }
    },
  };
});

// 选择器：文档统计 / 完整色板（按需计算并做简单缓存）
let statsCacheDoc: PatternDoc | null = null;
let statsCachePalette: Palette | null = null;
let statsCache: DocStats | null = null;
export function getDocStats(doc: PatternDoc): DocStats {
  const palette = paletteOfDoc(doc);
  if (statsCacheDoc === doc && statsCachePalette === palette && statsCache) return statsCache;
  statsCache = computeStats(doc, palette);
  statsCacheDoc = doc;
  statsCachePalette = palette;
  return statsCache;
}
