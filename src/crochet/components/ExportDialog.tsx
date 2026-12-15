import { useEffect, useRef } from 'react';
import { useCrochet, getAnalyses, getStats } from '../store/crochet';
import { exportPatternText, estimateGrams } from '../engine/doc';
import { renderPatternSheet, buildMaterialList, downloadBlob, downloadText } from '../engine/export';

export default function ExportDialog() {
  const open = useCrochet((s) => s.exportOpen);
  const setOpen = useCrochet((s) => s.setExportOpen);
  const doc = useCrochet((s) => s.doc);
  const saveProjectFile = useCrochet((s) => s.saveProjectFile);
  const toast = useCrochet((s) => s.toast);
  const imgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = imgRef.current;
    if (!open || !box) return;
    box.innerHTML = '';
    try {
      const canvas = renderPatternSheet(doc, getAnalyses(doc));
      canvas.className = 'cr-export-canvas';
      box.appendChild(canvas);
    } catch {
      box.textContent = '预览生成失败，仍可直接导出。';
    }
  }, [open, doc]);

  if (!open) return null;

  const analyses = getAnalyses(doc);
  const stats = getStats(doc);
  const fileBase = (doc.title || '钩织作品').replace(/[\\/:*?"<>|]/g, '_');

  const savePng = () => {
    const canvas = renderPatternSheet(doc, analyses);
    canvas.toBlob((blob) => {
      if (blob) {
        downloadBlob(`${fileBase}_逐针图.png`, blob);
        toast('已保存逐针图 PNG', 'ok');
      }
    }, 'image/png');
  };
  const saveText = () => {
    downloadText(`${fileBase}_图解.txt`, exportPatternText(doc, analyses));
    toast('已保存图解文本', 'ok');
  };
  const saveMaterials = () => {
    downloadText(`${fileBase}_材料清单.txt`, buildMaterialList(doc, analyses));
    toast('已保存材料清单', 'ok');
  };
  const saveJson = () => {
    downloadBlob(`${fileBase}.json`, new Blob([saveProjectFile()], { type: 'application/json' }));
    toast('已保存工程文件（可再次导入继续编辑）', 'ok');
  };

  return (
    <div className="cr-modal-backdrop" onClick={() => setOpen(false)}>
      <div className="cr-modal cr-modal-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="导出与保存">
        <div className="cr-modal-head">
          <h3>导出与保存</h3>
          <button className="icon-btn" onClick={() => setOpen(false)} aria-label="关闭导出弹窗">
            ✕
          </button>
        </div>
        <div className="cr-export-body">
          <div className="cr-export-preview" ref={imgRef} />
          <div className="cr-export-side">
            <p className="cr-export-meta">
              共 {stats.rounds} 圈 · {stats.stitches} 针 · 预计用线约 {estimateGrams(stats)} g
              {stats.errors > 0 && <span className="cr-warn"> · 图解有 {stats.errors} 处错误，导出图可能不完整</span>}
            </p>
            <button className="cr-btn cr-btn-primary" onClick={savePng}>
              逐针图 PNG（每圈圆形针目图）
            </button>
            <button className="cr-btn" onClick={saveText}>
              图解文本（TXT）
            </button>
            <button className="cr-btn" onClick={saveMaterials}>
              材料清单（色号 / 克数 / 钩针）
            </button>
            <button className="cr-btn" onClick={saveJson}>
              工程文件（JSON，可再导入）
            </button>
            <p className="cr-export-tip">逐针图适合打印或保存到手机相册，照着钩时每圈一行对照看。</p>
          </div>
        </div>
      </div>
    </div>
  );
}
