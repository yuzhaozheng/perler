import { useRef, useState } from 'react';
import { useApp } from '../store/app';
import { Icon } from './Icon';

interface Props {
  onFit: () => void;
  onZoom: (delta: number) => void;
  onOpenExport: () => void;
}

export default function TopBar({ onFit, onZoom, onOpenExport }: Props) {
  const doc = useApp((s) => s.doc);
  const setDocName = useApp((s) => s.setDocName);
  const undo = useApp((s) => s.undo);
  const redo = useApp((s) => s.redo);
  const past = useApp((s) => s.past);
  const future = useApp((s) => s.future);
  const goHome = useApp((s) => s.goHome);
  const saveProjectFile = useApp((s) => s.saveProjectFile);
  const loadProjectJson = useApp((s) => s.loadProjectJson);
  const toast = useApp((s) => s.toast);
  const setView = useApp((s) => s.setView);
  const view = useApp((s) => s.view);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportProject = () => {
    const text = saveProjectFile();
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `玉琦-${(doc.name || '作品').replace(/[\\/:*?"<>|\s]+/g, '-')}-${doc.cols}x${doc.rows}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast('工程文件已导出，下次可以继续编辑', 'ok');
    setMenuOpen(false);
  };

  const openProject = async (file: File) => {
    try {
      const text = await file.text();
      const err = loadProjectJson(JSON.parse(text));
      if (err) toast(err, 'warn');
      else toast('已打开工程文件', 'ok');
    } catch {
      toast('无法解析该文件', 'warn');
    }
    setMenuOpen(false);
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="icon-btn topbar-home" onClick={goHome} title="回到首页" aria-label="回到首页">
          <Icon name="home" size={19} />
        </button>
        <div className="brand brand-sm">
          <span className="brand-mark" aria-hidden="true">
            <i style={{ background: '#E0632F' }} />
            <i style={{ background: '#F3B23C' }} />
            <i style={{ background: '#E86A8E' }} />
            <i style={{ background: '#4FA96B' }} />
          </span>
          <span className="brand-name">玉琦</span>
        </div>
        <span className="topbar-divider" />
        <input
          className="doc-name"
          value={doc.name}
          onChange={(e) => setDocName(e.target.value.slice(0, 30))}
          placeholder="给作品起个名字"
          aria-label="作品名称"
          spellCheck={false}
        />
      </div>

      <div className="topbar-center">
        <button className="icon-btn" onClick={undo} disabled={past.length === 0} title="撤销 (Ctrl+Z)" aria-label="撤销">
          <Icon name="undo" size={19} />
        </button>
        <button className="icon-btn" onClick={redo} disabled={future.length === 0} title="重做 (Ctrl+Shift+Z)" aria-label="重做">
          <Icon name="redo" size={19} />
        </button>
        <span className="topbar-divider" />
        <button className="icon-btn" onClick={() => onZoom(-1)} title="缩小 (Ctrl+滚轮)" aria-label="缩小">
          <Icon name="zoomOut" size={19} />
        </button>
        <button className="icon-btn" onClick={onFit} title="适配窗口" aria-label="适配窗口">
          <Icon name="fit" size={19} />
        </button>
        <button className="icon-btn" onClick={() => onZoom(1)} title="放大 (Ctrl+滚轮)" aria-label="放大">
          <Icon name="zoomIn" size={19} />
        </button>
        <span className="topbar-divider" />
        <button
          className={`icon-btn ${view.showCode ? 'is-on' : ''}`}
          onClick={() => setView({ showCode: !view.showCode })}
          title={view.showCode ? '隐藏格内色号' : '显示格内色号'}
          aria-label="切换格内色号"
          aria-pressed={view.showCode}
        >
          <Icon name="file" size={18} />
        </button>
        <button
          className={`icon-btn ${view.showGrid ? 'is-on' : ''}`}
          onClick={() => setView({ showGrid: !view.showGrid })}
          title={view.showGrid ? '隐藏网格线' : '显示网格线'}
          aria-label="切换网格线"
          aria-pressed={view.showGrid}
        >
          <Icon name="grid" size={18} />
        </button>
        <button
          className={`icon-btn ${view.beadStyle === 'bead' ? 'is-on' : ''}`}
          onClick={() => setView({ beadStyle: view.beadStyle === 'bead' ? 'pixel' : 'bead' })}
          title={view.beadStyle === 'bead' ? '切换为像素方块视图' : '切换为豆子圆环视图'}
          aria-label="切换画布样式"
        >
          <Icon name="layers" size={18} />
        </button>
      </div>

      <div className="topbar-right">
        <div className="menu-wrap">
          <button className="btn btn-ghost btn-sm" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
            <Icon name="folder" size={16} /> 文件 <Icon name="chevronDown" size={14} />
          </button>
          {menuOpen && (
            <>
              <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
              <div className="menu-pop">
                <button className="menu-item" onClick={exportProject}>
                  <Icon name="save" size={16} /> 导出工程文件（.json）
                </button>
                <button className="menu-item" onClick={() => fileRef.current?.click()}>
                  <Icon name="folder" size={16} /> 打开工程文件…
                </button>
              </div>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void openProject(f);
            }}
          />
        </div>
        <button className="btn btn-primary btn-sm" onClick={onOpenExport}>
          <Icon name="download" size={16} /> 导出图纸
        </button>
      </div>
    </header>
  );
}
