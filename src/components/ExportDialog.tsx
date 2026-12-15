import { useEffect, useMemo, useRef, useState } from 'react';
import { getDocStats, useApp } from '../store/app';
import { paletteOfDoc } from '../engine/pattern';
import { buildCsv, canvasToBlob, downloadBlob, exportFileName, renderPatternImage } from '../engine/export';
import { Icon } from './Icon';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ExportDialog({ open, onClose }: Props) {
  const doc = useApp((s) => s.doc);
  const sheet = useApp((s) => s.sheet);
  const setSheet = useApp((s) => s.setSheet);
  const toast = useApp((s) => s.toast);
  const saveProjectFile = useApp((s) => s.saveProjectFile);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(false);
  const [previewSize, setPreviewSize] = useState<{ w: number; h: number } | null>(null);
  const palette = paletteOfDoc(doc);
  const stats = getDocStats(doc);

  // 预览渲染
  useEffect(() => {
    if (!open) return;
    const el = previewRef.current;
    if (!el) return;
    setRendering(true);
    const timer = window.setTimeout(() => {
      try {
        const { canvas } = renderPatternImage(doc, palette, { ...sheet, title: sheet.title || doc.name }, 4200);
        // 预览画到固定尺寸的可见 canvas 中
        const maxW = 480;
        const scale = Math.min(1, maxW / canvas.width);
        el.width = Math.max(1, Math.round(canvas.width * scale));
        el.height = Math.max(1, Math.round(canvas.height * scale));
        const ctx = el.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, el.width, el.height);
        ctx.drawImage(canvas, 0, 0, el.width, el.height);
        setPreviewSize({ w: canvas.width, h: canvas.height });
      } catch (e) {
        toast('预览生成失败：' + (e instanceof Error ? e.message : String(e)), 'warn');
      } finally {
        setRendering(false);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [open, doc, palette, sheet, toast]);

  const exportPng = async () => {
    try {
      const { canvas } = renderPatternImage(doc, palette, { ...sheet, title: sheet.title || doc.name }, 4200);
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(blob, exportFileName(doc, 'png'));
      toast(`图纸已导出（${canvas.width}×${canvas.height} 像素）`, 'ok');
    } catch (e) {
      toast('导出失败：' + (e instanceof Error ? e.message : String(e)), 'warn');
    }
  };

  const exportCsv = () => {
    try {
      const csv = buildCsv(doc, palette);
      downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), exportFileName(doc, 'csv'));
      toast('色号清单已导出（CSV）', 'ok');
    } catch (e) {
      toast('导出失败：' + (e instanceof Error ? e.message : String(e)), 'warn');
    }
  };

  const exportProject = () => {
    const text = saveProjectFile();
    downloadBlob(new Blob([text], { type: 'application/json' }), exportFileName(doc, 'json'));
    toast('工程文件已导出', 'ok');
  };

  const sizeHint = useMemo(() => (previewSize ? `${previewSize.w} × ${previewSize.h} 像素` : ''), [previewSize]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal export-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="导出图纸">
        <div className="export-head">
          <div>
            <h3 className="modal-title">导出图纸</h3>
            <p className="modal-sub">
              {stats.totalBeads} 颗 · {stats.kinds} 色 · {doc.cols} × {doc.rows} 格 · {palette.name}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="export-body">
          <div className="export-preview">
            <div className="export-preview-frame">
              {rendering && <span className="export-rendering">正在排版…</span>}
              <canvas ref={previewRef} className="export-preview-canvas" />
            </div>
            {sizeHint && <span className="export-size-hint">{sizeHint}</span>}
          </div>

          <div className="export-options">
            <label className="field-col">
              <span>标题</span>
              <input value={sheet.title} onChange={(e) => setSheet({ title: e.target.value.slice(0, 30) })} placeholder={doc.name || '我的拼豆作品'} />
            </label>
            <label className="field-col">
              <span>署名（可选）</span>
              <input value={sheet.author} onChange={(e) => setSheet({ author: e.target.value.slice(0, 24) })} placeholder="如 @你的昵称" />
            </label>

            <div className="export-checks">
              <label className="check-row">
                <input type="checkbox" checked={sheet.showNumbers} onChange={(e) => setSheet({ showNumbers: e.target.checked })} />
                <span>格内标注色号</span>
              </label>
              <label className="check-row">
                <input type="checkbox" checked={sheet.showGrid} onChange={(e) => setSheet({ showGrid: e.target.checked })} />
                <span>显示网格线</span>
              </label>
              <label className="check-row">
                <input type="checkbox" checked={sheet.showCoordinates} onChange={(e) => setSheet({ showCoordinates: e.target.checked })} />
                <span>四边坐标刻度</span>
              </label>
              <label className="check-row">
                <input type="checkbox" checked={sheet.includeLegend} onChange={(e) => setSheet({ includeLegend: e.target.checked })} />
                <span>底部色号清单</span>
              </label>
            </div>
            {sheet.showGrid && (
              <label className="field-col field-inline">
                <span>加粗线间隔</span>
                <select value={sheet.gridEvery} onChange={(e) => setSheet({ gridEvery: Number(e.target.value) })}>
                  {[4, 5, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      每 {n} 格
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="export-actions">
              <button className="btn btn-primary" onClick={exportPng}>
                <Icon name="download" size={17} /> 导出图纸 PNG
              </button>
              <button className="btn btn-ghost" onClick={exportCsv}>
                <Icon name="file" size={17} /> 色号清单 CSV
              </button>
              <button className="btn btn-ghost" onClick={exportProject}>
                <Icon name="save" size={17} /> 工程文件 JSON
              </button>
            </div>
            <p className="panel-note">PNG 可直接打印或发到手机对照着拼；CSV 带颗数统计，方便买豆和分装。</p>
          </div>
        </div>
      </div>
    </div>
  );
}
