import { useEffect, useRef, useState } from 'react';
import { getDocStats, useApp, type Tool } from '../store/app';
import { paletteOfDoc } from '../engine/pattern';
import TopBar from './TopBar';
import ToolRail from './ToolRail';
import PatternCanvas, { type CanvasApi } from './Canvas';
import SidePanel from './SidePanel';
import ExportDialog from './ExportDialog';
import ImagePreprocess, { type ProcessedImage } from './ImagePreprocess';
import { Icon } from './Icon';

const TOOL_KEYS: Record<string, Tool> = { b: 'pencil', e: 'eraser', g: 'bucket', i: 'picker', l: 'line', r: 'rect', m: 'select' };

export default function Workspace() {
  const canvasApi = useRef<CanvasApi | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const doc = useApp((s) => s.doc);
  const view = useApp((s) => s.view);
  const tool = useApp((s) => s.tool);
  const selection = useApp((s) => s.selection);
  const clipboard = useApp((s) => s.clipboard);
  const source = useApp((s) => s.source);
  const generating = useApp((s) => s.generating);
  const stats = getDocStats(doc);
  const palette = paletteOfDoc(doc);
  const colorIndex = useApp((s) => s.colorIndex);
  const current = palette.colors[colorIndex];
  const fileRef = useRef<HTMLInputElement>(null);

  // 自动保存（文档变化后 1.5 秒）
  useEffect(() => {
    const t = window.setTimeout(() => {
      useApp.getState().persist();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [doc, view]);

  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const replaceImage = (file: File) => {
    if (!file.type.startsWith('image/')) {
      useApp.getState().toast('请选择图片文件（PNG / JPG / WebP）', 'warn');
      return;
    }
    setPendingFile(file);
  };

  const confirmPreprocess = (r: ProcessedImage) => {
    setPendingFile(null);
    useApp.getState().setSource(r.canvas, r.name, r.image);
  };

  // 全局快捷键 & 粘贴
  useEffect(() => {
    const isTyping = (t: EventTarget | null) =>
      t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const st = useApp.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (mod && k === 'y') {
        e.preventDefault();
        st.redo();
        return;
      }
      if (mod && (k === 'c' || k === 'x') && st.tool === 'select' && st.selection) {
        e.preventDefault();
        if (k === 'c') st.copySelection();
        else st.cutSelection();
        return;
      }
      if (mod && k === 'v' && st.clipboard) return; // 交给 paste 事件
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selection) {
        e.preventDefault();
        st.deleteSelection();
        return;
      }
      if (e.key === 'Escape') {
        if (exportOpen) setExportOpen(false);
        else if (st.clipboard) st.cancelClipboard();
        else if (st.selection) st.setSelection(null);
        return;
      }
      if (e.key === 'Enter' && st.clipboard && st.selection && st.tool === 'select') {
        // 选区工具中，剪贴板内容放到选区左上角
        st.pasteAt(st.selection.x, st.selection.y);
        st.cancelClipboard();
        return;
      }
      if (!mod && !e.altKey) {
        if (k === '[' || k === '-') {
          canvasApi.current?.zoomBy(-1);
          return;
        }
        if (k === ']' || k === '=') {
          canvasApi.current?.zoomBy(1);
          return;
        }
        if (TOOL_KEYS[k]) {
          st.setTool(TOOL_KEYS[k]);
          return;
        }
        if (k === 'escape') return;
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const st = useApp.getState();
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) {
            e.preventDefault();
            replaceImage(file);
            st.toast('已粘贴剪贴板中的图片', 'ok');
          }
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportOpen]);

  const zoomPct = Math.round((view.cellSize / 28) * 100);

  // 卡片上的尺寸预设：小屏收起面板时也能一键换尺寸
  const applyPreset = (c: number, r: number) => {
    const st = useApp.getState();
    if (st.source && st.manualEdits) {
      if (!window.confirm('画布尺寸要改成 ' + c + ' × ' + r + '。你有手动修改过的内容，重新生成会覆盖它们，继续吗？')) return;
    }
    st.resizeCanvas(c, r, 'tl');
  };

  // 小屏进入工作台时默认收起右侧面板，把画面留给画布
  useEffect(() => {
    if (window.matchMedia('(max-width: 760px)').matches) setRightOpen(false);
  }, []);

  return (
    <div className="workspace">
      <TopBar
        onFit={() => canvasApi.current?.fit()}
        onZoom={(d) => canvasApi.current?.zoomBy(d)}
        onOpenExport={() => setExportOpen(true)}
      />

      <div className="ws-body">
        {leftOpen ? (
          <ToolRail />
        ) : (
          <button className="rail-open" onClick={() => setLeftOpen(true)} title="展开工具栏">
            <Icon name="chevronRight" size={16} />
          </button>
        )}

        <main className="ws-center">
          {/* 状态条：来源 / 当前色 / 选区操作 */}
          <div className="status-bar">
            <div className="status-left">
              <span className="status-chip status-src" title={source ? `当前原图：${source.name}` : '空白画布'}>
                {source ? (
                  <>
                    <Icon name="image" size={14} /> {source.name}
                    <button
                      className="mini-link"
                      onClick={() => fileRef.current?.click()}
                      title="换一张图片作为原图"
                    >
                      换图
                    </button>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) replaceImage(f); }} />
                  </>
                ) : (
                  <>
                    <Icon name="grid" size={14} /> 空白画布
                    <button className="mini-link" onClick={() => fileRef.current?.click()} title="上传一张图片，自动生成图纸">
                      上传图片生成
                    </button>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) replaceImage(f); }} />
                  </>
                )}
              </span>
              <span className="status-chip status-color" title={`当前画笔颜色：${current?.code ?? ''} ${current?.hex ?? ''}`}>
                <i style={{ background: current?.hex ?? '#ccc' }} />
                {current?.code ?? '—'}
              </span>
              <span className="status-chip">
                {stats.totalBeads} 颗 · {stats.kinds} 色
              </span>
              {generating && (
                <span className="status-chip status-busy">
                  <Icon name="sparkle" size={13} /> 生成中…
                </span>
              )}
            </div>

            <div className="status-right">
              {clipboard && tool === 'select' && (
                <span className="status-tip">已复制 {clipboard.w}×{clipboard.h}：按 Enter 放到选区位置，或换个工具点击画布放置</span>
              )}
              {selection && tool === 'select' && !clipboard && (
                <div className="selection-actions">
                  <span className="status-tip">
                    已选 {selection.w}×{selection.h} · 框内拖动可移动
                  </span>
                  <button className="btn btn-ghost btn-sm" onClick={() => useApp.getState().copySelection()}>
                    <Icon name="copy" size={15} /> 复制
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => useApp.getState().cutSelection()}>
                    <Icon name="cut" size={15} /> 剪切
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => useApp.getState().deleteSelection()}>
                    <Icon name="trash" size={15} /> 删除
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => useApp.getState().setSelection(null)}>
                    取消
                  </button>
                </div>
              )}
            </div>
          </div>

          <PatternCanvas apiRef={canvasApi} />

          <div className="size-dock" role="group" aria-label="画布尺寸预设">
            <span className="size-dock-label">尺寸</span>
            {[
              [29, 29],
              [50, 50],
              [64, 64],
              [100, 100],
              [150, 150],
            ].map(([c, r]) => (
              <button
                key={`${c}x${r}`}
                className={`chip-btn ${doc.cols === c && doc.rows === r ? 'is-active' : ''}`}
                onClick={() => applyPreset(c, r)}
              >
                {c}×{r}
              </button>
            ))}
          </div>

          <div className="zoom-bar">
            <button className="icon-btn icon-btn-sm" onClick={() => canvasApi.current?.zoomBy(-1)} title="缩小" aria-label="缩小">
              <Icon name="minus" size={15} />
            </button>
            <input
              type="range"
              min={5}
              max={72}
              value={view.cellSize}
              onChange={(e) => canvasApi.current?.setZoom(Number(e.target.value))}
              aria-label="画布缩放"
            />
            <button className="icon-btn icon-btn-sm" onClick={() => canvasApi.current?.zoomBy(1)} title="放大" aria-label="放大">
              <Icon name="plus" size={15} />
            </button>
            <span className="zoom-pct">{zoomPct}%</span>
            <button className="btn btn-ghost btn-sm" onClick={() => canvasApi.current?.fit()}>
              适配窗口
            </button>
          </div>
        </main>

        {rightOpen ? (
          <div className="side-wrap">
            <SidePanel />
            <button className="side-collapse" onClick={() => setRightOpen(false)} title="收起右侧面板" aria-label="收起右侧面板">
              <Icon name="chevronRight" size={14} />
            </button>
          </div>
        ) : (
          <button className="side-open" onClick={() => setRightOpen(true)} title="展开右侧面板">
            <Icon name="sliders" size={16} /> 面板
          </button>
        )}
      </div>

      {pendingFile && <ImagePreprocess file={pendingFile} onCancel={() => setPendingFile(null)} onConfirm={confirmPreprocess} />}
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
}
